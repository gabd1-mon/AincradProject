// Agente de humor: depois do diretor, olha a fala e os quadros do corte e põe o tempero dos cortes virais de gameplay —
// legenda de meme (a frase que o público pensaria), efeito sonoro no tempo da piada e, às vezes, um B-roll de jogo que
// faz a piada visual. Só quando o momento é engraçado de verdade: piada forçada estraga corte bom.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { extrairJson } from "../produzir/produzir.ts";
import type { Chamador } from "../produzir/claude.ts";
import { type Corte, mmss, segundos } from "./projeto.ts";
import { type Meme, memesEmTexto } from "./memes.ts";

const PASTA_SONS = join(import.meta.dirname, "..", "..", "graficos", "public", "sons");

/** Os efeitos que o agente pode usar (todos sintetizados pelo AINCRAD) e para que serve cada um. */
export const SONS_HUMOR: Record<string, string> = {
  fracasso: "trombone triste: o plano deu errado, morreu de jeito bobo, perdeu tudo",
  bonk: "pancada oca: burrice, erro bobo, bateu o carro no poste",
  boing: "mola: coisa ridícula, queda boba, física absurda do jogo",
  arranhao: "arranhão de disco: virada do nada, 'pera, o quê?', quebra de clima",
  grilos: "grilos: silêncio constrangedor, piada que ninguém riu, chat parado",
  ding: "sino: ideia genial (ou que ele acha genial), acerto inesperado",
  grave: "queda de grave: frase de efeito, 'e foi aí que ele percebeu'",
  subida: "riser de 2 s ANTES do desastre que todo mundo já viu chegando (termina no momento)",
  impacto: "pancada: entrada forte, susto, tiro na cara",
};

export const REGRAS_HUMOR = `Você é o agente de humor de um editor de cortes de live (Shorts, Reels, TikTok), no estilo dos cortes brasileiros de gameplay que viralizam.
Você recebe a fala com os tempos, uma folha de quadros e o que o diretor já pôs. Seu trabalho é achar o TEMPO CÔMICO e temperar.

Como pensar:
- Humor de corte nasce do CONTRASTE: o que ele disse x o que aconteceu ("vou ser discreto" → explode tudo), a confiança antes do desastre,
  a reação exagerada, a física absurda do jogo, a ironia do chat, o silêncio depois da besteira.
- A legenda de meme é a frase que o público pensaria, curta e seca, em caixa alta: "O PLANO ERA PERFEITO", "ELE NÃO TAVA PRONTO",
  "CONFIA", "NARRADOR: ELE NÃO ESTAVA DISCRETO", "3 SEGUNDOS DEPOIS...", "A CONFIANÇA:", "O RESULTADO:". Nunca explique a piada,
  nunca repita o que ele falou, nunca use emoji.
- O efeito sonoro cai NO INSTANTE da piada (o tiro, a queda, o "pera") ou logo depois da frase confiante, nunca em cima da fala importante.
  "subida" é o único que começa ANTES: comece 2 s antes do desastre.
- B-roll de piada: só se uma imagem do PRÓPRIO jogo fizer a piada (ex.: ele diz "vou dirigir com cuidado" → "GTA 6 car crash compilation").
  Busca concreta, do mesmo jogo. Nada de meme de outra mídia, rosto de pessoa real, vídeo de outro criador.
- MEMES DO BANCO (quando a lista vier): um meme de verdade (vídeo, imagem, GIF, áudio) entra por cima do jogo NO INSTANTE da piada.
  Leia a descrição e o "usar quando" de cada um e só escolha se ele comenta EXATAMENTE essa situação (ex.: plano que deu errado →
  meme de fracasso; ele se achando → meme de alguém se achando). Combinar mais ou menos = não use. No máximo 2 por corte, longe um
  do outro, nunca em cima de fala importante (de preferência logo depois da frase/ação que gera a piada). Meme com fala/som
  substitui o efeito sonoro naquele instante.
- Pouco e certeiro: no máximo 1 legenda de meme a cada 20 s e 1 efeito a cada 10 s. Momento sem graça = listas vazias. Isso é normal.
- Proibido: piada com raça, religião, gênero, orientação, deficiência, aparência ou tragédia real; xingar o streamer ou o público.
  Zoa a situação, não a pessoa.
Responda só um JSON.`;

export type Humor = { memes: Corte["motions"]; efeitos: Corte["efeitos"]; brolls: { de: number; ate: number; busca: string }[]; midias: { de: number; ate: number; meme: Meme }[] };

/** Quanto tempo o meme do banco fica na tela: vídeo/áudio = a duração dele (até 6 s); imagem/GIF = 2,2 s. */
export const tempoDoMeme = (m: Meme) => (m.tipo === "video" || m.tipo === "audio" ? Math.min(6, Math.max(1, m.duracao || 2)) : 2.2);

/** Escolhas de meme do banco: só ids que existem, dentro do corte, no máximo 2, 12 s longe e fora do que já tem na tela. */
export function travasMidias(lista: unknown, op: { desl: number; dentro: (a: number, b: number) => boolean; memes: Meme[]; ocupado: { de: number; ate: number }[] }): Humor["midias"] {
  const cruza = (a: { de: number; ate: number }, b: { de: number; ate: number }) => a.de < b.ate && a.ate > b.de;
  const out: Humor["midias"] = [];
  for (const x of (Array.isArray(lista) ? lista : []) as any[]) {
    const meme = op.memes.find((m) => m.id === String(x.id ?? "").trim());
    const de = segundos(x.de) - op.desl;
    if (!meme || !Number.isFinite(de)) continue;
    const y = { de, ate: de + tempoDoMeme(meme), meme };
    if (!op.dentro(y.de, y.ate) || op.ocupado.some((o) => cruza(o, y)) || out.some((o) => Math.abs(o.de - y.de) < 12 || o.meme.id === meme.id)) continue;
    out.push(y);
    if (out.length >= 2) break;
  }
  return out;
}

/** Os sons de humor que existem de verdade na pasta (o instalador gera; se faltar algum, ele não é oferecido). */
export function sonsDisponiveis(pasta = PASTA_SONS): string[] {
  const tem = existsSync(pasta) ? new Set(readdirSync(pasta)) : new Set<string>();
  return Object.keys(SONS_HUMOR).filter((s) => tem.has(`${s}.wav`));
}

/**
 * Limpa a resposta da IA (o que ela errar, o código segura): tempos dentro do corte, memes curtos e espaçados (20 s),
 * efeitos espaçados (8 s) e só dos que existem, nada de meme por cima de motion/balão do diretor.
 */
export function travasHumor(j: any, op: { desl: number; dentro: (a: number, b: number) => boolean; sons: string[]; ocupado: { de: number; ate: number }[] }): Humor {
  const lista = (x: unknown) => (Array.isArray(x) ? x : []) as any[];
  const noVideo = (x: unknown) => segundos(x) - op.desl;
  const cruza = (a: { de: number; ate: number }, b: { de: number; ate: number }) => a.de < b.ate && a.ate > b.de;
  const memes: Corte["motions"] = [];
  for (const x of lista(j.memes)) {
    const de = noVideo(x.de), texto = String(x.texto ?? "").replace(/\s+/g, " ").trim().toUpperCase().slice(0, 44);
    if (!Number.isFinite(de) || !texto) continue;
    const m = { de, ate: de + Math.min(3, Math.max(1.4, noVideo(x.ate) - de || 2)), tipo: "meme" as const, texto, sub: "" };
    if (!op.dentro(m.de, m.ate) || op.ocupado.some((o) => cruza(o, m)) || memes.some((o) => Math.abs(o.de - m.de) < 20)) continue;
    memes.push(m);
  }
  const efeitos: Corte["efeitos"] = [];
  for (const x of lista(j.efeitos).sort((a, b) => segundos(a.de) - segundos(b.de))) {
    const nome = String(x.som ?? "").replace(/\.wav$/, "");
    if (!op.sons.includes(nome)) continue;
    let de = noVideo(x.de);
    // o riser termina no momento: começa 2 s antes do que a IA marcou se ela marcou o próprio momento
    if (nome === "subida" && x.no_momento) de -= 2;
    if (!Number.isFinite(de) || !op.dentro(de, de + 0.3) || efeitos.some((o) => Math.abs(o.de - de) < 8)) continue;
    efeitos.push({ de, som: `som:${nome}.wav`, volume: nome === "grilos" ? 0.6 : nome === "subida" ? 0.55 : 0.8 });
  }
  const brolls = lista(j.brolls).map((x) => ({ de: noVideo(x.de), ate: Math.min(noVideo(x.ate), noVideo(x.de) + 4), busca: String(x.busca ?? "").slice(0, 80) }))
    .filter((x) => x.busca.trim() && x.ate - x.de >= 1.5 && op.dentro(x.de, x.ate)).slice(0, 1);
  return { memes, efeitos, brolls, midias: [] };
}

/** O agente de humor de um corte. `ocupado` = motions e balões do diretor (o meme não cai em cima). */
export async function humorDoCorte(c: Corte, chamar: Chamador, op: { desl: number; fala: string; folha?: string; tempos?: number[]; ocupado: { de: number; ate: number }[]; brollsDiretor: { de: number; ate: number }[]; broll: boolean; memes?: Meme[] }): Promise<Humor> {
  const sons = sonsDisponiveis();
  const banco = op.memes ?? [];
  const de = c.trechos[0].de, ate = c.trechos.at(-1)!.ate;
  const dentro = (a: number, b: number) => c.trechos.some((t) => a >= t.de - 0.5 && b <= t.ate + 0.5);
  const r = await chamar({
    ponto: "cortes-humor",
    modelo: "sonnet",
    regras: REGRAS_HUMOR,
    ...(op.folha ? { imagem: op.folha, ler: [join(op.folha, "..")] } : {}),
    tarefa: `${op.folha && op.tempos ? `Olhe a imagem ${op.folha} (leia com a ferramenta Read): ${op.tempos.length} quadros nos tempos ${op.tempos.map((t) => mmss(t + op.desl)).join(", ")}.\n\n` : ""}Corte: "${c.titulo}" (${c.por_que || c.categoria}), de ${mmss(de + op.desl)} a ${mmss(ate + op.desl)} (tempos da live).

FALA
${op.fala}

O DIRETOR JÁ PÔS (não cubra): ${[...op.ocupado.map((o) => `texto ${mmss(o.de + op.desl)}–${mmss(o.ate + op.desl)}`), ...op.brollsDiretor.map((b) => `B-roll ${mmss(b.de + op.desl)}–${mmss(b.ate + op.desl)}`)].join("; ") || "nada"}

EFEITOS QUE EXISTEM (use o nome):
${sons.map((s) => `- ${s}: ${SONS_HUMOR[s]}`).join("\n")}
${op.broll ? "" : "\nB-ROLL: desligado pela pessoa (deixe a lista vazia)."}
${banco.length ? `\nMEMES DO BANCO DA PESSOA (id | tipo | o que é | quando usar):\n${memesEmTexto(banco)}\n` : ""}
JSON: {"graca": 0-10 (o quanto o momento é engraçado de verdade), "por_que": "curto",
 "memes": [{"de": "m:ss", "ate": "m:ss", "texto": "LEGENDA DE MEME"}],
 "efeitos": [{"de": "m:ss", "som": "nome", "no_momento": true}],
 "brolls": [{"de": "m:ss", "ate": "m:ss", "busca": "o que buscar no YouTube (mesmo jogo)"}]${banco.length ? `,
 "memes_banco": [{"de": "m:ss", "id": "id do meme", "por_que_combina": "a situação do corte x o que o meme comenta"}]` : ""}}
Se "graca" for menor que 5, deixe tudo vazio.`,
  });
  const j = extrairJson(r.texto);
  if (j.por_que) console.log(`  humor ${Number(j.graca) || 0}/10: ${String(j.por_que).slice(0, 140)}`);
  if ((Number(j.graca) || 0) < 5) return { memes: [], efeitos: [], brolls: [], midias: [] };
  const h = travasHumor(j, { desl: op.desl, dentro, sons, ocupado: op.ocupado });
  // memes do banco: não cobrem B-roll do diretor nem legenda de meme; o efeito sonoro no mesmo instante sai (o meme tem o som dele)
  h.midias = travasMidias(j.memes_banco, { desl: op.desl, dentro, memes: banco, ocupado: [...op.ocupado, ...op.brollsDiretor, ...h.memes] });
  for (const x of Array.isArray(j.memes_banco) ? j.memes_banco : []) if (h.midias.some((m) => m.meme.id === x.id)) console.log(`  meme do banco ${x.id}: ${String(x.por_que_combina ?? "").slice(0, 140)}`);
  h.efeitos = h.efeitos.filter((e) => !h.midias.some((m) => m.meme.som && e.de > m.de - 1.5 && e.de < m.ate + 0.5));
  // B-roll de piada não cai em cima de B-roll do diretor
  h.brolls = op.broll ? h.brolls.filter((b) => !op.brollsDiretor.some((o) => b.de < o.ate + 2 && b.ate > o.de - 2)) : [];
  return h;
}
