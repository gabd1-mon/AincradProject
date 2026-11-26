// Verificação da agenda (roda toda vez que a plataforma abre e de 3 em 3 horas): confere se os próximos dias já têm os
// vídeos de cada dia agendados no YouTube e no Instagram e completa os horários vazios com os melhores cortes prontos que
// ainda não foram para aquela rede; testa se o Instagram ainda está logado e devolve para a fila os reels que deram erro
// porque a conta tinha saído. O que ela fez fica em .contas/verificacao.json (o calendário mostra).
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { lerEstado, raizAoVivo } from "../aovivo/agente.ts";
import { horarios, legendaInstagram, textosDoCorte } from "../cortes/postar.ts";
import { lerMomentos, raizCortes, type Corte } from "../cortes/projeto.ts";
import { fazerThumbCorte } from "../cortes/thumb.ts";
import { chamarClaude, type Chamador } from "../produzir/claude.ts";
import { PASTA_CONTAS, lerContas, type Conta } from "./contas.ts";
import { comNavegador } from "./navegador.ts";
import { adicionarNaAgenda, lerAgenda, mudarItens, type Item } from "./rotas.ts";

export interface Postagem {
  /** contas que recebem os vídeos ("" = nenhuma) */
  youtube: string; instagram: string;
  porDia: number; de: string; ate: string;
  /** nota mínima do revisor para um corte entrar sozinho quando faltar vídeo no dia */
  notaMin: number;
  /** quantos dias para frente a verificação deixa completos */
  dias: number;
  ligado: boolean;
}
export interface Verificacao {
  quando: string; rodando?: boolean;
  instagram: "logado" | "saiu" | "sem conta" | "não conferido";
  agendados: { rede: string; titulo: string; quando: string }[];
  devolvidos: number; faltam: { rede: string; vagas: number }[]; erro?: string;
}

const arq = (n: string) => join(PASTA_CONTAS(), n);
const lerJ = <T>(n: string, p: T): T => { try { return JSON.parse(readFileSync(arq(n), "utf8")); } catch { return p; } };
const gravarJ = (n: string, d: unknown) => { mkdirSync(PASTA_CONTAS(), { recursive: true }); writeFileSync(arq(n), JSON.stringify(d, null, 1)); };

/** A configuração; sem arquivo, vem da última live que postava sozinha. */
export function lerPostagem(): Postagem {
  const salvo = lerJ<Partial<Postagem> | null>("postagem.json", null);
  let base: Partial<Postagem> = {};
  if (!salvo) {
    const lives = existsSync(raizAoVivo()) ? readdirSync(raizAoVivo()).map(lerEstado).filter(Boolean) : [];
    const ult = lives.filter((e) => (e!.opcoes as any)?.postar?.conta || (e!.opcoes as any)?.postar?.instagram).sort((a, b) => String(b!.inicio).localeCompare(String(a!.inicio)))[0];
    const po = (ult?.opcoes as any)?.postar;
    if (po) base = { youtube: po.conta ?? "", instagram: po.instagram ?? "", porDia: po.porDia ?? 3 };
  }
  const contas = lerContas();
  const p: Postagem = { youtube: "", instagram: "", porDia: 5, de: "10:00", ate: "22:00", notaMin: 7, dias: 3, ligado: true, ...base, ...(salvo ?? {}) };
  if (p.youtube && !contas.some((c) => c.id === p.youtube)) p.youtube = "";
  if (p.instagram && !contas.some((c) => c.id === p.instagram)) p.instagram = "";
  return p;
}
export const gravarPostagem = (p: Partial<Postagem>) => gravarJ("postagem.json", { ...lerPostagem(), ...p });
export const lerVerificacao = (): Verificacao | null => lerJ<Verificacao | null>("verificacao.json", null);

const mesmo = (a?: string, b?: string) => !!a && !!b && resolve(a).toLowerCase() === resolve(b).toLowerCase();
const nota = (c: Corte) => (c.revisao as any)?.nota_final ?? (c.revisao as any)?.nota ?? null;
const vivo = (i: Item) => ["esperando", "enviando", "feito"].includes(i.estado);
const ERRO_LOGIN = /saiu do Instagram|entre de novo|janela dessa conta|não achei o login/i;

/** Abre o Instagram escondido e vê se a foto do perfil aparece (sessão viva). */
export async function instagramLogado(c: Conta): Promise<boolean | null> {
  if (!c.perfil) return null;
  try {
    return await comNavegador(c.perfil, async (n) => {
      await n.ir("https://www.instagram.com/");
      return n.esperar<string>(`document.querySelector('img[alt^="Foto do perfil de"], img[alt*="profile picture"]')?.alt`, 25_000).then(() => true, () => false);
    });
  } catch { return null; } // a janela está em uso (postando): não dá para conferir agora
}

let rodando: Promise<Verificacao> | null = null;
export function verificarAgenda(chamar: Chamador = chamarClaude): Promise<Verificacao> {
  rodando ??= verificarJa(chamar).finally(() => (rodando = null));
  return rodando;
}

async function verificarJa(chamar: Chamador): Promise<Verificacao> {
  const cfg = lerPostagem(), contas = lerContas();
  const v: Verificacao = { quando: new Date().toISOString(), rodando: true, instagram: "sem conta", agendados: [], devolvidos: 0, faltam: [] };
  gravarJ("verificacao.json", v);
  try {
    if (!cfg.ligado) { v.erro = "verificação desligada"; return v; }
    const yt = contas.find((c) => c.id === cfg.youtube && c.rede === "youtube");
    const ig = contas.find((c) => c.id === cfg.instagram && c.rede === "instagram");
    // 1) o Instagram ainda está logado?
    let igOk = false;
    if (ig) {
      const r = await instagramLogado(ig);
      v.instagram = r === null ? "não conferido" : r ? "logado" : "saiu";
      igOk = r !== false;
    }
    const fim = new Date(); fim.setHours(23, 59, 59, 999); fim.setDate(fim.getDate() + Math.max(0, cfg.dias - 1));
    const vagasDe = (conta: Conta) => {
      const ocup = lerAgenda().filter((i) => i.conta === conta.id && vivo(i) && i.quando).map((i) => Date.parse(i.quando!));
      return horarios(cfg.porDia * (cfg.dias + 1), cfg.porDia, cfg.de, cfg.ate, ocup).filter((d) => +d <= +fim);
    };
    // 2) reels que deram erro porque a conta saiu: voltam para a fila nos próximos horários livres
    if (ig && igOk) {
      const ag = lerAgenda();
      const falhos = ag.filter((i) => i.rede === "instagram" && i.conta === ig.id && i.estado === "erro" && ERRO_LOGIN.test(i.erro ?? "") && existsSync(i.arquivo)
        && !ag.some((o) => o !== i && o.rede === "instagram" && vivo(o) && mesmo(o.arquivo, i.arquivo)));
      const vagas = vagasDe(ig);
      falhos.slice(0, vagas.length).forEach((i, k) => mudarItens([i.id], { estado: "esperando", quando: vagas[k].toISOString(), erro: undefined, progresso: undefined }));
      v.devolvidos = Math.min(falhos.length, vagas.length);
    }
    // 3) os cortes que podem entrar: verticais prontos, nota boa, nunca cancelados pela pessoa
    const ag = lerAgenda();
    const cand: { p: string; proj: string; c: Corte; n: number; t: number }[] = [];
    if (existsSync(raizCortes())) for (const proj of readdirSync(raizCortes())) {
      const p = join(raizCortes(), proj);
      for (const c of lerMomentos(p)?.cortes ?? []) {
        if (c.tipo !== "vertical" || !c.arquivo || !existsSync(c.arquivo)) continue;
        const n = nota(c);
        if (n == null || n < cfg.notaMin || (c.revisao as any)?.descartado) continue;
        const dele = ag.filter((i) => mesmo(i.arquivo, c.arquivo));
        if (dele.some((i) => i.estado === "cancelado")) continue;
        cand.push({ p, proj, c, n, t: statSync(c.arquivo).mtimeMs });
      }
    }
    cand.sort((a, b) => b.n - a.n || b.t - a.t);
    // 4) completa cada rede: YouTube e Instagram no mesmo horário quando o corte vai para as duas
    const redes = [yt && { r: "youtube" as const, c: yt }, ig && igOk && { r: "instagram" as const, c: ig }].filter(Boolean) as { r: "youtube" | "instagram"; c: Conta }[];
    const vagas = Object.fromEntries(redes.map((x) => [x.r, vagasDe(x.c)])) as Record<string, Date[]>;
    const usados = lerAgenda().filter((i) => i.rede === "youtube").map((i) => String(i.dados?.titulo ?? "")).filter(Boolean);
    for (const k of cand) {
      const precisa = redes.filter((x) => vagas[x.r].length && !lerAgenda().some((i) => i.rede === x.r && vivo(i) && mesmo(i.arquivo, k.c.arquivo)));
      if (!precisa.length) { if (redes.every((x) => !vagas[x.r].length)) break; continue; }
      // o mesmo horário nas duas redes quando dá (o mais cedo entre as vagas de cada uma)
      const quando = precisa.map((x) => vagas[x.r][0]).sort((a, b) => +a - +b)[0];
      const daYt = lerAgenda().find((i) => i.rede === "youtube" && mesmo(i.arquivo, k.c.arquivo) && i.dados?.titulo);
      const t = daYt ? { titulo: daYt.dados.titulo, descricao: daYt.dados.descricao ?? "", tags: daYt.dados.tags ?? [], capa: daYt.dados.capa_texto ?? "" } : await textosDoCorte(k.p, k.c, chamar, usados);
      usados.push(t.titulo);
      const novos: Item[] = [];
      for (const x of precisa) {
        const vaga = vagas[x.r].find((d) => Math.abs(+d - +quando) < 60_000) ?? vagas[x.r][0];
        vagas[x.r] = vagas[x.r].filter((d) => d !== vaga);
        const base = { id: randomBytes(6).toString("hex"), criado: new Date().toISOString(), video: `${k.proj} · ${k.c.id}`, arquivo: k.c.arquivo!, conta: x.c.id, nome_conta: x.c.nome, quando: vaga.toISOString(), estado: "esperando" as const };
        if (x.r === "youtube") {
          const capa = await fazerThumbCorte(k.p, k.c, t.capa || k.c.headline || k.c.titulo).catch(() => undefined);
          novos.push({ ...base, rede: "youtube", capa, naRede: !x.c.perfil, dados: { titulo: t.titulo, descricao: t.descricao, tags: t.tags, privacidade: "public", categoria: "20", capa_texto: t.capa || k.c.headline, verificacao: true } });
        } else novos.push({ ...base, rede: "instagram", dados: { legenda: legendaInstagram(t), verificacao: true } });
      }
      adicionarNaAgenda(novos);
      for (const i of novos) v.agendados.push({ rede: i.rede, titulo: t.titulo.replace(/\s*#shorts$/i, ""), quando: i.quando! });
    }
    v.faltam = redes.map((x) => ({ rede: x.r, vagas: vagas[x.r].length })).filter((x) => x.vagas > 0);
    if (ig && !igOk) v.faltam.push({ rede: "instagram", vagas: -1 });
    return v;
  } catch (e) {
    v.erro = (e as Error).message;
    return v;
  } finally {
    v.rodando = false;
    gravarJ("verificacao.json", v);
  }
}
