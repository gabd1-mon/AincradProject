// Postar os cortes no YouTube pela API oficial (e no Instagram pelo navegador, no mesmo horário), vários por dia: a IA escreve título, descrição e tags originais de cada
// corte (nada de título repetido), e cada um entra na fila de envio com um horário espalhado ao longo do dia. No YouTube
// o vídeo sobe na hora e fica agendado lá (o próprio YouTube publica, mesmo com o PC desligado).
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Chamador } from "../produzir/claude.ts";
import { extrairJson } from "../produzir/produzir.ts";
import { EsquemaTranscricao, palavrasDe } from "../fala/transcrever.ts";
import { lerContas } from "../uploads/contas.ts";
import { adicionarNaAgenda, lerAgenda, type Item } from "../uploads/rotas.ts";
import { lerMomentos, type Corte } from "./projeto.ts";

export interface OpcoesPostar {
  /** id da conta do YouTube conectada na aba Uploads ("" = não posta no YouTube) */
  conta: string;
  /** id da conta do Instagram (entrar pelo navegador) que também recebe cada corte, no mesmo horário */
  instagram?: string;
  porDia: number;
  /** nota mínima do revisor para o corte ir sozinho para a fila (padrão 8) */
  notaMinima?: number;
  /** janela do dia em que os vídeos saem ("HH:MM") */
  de?: string;
  ate?: string;
  privacidade?: "public" | "unlisted" | "private";
  ids?: string[];
}

const minutos = (h: string) => { const [a, b] = h.split(":").map(Number); return (a || 0) * 60 + (b || 0); };

/**
 * Os próximos `n` horários livres: `porDia` por dia, espalhados entre `de` e `ate`, a partir de 20 min depois de agora,
 * pulando os que a conta já tem na fila (30 min para cada lado).
 */
export function horarios(n: number, porDia: number, de = "10:00", ate = "22:00", ocupados: number[] = [], agora = new Date()): Date[] {
  const ini = minutos(de), fim = Math.max(minutos(ate), ini + 1);
  const passo = porDia > 1 ? (fim - ini) / (porDia - 1) : 0;
  const out: Date[] = [];
  for (let dia = 0; out.length < n && dia < 400; dia++) {
    for (let k = 0; k < porDia && out.length < n; k++) {
      const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + dia, 0, Math.round(ini + passo * k));
      if (+d < +agora + 20 * 60_000) continue;
      if (ocupados.some((o) => Math.abs(o - +d) < 30 * 60_000)) continue;
      out.push(d);
    }
  }
  return out;
}

/** O que o corte fala (para a IA escrever o texto). */
function falaDoCorte(p: string, c: Corte): string {
  const f = join(p, "transcricao.json");
  if (!existsSync(f)) return "";
  const ps = palavrasDe(EsquemaTranscricao.parse(JSON.parse(readFileSync(f, "utf8"))));
  return c.trechos.map((t) => ps.filter((w) => w.inicio >= t.de - 0.2 && w.fim <= t.ate + 0.2).map((w) => w.palavra.trim()).join(" ")).join(" … ").slice(0, 3000);
}

/** Título, descrição e tags originais para um corte (Shorts). */
export async function textosDoCorte(p: string, c: Corte, chamar: Chamador, jaUsados: string[]): Promise<{ titulo: string; descricao: string; tags: string[]; capa: string }> {
  const r = await chamar({
    ponto: "cortes-postar", modelo: "sonnet",
    regras: "Você escreve título, descrição e tags de Shorts do YouTube que fazem a pessoa parar de rolar, sem mentir sobre o vídeo. Responda só um JSON.",
    tarefa: `Corte vertical (Shorts) de uma live. Headline do vídeo: "${c.headline}". Assunto: ${c.titulo}. ${c.por_que ? `Por que é bom: ${c.por_que}.` : ""}

O QUE É FALADO
${falaDoCorte(p, c) || "(sem transcrição)"}

${jaUsados.length ? `TÍTULOS QUE O CANAL JÁ USOU (não repita nem a estrutura; cada vídeo tem um título com cara própria):\n${jaUsados.slice(-25).map((t) => `- ${t}`).join("\n")}\n` : ""}
JSON: {"titulo": "até 80 letras, curioso, fiel ao vídeo, sem caixa alta inteira, sem #", "descricao": "2 a 4 linhas: o gancho e o contexto, uma chamada para seguir o canal, e 3 hashtags no fim (uma delas #shorts)", "tags": ["8 a 12 tags de busca"], "capa": "2 a 4 palavras de impacto para a thumbnail, em caixa alta, que dão vontade de clicar (não repita o título; ex.: LEVEI TASER, ELE CHOROU AO VIVO)"}`,
  });
  const j = extrairJson(r.texto);
  const titulo = String(j.titulo ?? c.titulo).replace(/#\S+/g, "").trim().slice(0, 90);
  return { titulo: `${titulo} #shorts`.slice(0, 100), descricao: String(j.descricao ?? "").slice(0, 4900), tags: (Array.isArray(j.tags) ? j.tags : []).map(String).slice(0, 15), capa: String(j.capa ?? "").replace(/#\S+/g, "").trim().slice(0, 40) };
}

import { aprovado } from "./contexto.ts";
import { fazerThumbCorte } from "./thumb.ts";
/** Põe os cortes prontos de uma live na fila do YouTube, `porDia` por dia. Devolve o que entrou. */
export async function agendarCortes(p: string, nomeLive: string, op: OpcoesPostar, chamar: Chamador, aviso: (m: string) => void = () => {}) {
  const contas = lerContas();
  const conta = op.conta ? contas.find((c) => c.id === op.conta && c.rede === "youtube") : undefined;
  const insta = op.instagram ? contas.find((c) => c.id === op.instagram && c.rede === "instagram") : undefined;
  if (op.conta && !conta) throw new Error("conecte antes uma conta do YouTube na aba Uploads");
  if (op.instagram && !insta) throw new Error("conecte antes a conta do Instagram na aba Uploads");
  if (!conta && !insta) throw new Error("escolha a conta do YouTube ou do Instagram");
  const m = lerMomentos(p);
  if (!m) throw new Error("essa live ainda não tem cortes");
  const agenda = lerAgenda();
  const vivo = (i: Item) => !["erro", "cancelado"].includes(i.estado);
  // só os verticais prontos que ainda não foram para a fila
  // só os aprovados pelo revisor (nota final na nota mínima ou mais; padrão 8); escolhido à mão pela pessoa (ids) passa
  const cortes = m.cortes.filter((c) => c.tipo === "vertical" && c.arquivo && existsSync(c.arquivo) && (op.ids?.length ? op.ids.includes(c.id) : aprovado(c.revisao, op.notaMinima)) && !agenda.some((i) => vivo(i) && i.arquivo === c.arquivo));
  if (!cortes.length) return [];
  // os horários pulam o que as duas contas já têm na fila
  const ids = [conta?.id, insta?.id].filter(Boolean);
  const ocupados = agenda.filter((i) => vivo(i) && ids.includes(i.conta) && i.quando).map((i) => Date.parse(i.quando!));
  const quando = horarios(cortes.length, Math.max(1, Math.min(24, op.porDia)), op.de, op.ate, [...new Set(ocupados)]);
  const usados = agenda.filter((i) => i.rede === "youtube").map((i) => String(i.dados?.titulo ?? "")).filter(Boolean);
  const novos: Item[] = [];
  for (const [k, c] of cortes.entries()) {
    aviso(`escrevendo o texto de ${c.id} (${k + 1} de ${cortes.length})`);
    const t = await textosDoCorte(p, c, chamar, usados);
    const legenda = legendaInstagram(t);
    try {
      const cred = JSON.parse(readFileSync(join(p, "cortes", "tmp", `${c.id}.mp4.musica.json`), "utf8"));
      if (cred?.titulo) t.descricao = `${t.descricao}\n\nMúsica: ${cred.titulo} (${cred.canal}) ${cred.link}`.slice(0, 4990);
    } catch { /* sem música da biblioteca */ }
    usados.push(t.titulo);
    // thumbnail 16:9 (reação do streamer + palavras de impacto); se falhar, o vídeo sobe sem capa própria
    const capa = conta ? await fazerThumbCorte(p, c, t.capa || c.headline || c.titulo).catch((e) => { aviso(`capa de ${c.id} não saiu: ${(e as Error).message.slice(0, 80)}`); return undefined; }) : undefined;
    const base = { criado: new Date().toISOString(), video: `${nomeLive} · ${c.id}`, arquivo: c.arquivo!, quando: quando[k].toISOString(), estado: "esperando" as const };
    if (conta) novos.push({ ...base, id: randomBytes(6).toString("hex"), conta: conta.id, rede: "youtube", nome_conta: conta.nome,
      dados: { titulo: t.titulo, descricao: t.descricao, tags: t.tags, privacidade: op.privacidade ?? "public", categoria: "20",
        capa_texto: t.capa || c.headline, sharingan: { duracao: c.trechos.reduce((s, x) => s + x.ate - x.de, 0) / (c.ajustes?.velocidade ?? 1), gancho: !!c.gancho, molde: c.molde, nota: c.revisao?.nota_final ?? c.revisao?.nota } }, capa, naRede: !conta.perfil });
    // Instagram: o site não agenda; o reel sai na hora marcada pela fila (o PC precisa estar ligado)
    if (insta) novos.push({ ...base, id: randomBytes(6).toString("hex"), conta: insta.id, rede: "instagram", nome_conta: insta.nome, dados: { legenda } });
  }
  adicionarNaAgenda(novos);
  return novos.map((i) => ({ rede: i.rede, titulo: i.dados.titulo ?? String(i.dados.legenda ?? "").split("\n")[0], quando: i.quando }));
}

/** Legenda do reel a partir do texto do Short: o título como primeira linha, o contexto e hashtags de reels. */
export function legendaInstagram(t: { titulo: string; descricao: string; tags: string[] }): string {
  const titulo = t.titulo.replace(/#\S+/g, "").trim();
  const corpo = t.descricao.replace(/#shorts\b/gi, "#reels").replace(/\b(se inscreve|inscreva-se)\b/gi, "segue").trim();
  const tem = (corpo.match(/#\S+/g) ?? []).length;
  const extras = tem >= 3 ? "" : ` ${t.tags.slice(0, 3 - tem).map((x) => "#" + x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "")).filter((x) => x.length > 1).join(" ")}`;
  return `${titulo}\n\n${corpo}${extras}`.trim().slice(0, 2200);
}
