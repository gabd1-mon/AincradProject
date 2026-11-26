// Moldes de cortes de live: como a tela é montada (câmera do streamer, jogo, vídeo satisfatório), a headline do
// gancho e a legenda. Os prontos ficam aqui no código; os do canal da pessoa ficam em moldes-cortes/<id>.json
// (criados na aba Cortes, à mão ou pedindo para a IA).
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

const RAIZ = join(import.meta.dirname, "..", "..");
export const PASTA_MOLDES_CORTES = join(RAIZ, "moldes-cortes");

export const LAYOUTS = {
  "cam-cima-jogo-baixo": { formato: "9:16", nome: "Streamer em cima, jogo embaixo", usaCamera: true },
  "jogo-cima-cam-baixo": { formato: "9:16", nome: "Jogo em cima, streamer embaixo", usaCamera: true },
  "tela-cima-satisfatorio-baixo": { formato: "9:16", nome: "Live em cima, vídeo satisfatório embaixo", usaCamera: false },
  "cam-cima-satisfatorio-baixo": { formato: "9:16", nome: "Streamer em cima, vídeo satisfatório embaixo", usaCamera: true },
  "jogo-cheio-cam-flutuando": { formato: "9:16", nome: "Jogo na tela toda, streamer flutuando", usaCamera: true },
  "tela-inteira-fundo-borrado": { formato: "9:16", nome: "Live inteira no meio, fundo borrado", usaCamera: false },
  "camera-cheia": { formato: "9:16", nome: "Talking head: a pessoa na tela toda", usaCamera: true },
  "horizontal-tela-inteira": { formato: "16:9", nome: "Horizontal (YouTube), live inteira", usaCamera: false },
  "horizontal-cam-destaque": { formato: "16:9", nome: "Horizontal, câmera do streamer ampliada no canto", usaCamera: true },
  "horizontal-camera-cheia": { formato: "16:9", nome: "Horizontal talking head: a pessoa na tela toda", usaCamera: true },
} as const;
export type Layout = keyof typeof LAYOUTS;

export const ESTILOS_LEGENDA = {
  amarela: "Amarela grossa, 2 palavras por vez (estilo cortes)",
  "branca-contorno": "Branca com contorno preto, 2 palavras",
  "branca-caixa": "Branca numa tarja preta, 3 palavras",
  "karaoke-verde": "Frase curta com a palavra falada em verde",
} as const;

export const SATISFATORIOS = {
  gradiente: "Cores se misturando devagar",
  vida: "Pixels que nascem e somem (jogo da vida)",
  fractal: "Mergulho infinito num fractal",
  pasta: "Meus vídeos (pasta satisfatorios/)",
} as const;

const Cor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const EsquemaMoldeCorte = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  nome: z.string().min(1),
  descricao: z.string().default(""),
  layout: z.enum(Object.keys(LAYOUTS) as [Layout, ...Layout[]]),
  /** altura da parte de cima, de 0,25 a 0,75 da tela (nos layouts empilhados) */
  divisao: z.number().min(0.25).max(0.75).default(0.45),
  headline: z.object({
    mostrar: z.boolean().default(true),
    /** quanto tempo a headline fica na tela; 0 = o vídeo todo */
    segundos: z.number().min(0).max(600).default(4),
    cor: Cor.default("#FFFFFF"),
    fundo: Cor.default("#EB1D20"),
    fonte: z.enum(["Anton", "Bebas Neue", "Barlow"]).default("Anton"),
  }).prefault({}),
  legenda: z.object({
    mostrar: z.boolean().default(true),
    estilo: z.enum(Object.keys(ESTILOS_LEGENDA) as [keyof typeof ESTILOS_LEGENDA, ...(keyof typeof ESTILOS_LEGENDA)[]]).default("amarela"),
    fonte: z.enum(["Anton", "Bebas Neue", "Barlow"]).default("Anton"),
    /** altura da legenda na tela, de 0 (topo) a 1 (pé) */
    posicao: z.number().min(0.1).max(0.9).default(0.62),
    caixa_alta: z.boolean().default(true),
  }).prefault({}),
  satisfatorio: z.enum(Object.keys(SATISFATORIOS) as [keyof typeof SATISFATORIOS, ...(keyof typeof SATISFATORIOS)[]]).default("gradiente"),
  /** borda em volta da câmera flutuante */
  borda: Cor.default("#FFFFFF"),
  proprio: z.boolean().default(false),
});
export type MoldeCorte = z.infer<typeof EsquemaMoldeCorte>;

const m = (x: z.input<typeof EsquemaMoldeCorte>) => EsquemaMoldeCorte.parse(x);
export const MOLDES_PRONTOS: MoldeCorte[] = [
  m({ id: "streamer-em-cima", nome: "Streamer em cima", descricao: "A câmera do streamer em cima e o jogo embaixo. Headline vermelha no gancho e legenda amarela.", layout: "cam-cima-jogo-baixo", divisao: 0.4, legenda: { posicao: 0.66 } }),
  m({ id: "jogo-em-cima", nome: "Jogo em cima", descricao: "O jogo em cima e a reação do streamer embaixo. Bom quando a jogada é o mais importante.", layout: "jogo-cima-cam-baixo", divisao: 0.58, headline: { fundo: "#111111", cor: "#FFD400" }, legenda: { posicao: 0.58, estilo: "branca-contorno" } }),
  m({ id: "satisfatorio", nome: "Live + satisfatório", descricao: "A live inteira em cima (sem cortar nada) e um vídeo satisfatório embaixo, para prender quem rola o feed.", layout: "tela-cima-satisfatorio-baixo", divisao: 0.5, headline: { segundos: 0, fundo: "#000000", cor: "#FFFFFF" }, legenda: { posicao: 0.5, estilo: "branca-caixa", fonte: "Barlow" }, satisfatorio: "gradiente" }),
  m({ id: "streamer-satisfatorio", nome: "Streamer + satisfatório", descricao: "Só o rosto do streamer em cima e o satisfatório embaixo. Para momentos de fala e reação.", layout: "cam-cima-satisfatorio-baixo", divisao: 0.5, legenda: { posicao: 0.64 }, satisfatorio: "vida" }),
  m({ id: "cam-flutuando", nome: "Câmera flutuando", descricao: "O jogo na tela toda e a câmera do streamer flutuando em cima, com borda.", layout: "jogo-cheio-cam-flutuando", headline: { fundo: "#7B2CFF" }, legenda: { posicao: 0.7, estilo: "karaoke-verde" } }),
  m({ id: "noticia", nome: "Tela inteira com headline", descricao: "A live inteira no meio, fundo borrado, headline fixa em cima o vídeo todo.", layout: "tela-inteira-fundo-borrado", headline: { segundos: 0, fundo: "#FFD400", cor: "#000000" }, legenda: { posicao: 0.68, estilo: "branca-contorno" } }),
  m({ id: "talking-head", nome: "Talking head", descricao: "A pessoa grande no meio (seguindo o rosto), headline em cima e legenda embaixo. O agente diretor dá zoom, abre o plano quando ela mostra algo e põe B-roll quando ela fala de algo.", layout: "camera-cheia", headline: { fundo: "#EB1D20" }, legenda: { posicao: 0.62 } }),
  m({ id: "longo-limpo", nome: "Longo limpo (YouTube)", descricao: "16:9, a live como ela é, com um título no começo de cada parte. Sem legenda.", layout: "horizontal-tela-inteira", headline: { segundos: 3, fundo: "#EB1D20" }, legenda: { mostrar: false } }),
  m({ id: "longo-legendado", nome: "Longo legendado (YouTube)", descricao: "16:9 com legenda branca embaixo e título em cada parte.", layout: "horizontal-tela-inteira", headline: { segundos: 3, fundo: "#111111", cor: "#FFD400" }, legenda: { estilo: "branca-contorno", fonte: "Barlow", posicao: 0.88, caixa_alta: false } }),
  m({ id: "longo-talking-head", nome: "Longo talking head", descricao: "16:9 com a pessoa na tela toda, legenda e as cenas do banco entrando quando ela fala delas.", layout: "horizontal-camera-cheia", headline: { segundos: 3, fundo: "#111111", cor: "#FFD400" }, legenda: { estilo: "branca-contorno", fonte: "Barlow", posicao: 0.88, caixa_alta: false } }),
  m({ id: "longo-cam-destaque", nome: "Longo com câmera ampliada", descricao: "16:9 com a câmera do streamer maior no canto, para quem assiste no celular ver a reação.", layout: "horizontal-cam-destaque", headline: { segundos: 3 }, legenda: { mostrar: false } }),
];

export const formatoDo = (mo: MoldeCorte) => LAYOUTS[mo.layout].formato;

export function listarMoldesCortes(pasta = PASTA_MOLDES_CORTES): MoldeCorte[] {
  const proprios = existsSync(pasta)
    ? readdirSync(pasta).filter((f) => f.endsWith(".json")).flatMap((f) => {
        const r = EsquemaMoldeCorte.safeParse(JSON.parse(readFileSync(join(pasta, f), "utf8")));
        return r.success ? [{ ...r.data, proprio: true }] : [];
      })
    : [];
  return [...proprios, ...MOLDES_PRONTOS.filter((p) => !proprios.some((x) => x.id === p.id))];
}

export function acharMoldeCorte(id: string, pasta = PASTA_MOLDES_CORTES): MoldeCorte {
  const mo = listarMoldesCortes(pasta).find((x) => x.id === id);
  if (!mo) throw new Error(`molde de corte não existe: ${id}`);
  return mo;
}

export const idDoNome = (nome: string) => nome.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "meu-molde";

export function salvarMoldeCorte(dado: unknown, pasta = PASTA_MOLDES_CORTES): MoldeCorte {
  const mo = EsquemaMoldeCorte.parse({ ...(dado as object), proprio: true });
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, `${mo.id}.json`), JSON.stringify(mo, null, 2));
  return mo;
}

export function apagarMoldeCorte(id: string, pasta = PASTA_MOLDES_CORTES) {
  const f = join(pasta, `${idDoNome(id)}.json`);
  if (!existsSync(f)) throw new Error("só dá para apagar moldes do seu canal");
  rmSync(f);
}

/** Tipos de momento que a pessoa marca na aba (a IA procura só os marcados, mais o texto livre). */
export const CATEGORIAS = [
  { id: "euforia", nome: "Euforia", dica: "grito, comemoração, o streamer explode de alegria" },
  { id: "morte", nome: "Morte no jogo", dica: "o streamer ou alguém no jogo morre, é derrubado ou explode" },
  { id: "tiroteio", nome: "Tiroteio / ação", dica: "troca de tiros, fuga, perseguição, luta" },
  { id: "engracado", nome: "Engraçado", dica: "piada, situação ridícula, risada forte" },
  { id: "susto", nome: "Susto", dica: "jump scare, grito de susto, coisa inesperada" },
  { id: "raiva", nome: "Raiva (rage)", dica: "o streamer fica bravo, xinga o jogo, rage quit" },
  { id: "tristeza", nome: "Tristeza", dica: "momento triste, decepção, desabafo" },
  { id: "vitoria", nome: "Vitória / clutch", dica: "jogada impossível, virada, missão cumprida" },
  { id: "polemica", nome: "Fala polêmica", dica: "opinião forte, treta, revelação" },
  { id: "chat", nome: "Reação ao chat", dica: "o streamer lê e reage a uma mensagem ou doação" },
] as const;
