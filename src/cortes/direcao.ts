// Direção do talking head: o agente diretor olha os quadros e a fala de cada vídeo e decide, momento a momento, o melhor
// plano (rosto, zoom rápido quando tem motivo, aberto quando ele mostra algo, dividido) e onde entram B-rolls. E a câmera
// segue o rosto (rastreio com o YuNet, suavizado, sem tremer).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { isAbsolute, join } from "node:path";
import { quadrosRgb, rodar } from "../ferramentas.ts";
import { Detectores, LADO } from "../enquadrar/detectar.ts";
import { cerebroPara } from "../cerebro/cerebro.ts";
import { extrairJson } from "../produzir/produzir.ts";
import type { Chamador } from "../produzir/claude.ts";
import { frasesDaLive } from "./escolher.ts";
import { LAYOUTS, acharMoldeCorte } from "./moldes.ts";
import { cenasEmTexto, listarCenas } from "./cenas.ts";
import { deslocamento, fonteDe, gravarJ, lerCamera, lerJ, lerMomentos, lerPedido, mmss, segundos, type Camera, type Corte } from "./projeto.ts";
import { EsquemaTranscricao, palavrasDe } from "../fala/transcrever.ts";
import type { Direcao, Plano } from "./render.ts";
import { type Humor, humorDoCorte } from "./humor.ts";
import { arquivosDeMemes, catalogarMemes, lerCatalogo, memesUsaveis } from "./memes.ts";

const PLANOS: Corte["planos"][number]["plano"][] = ["rosto", "zoom", "aberto", "dividido"];
export const ehTalking = (c: Corte) => ["camera-cheia", "horizontal-camera-cheia"].includes(acharMoldeCorte(c.molde).layout);
/** Corte em pé de gameplay (streamer + jogo, live inteira...): o diretor põe B-roll na faixa do jogo, sem trocar plano. */
export const ehJogo = (c: Corte) => !ehTalking(c) && LAYOUTS[acharMoldeCorte(c.molde).layout].formato === "9:16";

// ---------- rastreio do rosto
/**
 * Centro do rosto (px da live) de 2 em 2 quadros por segundo dentro de cada pedaço, já no tempo do vídeo final.
 * Suavizado (mediana de 5) e com zona morta: só mexe quando o rosto anda de verdade (nada de câmera tremendo).
 */
export async function rastrearRosto(p: string, pecas: { de: number; ate: number; velocidade?: number }[], cam: Camera): Promise<Direcao["rosto"]> {
  const c = cam.caixa;
  const video = fonteDe(p);
  if (!c || !video) return [];
  // v2: guarda também a altura do rosto (a legenda desvia dele)
  const chave = createHash("sha1").update(JSON.stringify(["v2", pecas, c])).digest("hex").slice(0, 12);
  const cache = join(p, "cortes", "tmp", `rosto-${chave}.json`);
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, "utf8"));
  const det = await Detectores.criar();
  const razao = Math.min(LADO / c.w, LADO / c.h), w = Math.max(2, Math.round(c.w * razao)), h = Math.max(2, Math.round(c.h * razao));
  const brutos: { t: number; x: number; y: number; h: number }[] = [];
  let off = 0;
  for (const pc of pecas) {
    const v = pc.velocidade ?? 1;
    let i = 0;
    for await (const q of quadrosRgb(video, { largura: LADO, altura: LADO, fps: 2, inicio: pc.de, duracao: pc.ate - pc.de, filtroAntes: `crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${w}:${h}:flags=area,pad=${LADO}:${LADO}:0:0:color=0x727272` })) {
      const rostos = (await det.detectar(q, razao)).filter((x) => x.classe === "rosto").sort((a, b) => b.w * b.h - a.w * a.h);
      if (rostos[0]) brutos.push({ t: off + (i * 0.5) / v, x: c.x + rostos[0].x + rostos[0].w / 2, y: c.y + rostos[0].y + rostos[0].h / 2, h: rostos[0].h });
      i++;
    }
    off += (pc.ate - pc.de) / v;
  }
  const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const suave = brutos.map((b, i) => { const j = brutos.slice(Math.max(0, i - 2), i + 3); return { t: b.t, x: med(j.map((x) => x.x)), y: med(j.map((x) => x.y)), h: med(j.map((x) => x.h)) }; });
  // zona morta: guarda um ponto só quando o rosto andou (ou chegou perto/longe) mais que 4% da câmera desde o último
  const out: { t: number; x: number; y: number; h: number }[] = [];
  for (const s of suave) { const u = out.at(-1); if (!u || Math.hypot(s.x - u.x, s.y - u.y) > c.w * 0.04 || Math.abs(s.h - u.h) > c.h * 0.06) out.push({ t: Math.round(s.t * 100) / 100, x: Math.round(s.x), y: Math.round(s.y), h: Math.round(s.h) }); }
  mkdirSync(join(p, "cortes", "tmp"), { recursive: true });
  writeFileSync(cache, JSON.stringify(out));
  return out;
}

/**
 * Em quantos quadros do trecho (0 a 1) tem um rosto DENTRO da caixa da câmera. Olha 1 quadro a cada 2 s, só a caixa:
 * rosto de personagem do jogo (cena de filme, close) fora da câmera não conta.
 */
export async function rostoNaCamera(p: string, pecas: { de: number; ate: number }[], cam: Camera): Promise<number> {
  const c = cam.caixa, video = fonteDe(p);
  if (!c || !video) return 0;
  const chave = createHash("sha1").update(JSON.stringify(["presenca-v1", pecas, c])).digest("hex").slice(0, 12);
  const cache = join(p, "cortes", "tmp", `presenca-${chave}.json`);
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, "utf8"));
  const det = await Detectores.criar();
  const razao = Math.min(LADO / c.w, LADO / c.h), w = Math.max(2, Math.round(c.w * razao)), h = Math.max(2, Math.round(c.h * razao));
  let total = 0, com = 0;
  for (const pc of pecas) {
    for await (const q of quadrosRgb(video, { largura: LADO, altura: LADO, fps: 0.5, inicio: pc.de, duracao: pc.ate - pc.de, filtroAntes: `crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${w}:${h}:flags=area,pad=${LADO}:${LADO}:0:0:color=0x727272` })) {
      total++;
      if ((await det.detectar(q, razao)).some((x) => x.classe === "rosto")) com++;
    }
  }
  const r = total ? com / total : 0;
  mkdirSync(join(p, "cortes", "tmp"), { recursive: true });
  writeFileSync(cache, JSON.stringify(r));
  return r;
}

// ---------- agente diretor
/** O guia de edição tirado dos virais (o mesmo da skill "estilo-de-corte"). */
export const GUIA_EDICAO = readFileSync(join(import.meta.dirname, "guia-edicao.md"), "utf8");
const REGRAS_DIRETOR = `Você é o agente de estilo e diretor de edição de cortes de talking head (a pessoa falando com a câmera) para Shorts, Reels e TikTok.
Você recebe a fala com os tempos e uma folha de quadros do vídeo. Primeiro escolha o ESTILO do vídeo, depois dirija momento a momento.
Siga este guia (tirado de vídeos virais do nicho):

${GUIA_EDICAO}

Regras do formato:
- Planos: "zoom" = soco no rosto (1 a 2 s) começando NA palavra forte (diga a palavra em "palavra"); "aberto" = a câmera inteira
  quando ela MOSTRA um objeto (confira nos quadros); o que não for especial é "rosto" (não precisa listar).
- B-roll: "gatilho" = a palavra/expressão exata da fala que cita a coisa (o B-roll começa nela); "onde" = "metade" (B-roll em cima,
  rosto embaixo) ou "cheio" (tela toda, só momento-chave). A busca precisa ser concreta e do mesmo jogo/assunto
  (ex.: "GTA 6 trailer Vice City beach", "Red Dead Redemption 2 swamp gameplay"), nunca genérica.
- Pense como um editor de verdade olhando a tela: o rosto nunca fica coberto (o código põe a legenda embaixo do queixo
  sozinho) e a tela nunca fica com espaço morto. Quando a fala CITA algo concreto que dá para mostrar (um lugar, o fim do
  mapa, um carro, um personagem, um item, outro jogo, uma notícia), ponha um B-roll "metade" ilustrando, começando no
  gatilho. Ex.: "vou de barco até o fim do mapa" → busca "GTA 6 boat edge of the map ocean". Se não achar vídeo, o
  AINCRAD usa uma imagem ilustrativa da mesma busca, então escreva a busca pensando no que aparece na imagem.
- Em um corte de 30 a 60 s com assunto concreto, 1 a 3 B-rolls costumam ser o certo; zero só quando é pura reação/emoção
  sem nada para mostrar.
- Na dúvida entre pôr ou não um elemento, NÃO ponha. Tela limpa ganha de tela poluída.
Responda só um JSON.`;
const REGRAS_DIRETOR_JOGO = `Você é o diretor de edição de cortes de live de GAMEPLAY (streamer na câmera + o jogo) para Shorts, Reels e TikTok.
O molde já está montado (câmera do streamer e jogo). Você recebe a fala com os tempos e uma folha de quadros da live inteira.
Seu trabalho é ILUSTRAR a fala: quando o streamer cita algo que dá para mostrar e que NÃO está na tela agora (um lugar, um carro, um
personagem, uma cena do trailer, "a primeira coisa que vou fazer é conhecer o mar"), entra um B-roll daquilo por cima da faixa do jogo
enquanto ele fala, e o rosto dele continua reagindo.
Siga este guia (tirado de vídeos virais do nicho):

${GUIA_EDICAO}

Regras do formato:
- B-roll: "gatilho" = a palavra/expressão exata da fala que cita a coisa (o B-roll começa nela), 2 a 5 s. Busca concreta, do mesmo
  jogo/assunto e em inglês (ex.: "GTA 6 trailer Jason jumping into ocean", "GTA 6 Vice City beach gameplay"), nunca genérica.
  Se o que ele cita já está aparecendo no jogo (confira nos quadros), NÃO ponha B-roll.
- Planos: deixe a lista vazia (o molde de gameplay não troca plano).
- Na dúvida entre pôr ou não um elemento, NÃO ponha. Tela limpa ganha de tela poluída.
Responda só um JSON.`;

async function folhaDoCorte(p: string, c: Corte, cam: Camera | null): Promise<{ folha: string; tempos: number[] }> {
  const video = fonteDe(p)!;
  const dur = c.trechos.reduce((s, t) => s + t.ate - t.de, 0);
  const n = Math.max(4, Math.min(20, Math.round(dur / 2.5)));
  // tempos da live espalhados pelos pedaços, na proporção de cada um
  const tempos: number[] = [];
  for (let k = 0; k < n; k++) {
    let alvo = ((k + 0.5) / n) * dur;
    for (const t of c.trechos) { const d = t.ate - t.de; if (alvo <= d) { tempos.push(t.de + alvo); break; } alvo -= d; }
  }
  // talking head: só a câmera; gameplay: a live inteira (o diretor precisa ver o que o jogo já mostra)
  const cx = (ehTalking(c) && cam?.caixa) || { x: 0, y: 0, w: cam?.largura ?? 1920, h: cam?.altura ?? 1080 };
  const pasta = join(p, "cortes", "tmp");
  mkdirSync(pasta, { recursive: true });
  const folha = join(pasta, `diretor-${c.id}.jpg`);
  const ent = tempos.flatMap((t) => ["-ss", t.toFixed(2), "-i", video]);
  const cols = 5, linhas = Math.ceil(tempos.length / cols);
  const layout = tempos.map((_, k) => `${(k % cols) * 320}_${Math.floor(k / cols) * 180}`).join("|");
  const filtro = tempos.map((_, k) => `[${k}:v]crop=${cx.w}:${cx.h}:${cx.x}:${cx.y},scale=320:180:force_original_aspect_ratio=increase,crop=320:180,setsar=1[q${k}]`).join(";") + (tempos.length > 1 ? `;${tempos.map((_, k) => `[q${k}]`).join("")}xstack=inputs=${tempos.length}:layout=${layout}:fill=black` : `;[q0]null`);
  await rodar("ffmpeg", ["-y", "-v", "error", ...ent, "-filter_complex", filtro, "-frames:v", "1", "-q:v", "4", folha]);
  void linhas;
  return { folha, tempos };
}

type Broll = { de: number; ate: number; cena?: string; busca?: string; onde: "cheio" | "metade" | "jogo" };
export type Dirigido = { trilha?: string; estilo: "rosto" | "metade"; planos: Corte["planos"]; brolls: Broll[]; motions: Corte["motions"]; baloes: Corte["baloes"] };
type Pal = { palavra: string; inicio: number; fim: number };

const normal = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
/** O começo da palavra (ou expressão) dita perto de `perto` (até 4 s de distância); null se não achou. */
export function acharPalavra(palavras: Pal[], alvo: string, perto: number): { inicio: number; fim: number } | null {
  const a = normal(alvo).split(" ").filter(Boolean);
  if (!a.length) return null;
  let melhor: { inicio: number; fim: number; d: number } | null = null;
  for (let i = 0; i < palavras.length; i++) {
    if (Math.abs(palavras[i].inicio - perto) > 4) continue;
    if (a.every((x, k) => normal(palavras[i + k]?.palavra ?? "") === x)) {
      const d = Math.abs(palavras[i].inicio - perto);
      if (!melhor || d < melhor.d) melhor = { inicio: palavras[i].inicio, fim: palavras[i + a.length - 1].fim, d };
    }
  }
  return melhor && { inicio: melhor.inicio, fim: melhor.fim };
}

/**
 * As travas que deixam a edição limpa (o que a IA errar, o código segura): zoom curto, na palavra e espaçado; B-roll
 * no gatilho e espaçado; nada de dois elementos ao mesmo tempo; no máximo 2 destaques. Tempos da live.
 */
export function travas(d: Dirigido, palavras: Pal[], pedidos: { zoom: { palavra?: string }[]; gatilhos: (string | undefined)[] }): Dirigido {
  const cruza = (a: { de: number; ate: number }, b: { de: number; ate: number }) => a.de < b.ate && a.ate > b.de;
  // B-roll começa no gatilho (se achou a palavra), dura 2 a 5 s e fica a 4 s do anterior
  const brolls: Broll[] = [];
  d.brolls.forEach((b, k) => {
    const g = pedidos.gatilhos[k] ? acharPalavra(palavras, pedidos.gatilhos[k]!, b.de) : null;
    const de = g ? Math.max(0, g.inicio - 0.1) : b.de;
    const ate = de + Math.min(5, Math.max(2, b.ate - b.de));
    const ult = brolls.at(-1);
    if (!ult || de >= ult.ate + 4) brolls.push({ ...b, de, ate });
  });
  // zoom: começa na palavra forte, 1,2 a 1,8 s, 6 s longe do anterior, nunca junto de B-roll ou de "aberto"
  const abertos = d.planos.filter((p) => p.plano !== "zoom");
  const zooms: Corte["planos"] = [];
  d.planos.filter((p) => p.plano === "zoom").forEach((z, k) => {
    const pedida = pedidos.zoom[k]?.palavra;
    const pal = pedida ? acharPalavra(palavras, pedida, z.de) : null;
    if (pedida && palavras.length && !pal) return; // a palavra não foi dita ali: zoom sem motivo, fora
    const de = pal ? Math.max(0, pal.inicio - 0.05) : z.de;
    const fimFrase = pal ? pal.fim + 0.5 : z.ate;
    const x = { de, ate: Math.min(de + 1.8, Math.max(de + 1.2, fimFrase)), plano: "zoom" as const };
    const ult = zooms.at(-1);
    if ((ult && x.de < ult.ate + 6) || brolls.some((b) => cruza(b, x)) || abertos.some((a) => cruza(a, x))) return;
    zooms.push(x);
  });
  const planos = [...abertos.filter((a) => !brolls.some((b) => b.onde === "cheio" && cruza(b, a))), ...zooms].sort((a, b) => a.de - b.de);
  // balões têm prioridade; motions não cruzam balão, B-roll em tela cheia nem outro motion; no máximo 2 destaques
  const baloes = d.baloes.filter((b, i, xs) => b.ate > b.de && !xs.slice(0, i).some((o) => cruza(o, b)));
  const motions: Corte["motions"] = [];
  for (const m of d.motions) {
    if (baloes.some((b) => cruza(b, m)) || brolls.some((b) => b.onde === "cheio" && cruza(b, m)) || motions.some((o) => cruza(o, m))) continue;
    if (m.tipo === "destaque" && motions.filter((o) => o.tipo === "destaque").length >= 2) continue;
    motions.push(m);
  }
  return { estilo: d.estilo, planos, brolls, motions, baloes };
}

/** O agente de estilo e diretor de um corte: estilo, planos, B-rolls, motions e balões do chat. */
export async function dirigirCorte(p: string, c: Corte, chamar: Chamador, desl: number, broll: boolean, folhaPronta?: { folha: string; tempos: number[] }): Promise<Dirigido> {
  const cam = lerCamera(p);
  const jogo = ehJogo(c);
  const { folha, tempos } = folhaPronta ?? await folhaDoCorte(p, c, cam);
  const de = c.trechos[0].de, ate = c.trechos.at(-1)!.ate;
  const fala = frasesDaLive(p).filter((f) => c.trechos.some((t) => f.ate_s > t.de && f.de_s < t.ate)).map((f) => `[${mmss(f.de_s + desl)}] ${f.texto}`).join("\n");
  const cenas = broll ? listarCenas().filter((x) => x.descricao) : [];
  const r = await chamar({
    ponto: "cortes-diretor",
    modelo: "sonnet",
    regras: jogo ? REGRAS_DIRETOR_JOGO : REGRAS_DIRETOR,
    imagem: folha,
    ler: [join(p, "cortes", "tmp")],
    tarefa: `Olhe a imagem ${folha} (leia com a ferramenta Read): ${tempos.length} quadros, da esquerda para a direita e de cima para baixo, nos tempos ${tempos.map((t) => mmss(t + desl)).join(", ")}.

O vídeo vai de ${mmss(de + desl)} a ${mmss(ate + desl)} (tempos da live).${c.trechos.length > 1 ? ` Tem ${c.trechos.length} partes: ${c.trechos.map((t) => `${mmss(t.de + desl)}–${mmss(t.ate + desl)}`).join(", ")}.` : ""}
Formato: ${LAYOUTS[acharMoldeCorte(c.molde).layout].formato === "9:16" ? "vertical (Shorts/Reels)" : "horizontal (YouTube)"}. Assunto: ${c.titulo}.${cerebroPara("diretor", 1400) ? `\nCÉREBRO DO AINCRAD (edição): ${cerebroPara("diretor", 1400)}` : ""}

FALA
${fala}
${broll ? `\nB-ROLLS: ${cenas.length ? `cenas do banco da pessoa (use o nome do arquivo em "cena"):\n${cenasEmTexto(cenas)}` : "o banco da pessoa está vazio: use \"busca\"."}` : "\nB-ROLLS: não use (a pessoa desligou). Sem B-roll, o estilo é \"rosto\"."}

JSON: {"estilo": "metade|rosto", "por_que_estilo": "curto", "trilha": "o clima da música de fundo que combina com o tema: epico|animado|engracado|suspense|emocional|tranquilo|gamer",
 "planos": [{"de": "m:ss", "ate": "m:ss", "plano": "zoom|aberto", "palavra": "a palavra forte (só no zoom)", "motivo": "curto"}],
 "brolls": [{"de": "m:ss", "ate": "m:ss", "gatilho": "palavra exata da fala", "onde": "metade|cheio", "cena": "arquivo do banco ou null", "busca": "o que buscar se não tiver no banco", "motivo": "curto"}],
 "motions": [{"de": "m:ss", "ate": "m:ss", "tipo": "numero|destaque", "texto": "10 MILHÕES", "sub": "de pré-venda"}],
 "baloes": [{"de": "m:ss", "ate": "m:ss", "texto": "a pergunta do chat resumida", "autor": "nome se ela disser, senão vazio"}]}
Listas podem ser vazias. Menos é mais.`,
  });
  const j = extrairJson(r.texto);
  if (j.por_que_estilo) console.log(`  estilo: ${j.estilo} (${String(j.por_que_estilo).slice(0, 140)})`);
  const noVideo = (x: unknown) => segundos(x) - desl;
  const dentro = (a: number, b: number) => c.trechos.some((t) => a < t.ate && b > t.de);
  const lista = (x: unknown) => (Array.isArray(x) ? x : []) as any[];
  // gameplay: sem troca de plano e o B-roll sempre na faixa do jogo (o streamer continua na tela)
  if (jogo) { j.planos = []; j.estilo = "rosto"; for (const b of lista(j.brolls)) b.onde = "jogo"; }
  const planosBrutos = lista(j.planos).map((x) => ({ de: noVideo(x.de), ate: noVideo(x.ate), plano: (PLANOS.includes(x.plano) ? x.plano : "rosto") as Corte["planos"][number]["plano"], palavra: x.palavra ? String(x.palavra) : undefined }))
    .filter((x) => x.ate > x.de && dentro(x.de, x.ate) && x.plano !== "rosto");
  const brollsBrutos = broll ? lista(j.brolls).map((x) => ({ de: noVideo(x.de), ate: Math.min(noVideo(x.ate), noVideo(x.de) + 6), cena: cenas.some((k) => k.arquivo === x.cena) ? String(x.cena) : undefined, busca: x.busca ? String(x.busca).slice(0, 80) : undefined, onde: (x.onde === "cheio" || x.onde === "jogo" ? x.onde : "metade") as Broll["onde"], gatilho: x.gatilho ? String(x.gatilho) : undefined }))
    .filter((x) => x.ate - x.de >= 1 && dentro(x.de, x.ate) && (x.cena || x.busca)) : [];
  const motions = lista(j.motions).map((x) => ({ de: noVideo(x.de), ate: Math.min(noVideo(x.ate), noVideo(x.de) + 2.5), tipo: (x.tipo === "numero" ? "numero" : "destaque") as "numero" | "destaque", texto: String(x.texto ?? "").slice(0, 28).toUpperCase(), sub: String(x.sub ?? "").slice(0, 40) }))
    .filter((x) => x.texto.trim() && x.ate - x.de >= 0.8 && dentro(x.de, x.ate));
  const baloes = lista(j.baloes).map((x) => ({ de: noVideo(x.de), ate: Math.min(noVideo(x.ate), noVideo(x.de) + 7), texto: String(x.texto ?? "").slice(0, 110), autor: String(x.autor ?? "").slice(0, 24) }))
    .filter((x) => x.texto.trim() && x.ate - x.de >= 1 && dentro(x.de, x.ate));
  const t = lerJ(join(p, "transcricao.json"), EsquemaTranscricao);
  // planos na ordem: os zooms ficam na mesma ordem dos pedidos de palavra
  const ordenados = [...planosBrutos].sort((a, b) => a.de - b.de);
  const trilha = typeof j.trilha === "string" && ["epico", "animado", "engracado", "suspense", "emocional", "tranquilo", "gamer"].includes(j.trilha) ? j.trilha : undefined;
  return { trilha, ...travas(
    { estilo: j.estilo === "metade" && broll ? "metade" : "rosto", planos: ordenados.map(({ de, ate, plano }) => ({ de, ate, plano })), brolls: brollsBrutos.map(({ gatilho: _g, ...b }) => b), motions, baloes },
    t ? palavrasDe(t) : [],
    { zoom: ordenados.filter((x) => x.plano === "zoom").map((x) => ({ palavra: x.palavra })), gatilhos: brollsBrutos.map((b) => b.gatilho) },
  ) };
}

/**
 * Todos os rostos da live nos tempos pedidos (em segundos do vídeo no PC), um quadro por tempo, em px da live.
 * A legenda usa isto para desviar dos rostos exatamente na hora em que cada frase aparece.
 */
export async function rostosNosTempos(p: string, tempos: number[], W: number, H: number): Promise<{ x: number; y: number; w: number; h: number }[][]> {
  const video = fonteDe(p);
  if (!video || !tempos.length) return tempos.map(() => []);
  const det = await Detectores.criar();
  const razao = Math.min(LADO / W, LADO / H), w = Math.max(2, Math.round(W * razao)), h = Math.max(2, Math.round(H * razao));
  const out: { x: number; y: number; w: number; h: number }[][] = [];
  for (const t of tempos) {
    const r = await rodar("ffmpeg", ["-v", "error", "-ss", Math.max(0, t).toFixed(2), "-i", video, "-frames:v", "1", "-vf", `scale=${w}:${h}:flags=area,pad=${LADO}:${LADO}:0:0:color=0x727272`, "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]).catch(() => null);
    if (!r || r.stdout.length < LADO * LADO * 3) { out.push([]); continue; }
    const rostos = (await det.detectar(new Uint8Array(r.stdout.subarray(0, LADO * LADO * 3)), razao)).filter((x) => x.classe === "rosto" && x.w > W * 0.02);
    out.push(rostos.map((x) => ({ x: x.x, y: x.y, w: x.w, h: x.h })));
  }
  return out;
}

/** O B-roll tem rosto grande de alguém falando (outro youtuber/streamer)? Olha 3 quadros com o detector de rosto. */
async function temRostoGrande(arquivo: string): Promise<boolean> {
  const det = await Detectores.criar();
  let com = 0;
  for (const t of [0.8, 3, 5.5]) {
    const r = await rodar("ffmpeg", ["-v", "error", "-ss", String(t), "-i", arquivo, "-frames:v", "1", "-vf", `scale=${LADO}:${LADO}:force_original_aspect_ratio=decrease,pad=${LADO}:${LADO}:0:0:color=0x727272`, "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]).catch(() => null);
    if (!r || r.stdout.length < LADO * LADO * 3) continue;
    const rostos = (await det.detectar(new Uint8Array(r.stdout.subarray(0, LADO * LADO * 3)), 1)).filter((x) => x.classe === "rosto");
    // rosto ocupando mais de 9% da largura: é alguém falando com a câmera, não uma cena
    if (rostos.some((x) => x.w > LADO * 0.09)) com++;
  }
  return com >= 2;
}

/**
 * B-roll pela internet: primeiro um vídeo (pedaço de 8 s); se nenhum vídeo servir, uma imagem ilustrativa da mesma busca
 * (a capa em HD de um vídeo do assunto) com movimento lento de câmera, para a parte de cima nunca ficar vazia.
 */
export async function buscarBroll(p: string, busca: string): Promise<string | null> {
  return (await buscarBrollVideo(p, busca)) ?? (await buscarBrollImagem(p, busca).catch((er) => { console.log(`  sem imagem para "${busca}" (${(er as Error).message.slice(0, 100)})`); return null; }));
}

/** Imagem ilustrativa: capas em HD dos vídeos da busca; fica a primeira grande, sem rosto de outro criador, virando um clipe de 8 s com zoom lento. */
export async function buscarBrollImagem(p: string, busca: string): Promise<string | null> {
  const pasta = join(p, "broll");
  mkdirSync(pasta, { recursive: true });
  const nome = `img-${createHash("sha1").update(busca.toLowerCase()).digest("hex").slice(0, 10)}.mp4`;
  if (existsSync(join(pasta, nome))) return `proj:broll/${nome}`;
  const local = join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp");
  const yt = existsSync(local) ? local : "yt-dlp";
  const { spawn } = await import("node:child_process");
  const lista = await new Promise<string>((fim) => {
    const c = spawn(yt, [`ytsearch6:${busca}`, "--flat-playlist", "--print", "%(id)s"], { windowsHide: true });
    let s = "";
    const relogio = setTimeout(() => c.kill(), 60_000);
    c.stdout.on("data", (d) => (s += d));
    c.on("error", () => { clearTimeout(relogio); fim(""); });
    c.on("close", () => { clearTimeout(relogio); fim(s); });
  });
  const ids = lista.split(/\s+/).filter((x) => /^[\w-]{11}$/.test(x));
  const { writeFileSync: gravar, rmSync } = await import("node:fs");
  for (const id of ids) {
    const img = join(pasta, `${nome}.jpg`);
    let ok = false;
    for (const q of ["maxresdefault", "sddefault", "hqdefault"]) {
      const resp = await fetch(`https://i.ytimg.com/vi/${id}/${q}.jpg`).catch(() => null);
      if (!resp?.ok) continue;
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length < 25_000) continue; // a imagem cinza de "sem capa"
      gravar(img, buf); ok = true; break;
    }
    if (!ok) continue;
    const final = join(pasta, nome);
    // zoom lento para dentro (Ken Burns), 8 s, 1280x720, sem áudio
    await rodar("ffmpeg", ["-y", "-v", "error", "-loop", "1", "-i", img, "-vf", "scale=2560:1440:force_original_aspect_ratio=increase,crop=2560:1440,zoompan=z='min(1.0+0.0009*on,1.22)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=240:s=1280x720:fps=30,setsar=1", "-t", "8", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", final]);
    rmSync(img, { force: true });
    if (await temRostoGrande(final).catch(() => false)) { rmSync(final, { force: true }); continue; }
    console.log(`  B-roll "${busca}": imagem ilustrativa (nenhum vídeo serviu)`);
    return `proj:broll/${nome}`;
  }
  return null;
}

/** B-roll em vídeo: o primeiro vídeo bom da busca no YouTube (curto de preferência), só um pedaço de 8 s, sem áudio. */
async function buscarBrollVideo(p: string, busca: string): Promise<string | null> {
  const pasta = join(p, "broll");
  mkdirSync(pasta, { recursive: true });
  const nome = `${createHash("sha1").update(busca.toLowerCase()).digest("hex").slice(0, 10)}.mp4`;
  if (existsSync(join(pasta, nome))) return `proj:broll/${nome}`;
  const yt = existsSync(join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp")) ? join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp") : "yt-dlp";
  const { spawn } = await import("node:child_process");
  const { readdirSync, rmSync: apagar } = await import("node:fs");
  const ff = (await import("../ferramentas.ts")).ferramenta("ffmpeg");
  // 1º vídeos curtos (15 s a 2,5 min): falam de uma coisa só, então qualquer pedaço mostra o assunto (os longos às
  // vezes caem numa parte com texto ou outra coisa); depois os longos. Live nunca. Em cada um, se o formato de 720p
  // falhar no corte de 8 s, o mp4 simples que o YouTube sempre tem.
  const v720 = "bv*[height<=720][ext=mp4]/bv*[height<=720]/b[height<=720]", simples = "18/b[ext=mp4][height<=480]/b";
  const tentativas = [
    { filtro: "duration > 12 & duration < 150 & !is_live", secao: "*3-11", fmt: v720 },
    { filtro: "duration > 12 & duration < 150 & !is_live", secao: "*3-11", fmt: simples },
    { filtro: "duration > 45 & duration < 3600 & !is_live", secao: "*30-38", fmt: v720 },
    { filtro: "duration > 45 & duration < 3600 & !is_live", secao: "*30-38", fmt: simples },
  ];
  let erro = "";
  for (const { filtro, secao, fmt } of tentativas) {
    for (const f of readdirSync(pasta).filter((x) => x.startsWith(`${nome}.`))) apagar(join(pasta, f), { force: true });
    const ok = await new Promise<boolean>((fim) => {
      const c = spawn(yt, [`ytsearch8:${busca}`, "--match-filter", filtro, "--max-downloads", "1", "-f", fmt, "--download-sections", secao, "--force-keyframes-at-cuts", "--no-playlist", "--max-filesize", "200M", ...(isAbsolute(ff) ? ["--ffmpeg-location", ff] : []), "-o", join(pasta, `${nome}.%(ext)s`), "--remux-video", "mp4"], { windowsHide: true });
      let s = "";
      c.stdout.on("data", (d) => (s = (s + d).slice(-600))); c.stderr.on("data", (d) => (s = (s + d).slice(-600)));
      c.on("error", (e) => { erro = e.message; fim(false); });
      // 101 = parou no limite de 1 download (o esperado com --max-downloads)
      c.on("close", (k) => { const bom = k === 0 || k === 101; if (!bom) erro = s.trim().split("\n").pop() ?? ""; fim(bom); });
    });
    if (ok && existsSync(join(pasta, `${nome}.mp4`))) break;
  }
  const baixado = existsSync(join(pasta, `${nome}.mp4`)) ? join(pasta, `${nome}.mp4`) : null;
  if (!baixado) { console.log(`  não consegui baixar o B-roll "${busca}"${erro ? ` (${erro.slice(0, 120)})` : ""}`); return null; }
  // vídeo com tarjas pretas (mesmo com texto em cima delas, tipo cronômetro): fica só o maior bloco de linhas com
  // imagem de verdade, para o B-roll encher a tela sem faixa preta nem letreiro
  const final = join(pasta, nome);
  try {
    const dim = (await rodar("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", baixado])).stdout.toString().trim().split(",").map(Number);
    const LW = 160, LH = 90, somas = new Float64Array(LH);
    for (const t of [1, 3.5, 6]) {
      const r = await rodar("ffmpeg", ["-v", "error", "-ss", String(t), "-i", baixado, "-frames:v", "1", "-vf", `scale=${LW}:${LH},format=gray`, "-f", "rawvideo", "pipe:1"]).catch(() => null);
      if (!r || r.stdout.length < LW * LH) continue;
      for (let y = 0; y < LH; y++) { let s = 0; for (let x = 0; x < LW; x++) s += r.stdout[y * LW + x]; somas[y] += s / LW / 3; }
    }
    // linha "com imagem": bem mais clara que o fundo da tarja (relativo ao vídeo, não um número fixo)
    const ord = [...somas].sort((a, b) => a - b), ref = ord[Math.floor(LH * 0.75)];
    const linhaViva = (y: number) => somas[y] > Math.max(30, ref * 0.6);
    let melhor = { de: 0, ate: LH }, ini = -1, achou = false;
    for (let y = 0; y <= LH; y++) {
      if (y < LH && linhaViva(y)) { if (ini < 0) ini = y; continue; }
      if (ini >= 0) { if (!achou || y - ini > melhor.ate - melhor.de) { melhor = { de: ini, ate: y }; achou = true; } ini = -1; }
    }
    const alt = melhor.ate - melhor.de;
    // menos da metade do vídeo é imagem (resto é tarja, letreiro): B-roll ruim, fica de fora
    if (achou && alt < LH * 0.5) { const { renameSync } = await import("node:fs"); mkdirSync(join(pasta, "descartados"), { recursive: true }); renameSync(baixado, join(pasta, "descartados", nome)); console.log(`  B-roll "${busca}" descartado: quase tudo tarja ou letreiro`); return null; }
    if (achou && dim.length === 2 && alt < LH * 0.92) {
      const ch = Math.floor((alt / LH) * dim[1] / 2) * 2, cy = Math.floor((melhor.de / LH) * dim[1] / 2) * 2;
      await rodar("ffmpeg", ["-y", "-v", "error", "-i", baixado, "-vf", `crop=${dim[0]}:${ch}:0:${cy}`, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", final]);
      const { rmSync } = await import("node:fs");
      rmSync(baixado, { force: true });
      if (await temRostoGrande(final).catch(() => false)) { rmSync(final, { force: true }); console.log(`  B-roll "${busca}" descartado: tem rosto de alguém falando (outro criador)`); return null; }
      return `proj:broll/${nome}`;
    }
  } catch { /* sem cortar tarja: usa como veio */ }
  const { renameSync, rmSync } = await import("node:fs");
  renameSync(baixado, final);
  if (await temRostoGrande(final).catch(() => false)) { rmSync(final, { force: true }); console.log(`  B-roll "${busca}" descartado: tem rosto de alguém falando (outro criador)`); return null; }
  return `proj:broll/${nome}`;
}

/**
 * Confere os B-rolls baixados da internet: a IA olha um quadro de cada e só fica com os que mostram mesmo o que a fala
 * cita, sem rosto de outro criador de conteúdo e sem letreiro/tarja. Devolve os índices aprovados.
 */
export async function conferirBrolls(p: string, itens: { arquivo: string; busca: string }[], chamar: Chamador): Promise<Set<number>> {
  if (!itens.length) return new Set();
  const pasta = join(p, "cortes", "tmp");
  mkdirSync(pasta, { recursive: true });
  const folha = join(pasta, `brolls-${Date.now()}.jpg`);
  const ent = itens.flatMap((x) => ["-ss", "3", "-i", join(p, x.arquivo.slice(5))]);
  const layout = itens.map((_, k) => `${(k % 4) * 320}_${Math.floor(k / 4) * 180}`).join("|");
  const filtro = itens.map((_, k) => `[${k}:v]scale=320:180:force_original_aspect_ratio=decrease,pad=320:180:(ow-iw)/2:(oh-ih)/2,setsar=1[q${k}]`).join(";") + (itens.length > 1 ? `;${itens.map((_, k) => `[q${k}]`).join("")}xstack=inputs=${itens.length}:layout=${layout}:fill=black` : `;[q0]null`);
  await rodar("ffmpeg", ["-y", "-v", "error", ...ent, "-filter_complex", filtro, "-frames:v", "1", "-q:v", "4", folha]);
  const r = await chamar({
    ponto: "cortes-broll-conferir", modelo: "sonnet", imagem: folha, ler: [pasta],
    regras: "Você confere B-rolls para um editor de vídeo. Olhe a imagem com a ferramenta Read. Responda só um JSON.",
    tarefa: `A imagem ${folha} tem ${itens.length} quadro(s), da esquerda para a direita e de cima para baixo (4 por linha), um de cada B-roll baixado.
Aprove só o B-roll que mostra MESMO o que foi buscado, é imagem de jogo/trailer/cena limpa e NÃO tem: rosto de outro youtuber/streamer falando para a câmera, tela dividida, letreiro grande, cronômetro ou tarja preta grande.
${itens.map((x, k) => `${k + 1}. buscado: "${x.busca}"`).join("\n")}
JSON: {"aprovados": [números dos quadros aprovados]}`,
  });
  const j = extrairJson(r.texto);
  return new Set((Array.isArray(j.aprovados) ? j.aprovados : []).map((n: unknown) => Number(n) - 1).filter((n: number) => n >= 0 && n < itens.length));
}

/** Dirige os cortes talking head (ou só os ids pedidos): planos, rastreio fica para a montagem, B-rolls viram cenas. */
export async function dirigirCortes(p: string, chamar: Chamador, ids?: string[]) {
  const m = lerMomentos(p);
  if (!m) throw new Error("ainda não escolhi os momentos");
  const pd = lerPedido(p), desl = deslocamento(p);
  const lista = m.cortes.filter((c) => (!ids?.length || ids.includes(c.id)) && (ehTalking(c) || ehJogo(c)));
  if (!lista.length) return console.log("nenhum vídeo para dirigir");
  for (const [i, c] of lista.entries()) {
    console.log(`agente diretor ${i + 1} de ${lista.length}: ${c.id} (${c.titulo})`);
    try {
      const fh = await folhaDoCorte(p, c, lerCamera(p));
      const d = await dirigirCorte(p, c, chamar, desl, pd.brolls, fh);
      // agente de humor: legenda de meme, efeito no tempo da piada e às vezes um B-roll de jogo que faz a piada
      let humor: Humor = { memes: [], efeitos: [], brolls: [], midias: [] };
      if (pd.humor) {
        try {
          const fala = frasesDaLive(p).filter((f) => c.trechos.some((t) => f.ate_s > t.de && f.de_s < t.ate)).map((f) => `[${mmss(f.de_s + desl)}] ${f.texto}`).join("\n");
          // banco de memes da pessoa: cataloga o que entrou de novo na pasta; música conhecida fica de fora (direitos no YouTube)
          if (arquivosDeMemes().length > lerCatalogo().length) await catalogarMemes(chamar).catch((e) => console.log(`  aviso: não catalogei os memes novos (${(e as Error).message.slice(0, 100)})`));
          const memes = memesUsaveis().filter((m) => !m.musica);
          humor = await humorDoCorte(c, chamar, { desl, fala, folha: fh.folha, tempos: fh.tempos, ocupado: [...d.motions, ...d.baloes], brollsDiretor: d.brolls, broll: pd.brolls && pd.broll_internet, memes });
          if (humor.memes.length || humor.efeitos.length || humor.brolls.length || humor.midias.length) console.log(`  humor: ${humor.memes.length} legenda(s) de meme, ${humor.midias.length} meme(s) do banco, ${humor.efeitos.length} efeito(s), ${humor.brolls.length} B-roll(s) de piada`);
        } catch (er) { console.log(`  aviso: o agente de humor não conseguiu (${(er as Error).message.slice(0, 140)}); segue sem`); }
      }
      const piadas: Broll[] = humor.brolls.map((b) => ({ ...b, onde: ehJogo(c) ? "jogo" : "cheio" }));
      const novos: Corte["cenas"] = [];
      const daInternet: { idx: number; arquivo: string; busca: string }[] = [];
      for (const b of [...d.brolls, ...piadas].sort((x, y) => x.de - y.de)) {
        let arquivo = b.cena;
        if (!arquivo && b.busca && pd.broll_internet) { console.log(`buscando B-roll: ${b.busca}`); arquivo = (await buscarBroll(p, b.busca)) ?? undefined;
          // não achou um bom: tenta a busca mais simples (as 3 primeiras palavras + "gameplay")
          const simples = b.busca.split(/\s+/).slice(0, 3).join(" ") + " gameplay";
          if (!arquivo && simples.toLowerCase() !== b.busca.toLowerCase()) { console.log(`buscando B-roll: ${simples}`); arquivo = (await buscarBroll(p, simples)) ?? undefined; }
          if (arquivo) daInternet.push({ idx: novos.length, arquivo, busca: b.busca }); }
        if (arquivo) novos.push({ de: b.de, ate: b.ate, arquivo, desde: 0, onde: b.onde === "jogo" ? "jogo" : d.estilo === "metade" ? b.onde : "cheio", encaixe: "cobrir" });
      }
      // os da internet passam pela conferência da IA (o que não mostra o que foi falado, ou mostra outro youtuber, sai)
      if (daInternet.length) {
        try {
          const ok = await conferirBrolls(p, daInternet, chamar);
          const fora = new Set(daInternet.filter((_, k) => !ok.has(k)).map((x) => x.idx));
          if (fora.size) console.log(`  ${fora.size} B-roll(s) da internet reprovado(s) na conferência`);
          for (const i of [...fora].sort((a, b) => b - a)) novos.splice(i, 1);
        } catch (er) { console.log(`  aviso: a IA não conseguiu olhar os B-rolls (${(er as Error).message.slice(0, 100)}); ficam os que passaram na conferência automática (sem tarja e sem rosto de outro criador)`); }
      }
      const atual = lerMomentos(p)!, x = atual.cortes.find((y) => y.id === c.id)!;
      x.planos = d.planos;
      x.estilo = d.estilo;
      x.motions = [...d.motions, ...humor.memes].sort((a, b) => a.de - b.de);
      x.baloes = d.baloes;
      // memes do banco: a imagem/vídeo entra inteiro por cima do jogo; o som dele vira efeito no mesmo instante
      const memesCena: Corte["cenas"] = humor.midias.filter((m) => m.meme.tipo !== "audio").map((m) => ({ de: m.de, ate: m.ate, arquivo: `meme:${m.meme.arquivo}`, desde: 0, onde: ehJogo(c) ? "jogo" : "cheio", encaixe: "caber" }));
      const memesSom: Corte["efeitos"] = humor.midias.filter((m) => m.meme.som).map((m) => ({ de: m.de, som: `meme:${m.meme.arquivo}`, volume: 0.7, dur: m.ate - m.de }));
      x.efeitos = [...humor.efeitos, ...memesSom].sort((a, b) => a.de - b.de);
      if (d.trilha) x.trilha = d.trilha;
      // B-rolls do diretor somam com as cenas que a escolha já tinha posto (sem repetir o mesmo trecho)
      // o diretor refaz: os B-rolls que ele mesmo pôs antes saem; as cenas do banco ficam
      const antigas = x.cenas.filter((o) => !o.arquivo.startsWith("proj:broll/") && !o.arquivo.startsWith("meme:"));
      const juntas = [...novos, ...memesCena];
      x.cenas = [...antigas, ...juntas.filter((nv) => !antigas.some((o) => nv.de < o.ate && nv.ate > o.de))].sort((a, b) => a.de - b.de);
      delete x.arquivo;
      gravarJ(join(p, "momentos.json"), atual);
      console.log(`  estilo "${d.estilo}": ${d.planos.length} troca(s) de plano, ${novos.length} B-roll(s), ${d.motions.length} motion(s), ${d.baloes.length} balão(ões) do chat, ${humor.memes.length} meme(s), ${humor.efeitos.length} efeito(s) de humor`);
    } catch (er) { console.log(`aviso: o diretor não conseguiu dirigir ${c.id} (${(er as Error).message.slice(0, 200)}); fica no plano normal`); }
  }
}
