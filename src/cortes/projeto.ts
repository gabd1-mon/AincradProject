// Projeto de cortes: uma pasta por live em <projetos>/_cortes/<nome>. O que a pessoa pediu fica em pedido.json; cada
// etapa grava o seu arquivo (fonte.mp4, audio.wav, transcricao.json, energia.json, camera.json, momentos.json) e as
// saídas vão para cortes/. Fica fora da lista de Vídeos e do "Importar projeto" (pasta começa com _).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { pastaProjetos } from "../config.ts";

export const MARCA_CORTES = ".sharingan-cortes";
export const raizCortes = () => join(pastaProjetos(), "_cortes");
export const VIDEO = /\.(mp4|mov|mkv|webm|m4v|flv|ts)$/i;

export const EsquemaPedido = z.object({
  link: z.string().default(""),
  verticais: z.number().int().min(0).max(60).default(8),
  longos: z.number().int().min(0).max(10).default(1),
  /** duração de cada vídeo longo, em minutos */
  minutos_longo: z.number().min(1).max(180).default(12),
  /** melhores: junta os melhores momentos; missao: um trecho contínuo (uma missão inteira); livre: o texto manda */
  tipo_longo: z.enum(["melhores", "missao", "livre"]).default("melhores"),
  texto_longo: z.string().default(""),
  /** duração dos verticais, em segundos */
  min_vertical: z.number().min(5).max(170).default(20),
  max_vertical: z.number().min(10).max(180).default(70),
  /** true: cada corte dura o que o momento pede (acaba quando a ideia acaba, sem enrolar); o mínimo e o máximo não valem */
  duracao_auto: z.boolean().default(true),
  /** vazio = a IA acha sozinha os melhores momentos do vídeo inteiro */
  categorias: z.array(z.string()).default([]),
  texto: z.string().default(""),
  /** "auto" = a IA escolhe o molde de cada vídeo (pelo tipo da live e do momento) */
  moldes_verticais: z.array(z.string()).default(["auto"]),
  molde_longo: z.string().default("auto"),
  /** true: cada corte sai em todos os moldes marcados; false: os moldes se revezam entre os cortes */
  todos_moldes: z.boolean().default(false),
  /** música de fundo: auto = as do AINCRAD (feitas por código), minhas = a pasta/playlist da pessoa, nenhuma */
  musica: z.enum(["auto", "minhas", "nenhuma"]).default("auto"),
  /** B-rolls: o agente diretor põe cenas quando a fala cita algo que dá para ilustrar */
  brolls: z.boolean().default(true),
  /** quando o banco de cenas não tem o B-roll, busca no YouTube e baixa um pedaço de 8 s */
  broll_internet: z.boolean().default(false),
  /** efeitos sonoros automáticos (whoosh nas cenas, impacto na headline) */
  efeitos: z.boolean().default(true),
  /** agente de humor: legenda de meme e efeito sonoro no tempo da piada, quando o momento é engraçado de verdade */
  humor: z.boolean().default(true),
  /** nomes difíceis (streamer, jogo, personagens) para a transcrição acertar */
  nomes: z.string().default(""),
  /** só um pedaço da live, em segundos do relógio da live (null = a live toda) */
  trecho_de: z.number().min(0).nullable().default(null),
  trecho_ate: z.number().min(0).nullable().default(null),
});
export type Pedido = z.infer<typeof EsquemaPedido>;

export const Trecho = z.object({ de: z.number(), ate: z.number(), rotulo: z.string().default("") });

/** O que a pessoa muda à mão num corte (editor da galeria). Vazio = o que o molde manda. */
export const EsquemaAjustes = z.object({
  /** ritmo: 0,5 = metade da velocidade, 2 = o dobro */
  velocidade: z.number().min(0.5).max(2).default(1),
  /** volume da live depois de nivelar: 0 = sem som, 1 = normal, 2 = o dobro */
  volume: z.number().min(0).max(2).default(1),
  headline: z.boolean().optional(),
  headline_segundos: z.number().min(0).max(600).optional(),
  legenda: z.boolean().optional(),
  /** zoom no jogo (1 = a tela toda) e onde fica o centro do recorte (0 a 1) */
  zoom: z.number().min(1).max(3).default(1),
  centro_x: z.number().min(0).max(1).default(0.5),
  centro_y: z.number().min(0).max(1).default(0.5),
  /** gradiente | vida | fractal | pasta | arquivo:<nome> (um vídeo do banco da pessoa) */
  satisfatorio: z.string().optional(),
  /** câmera do streamer ajustada à mão (arrastando na prévia): deslocamento em fração da tela e zoom */
  cam_dx: z.number().min(-0.5).max(0.5).default(0),
  cam_dy: z.number().min(-0.5).max(0.5).default(0),
  cam_zoom: z.number().min(1).max(3).default(1),
  /** true: a câmera fica parada onde a pessoa deixou (não segue o rosto) */
  cam_fixa: z.boolean().optional(),
  /** false = nunca pôr B-roll no lugar da câmera do streamer (o agente de contexto desliga quando cobriu o streamer) */
  broll_camera: z.boolean().optional(),
  /** false = sem a legenda traduzida da fala do jogo (o revisor desliga quando a legenda do próprio jogo já é legível) */
  traducao: z.boolean().optional(),
});
export type Ajustes = z.infer<typeof EsquemaAjustes>;

// ---------- edição completa (editor estilo Premiere): faixas de vídeo, textos, legenda e áudio, no tempo do vídeo final
const CorHex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const EsquemaClipe = z.object({
  id: z.string(),
  /** entrada e saída na live (tempo do vídeo no PC) */
  de: z.number().min(0),
  ate: z.number().min(0),
  velocidade: z.number().min(0.25).max(4).default(1),
  volume: z.number().min(0).max(3).default(1),
});
export const EsquemaTexto = z.object({
  id: z.string(),
  texto: z.string().max(300),
  /** no vídeo final, em segundos */
  ini: z.number().min(0),
  fim: z.number().min(0),
  /** centro do texto, de 0 a 1 da largura e da altura */
  x: z.number().min(0).max(1).default(0.5),
  y: z.number().min(0).max(1).default(0.15),
  tam: z.number().min(20).max(260).default(90),
  cor: CorHex.default("#FFFFFF"),
  /** "" = sem tarja (só contorno) */
  fundo: z.union([CorHex, z.literal("")]).default("#EB1D20"),
  fonte: z.enum(["Anton", "Bebas Neue", "Barlow"]).default("Anton"),
  caixa_alta: z.boolean().default(true),
  /** headline = a do gancho (a galeria mexe nela); titulo = título de parte do longo */
  papel: z.enum(["headline", "titulo", "texto"]).default("texto"),
});
export const EsquemaAudioExtra = z.object({
  id: z.string(),
  /** som:<arquivo> (efeitos), trilha:<arquivo>, meu:<arquivo> (enviado), musica:<arquivo> (pasta da pessoa) ou
   *  yt:<clima>/<arquivo> (biblioteca sem direito autoral do YouTube) */
  arquivo: z.string().regex(/^(?:(som|trilha|meu|musica):[^\\/]+|yt:[a-z]+\/[^\\/]+|meme:(?!.*\.\.)[^\\]+)$/),
  ini: z.number().min(0),
  /** quanto tempo toca (null = o arquivo inteiro; a música de fundo, até o fim do vídeo) */
  dur: z.number().min(0.05).nullable().default(null),
  /** de onde começa dentro do arquivo (em segundos): a música dividida continua de onde parou */
  desde: z.number().min(0).default(0),
  volume: z.number().min(0).max(3).default(1),
  /** música de fundo: toca em loop e abaixa sozinha quando tem fala */
  fundo: z.boolean().default(false),
});
export const EsquemaEdicao = z.object({
  clipes: z.array(EsquemaClipe).min(1),
  textos: z.array(EsquemaTexto).default([]),
  audios: z.array(EsquemaAudioExtra).default([]),
  legenda: z.object({
    mostrar: z.boolean().default(true),
    estilo: z.enum(["amarela", "branca-contorno", "branca-caixa", "karaoke-verde"]).optional(),
    posicao: z.number().min(0.05).max(0.95).optional(),
    /** palavra trocada ou tirada ("" = some), pela chave do começo dela na live ("123.45") */
    trocas: z.record(z.string(), z.string()).default({}),
  }).prefault({}),
  /**
   * Camadas do molde mexidas à mão no editor (como no CapCut): pela posição da região no molde ("r0", "r1"...),
   * o deslocamento (fração da tela) e a escala em volta do centro. Vazio = o molde como ele é.
   */
  camadas: z.record(z.string(), z.object({
    dx: z.number().min(-1.5).max(1.5).default(0),
    dy: z.number().min(-1.5).max(1.5).default(0),
    escala: z.number().min(0.1).max(5).default(1),
    oculta: z.boolean().default(false),
    /** largura e altura da caixa (sem esticar: mostra mais ou menos da live naquele lado) */
    lw: z.number().min(0.2).max(4).default(1),
    lh: z.number().min(0.2).max(4).default(1),
    /** recorte da live: zoom (menos de 1 = mostra mais área) e para onde ele anda (fração da live) */
    rz: z.number().min(0.25).max(4).default(1),
    rx: z.number().min(-1).max(1).default(0),
    ry: z.number().min(-1).max(1).default(0),
  })).default({}),
});
export type Edicao = z.infer<typeof EsquemaEdicao>;
export type Clipe = z.infer<typeof EsquemaClipe>;
export const duracaoEdicao = (e: Edicao) => e.clipes.reduce((s, c) => s + (c.ate - c.de) / c.velocidade, 0);
export const chavePalavra = (inicio: number) => inicio.toFixed(2);
export const EsquemaCorte = z.object({
  id: z.string(),
  tipo: z.enum(["vertical", "longo"]),
  titulo: z.string(),
  headline: z.string(),
  categoria: z.string().default(""),
  por_que: z.string().default(""),
  forca: z.number().default(5),
  trechos: z.array(Trecho).min(1),
  molde: z.string(),
  /** pedidos de mudança da pessoa, na ordem */
  pedidos: z.array(z.object({ texto: z.string(), em: z.string(), resposta: z.string().default("") })).default([]),
  ajustes: EsquemaAjustes.prefault({}),
  /** cenas do banco que entram por cima (corte para a cena) enquanto a pessoa fala delas; tempos da live */
  cenas: z.array(z.object({ de: z.number(), ate: z.number(), arquivo: z.string(), desde: z.number().default(0), onde: z.enum(["cheio", "metade", "jogo"]).default("cheio"),
    /** "cobrir": enche a faixa (B-roll); "caber": inteiro no meio da faixa, sem cortar (meme com texto) */
    encaixe: z.enum(["cobrir", "caber"]).default("cobrir") })).default([]),
  /** talking head: o plano de cada trecho que o agente diretor escolheu (o que não está aqui é "rosto"); tempos da live */
  planos: z.array(z.object({ de: z.number(), ate: z.number(), plano: z.enum(["rosto", "zoom", "aberto", "dividido"]) })).default([]),
  /** talking head: o estilo de edição que o agente de estilo escolheu (rosto grande ou B-roll em cima e rosto embaixo) */
  estilo: z.enum(["rosto", "metade"]).optional(),
  /** clima da música de fundo (biblioteca do YouTube sem direito autoral) que o diretor escolheu pelo tema */
  trilha: z.string().optional(),
  /** motions que ilustram a fala (número grande, palavra em destaque); tempos da live */
  motions: z.array(z.object({ de: z.number(), ate: z.number(), tipo: z.enum(["numero", "destaque", "meme"]), texto: z.string(), sub: z.string().default("") })).default([]),
  /** agente de humor: efeitos sonoros no tempo da piada (som:<arquivo> da pasta de sons); tempos da live */
  efeitos: z.array(z.object({ de: z.number(), som: z.string().regex(/^(?:som:[^\\/]+|meme:(?!.*\.\.)[^\\]+)$/), volume: z.number().default(0.8), dur: z.number().optional() })).default([]),
  /** balões com a pergunta do chat enquanto a pessoa lê; tempos da live */
  baloes: z.array(z.object({ de: z.number(), ate: z.number(), texto: z.string(), autor: z.string().default("") })).default([]),
  /** a edição feita no editor (quando tem, manda na montagem) */
  edicao: EsquemaEdicao.optional(),
  arquivo: z.string().optional(),
  /** flash-forward: o pico (tempos da live) passa primeiro, com uma pergunta na tela, e a história vem depois */
  gancho: z.object({ de: z.number(), ate: z.number(), texto: z.string().default(""), transicao: z.enum(["rebobinar", "flash", "corte"]).default("rebobinar"), volta_texto: z.string().default("") }).optional(),
  /** frase curtíssima na tela no começo da história, para quem nunca viu a live entender */
  contexto: z.string().optional(),
  /** o que o agente de contexto achou e corrigiu (roda uma vez por corte) */
  revisao: z.object({ nota: z.number(), historia: z.string().default(""), problemas: z.array(z.object({ t: z.number(), tipo: z.string(), detalhe: z.string() })).default([]), corrigido: z.array(z.string()).default([]), em: z.string(), descartado: z.boolean().optional(), nota_final: z.number().optional() }).optional(),
});
export type Corte = z.infer<typeof EsquemaCorte>;

export const EsquemaMomentos = z.object({
  criado: z.string(),
  cortes: z.array(EsquemaCorte),
  avisos: z.array(z.string()).default([]),
});
export type Momentos = z.infer<typeof EsquemaMomentos>;

export const EsquemaCamera = z.object({
  /** retângulo da câmera do streamer, em pixels da live; null = não achei câmera */
  caixa: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).nullable(),
  largura: z.number(),
  altura: z.number(),
  /** canto: câmera pequena sobre o jogo; cheia: a live é só a câmera (conversa) */
  tipo: z.enum(["canto", "cheia", "nenhuma"]),
  confianca: z.number(),
  manual: z.boolean().default(false),
  quadro_s: z.number(),
});
export type Camera = z.infer<typeof EsquemaCamera>;

export const lerJ = <T>(f: string, esquema?: z.ZodType<T>): T | null => {
  if (!existsSync(f)) return null;
  const j = JSON.parse(readFileSync(f, "utf8"));
  return esquema ? esquema.parse(j) : j;
};
export const gravarJ = (f: string, d: unknown) => writeFileSync(f, JSON.stringify(d, null, 2));

export const lerPedido = (p: string) => EsquemaPedido.parse(lerJ(join(p, "pedido.json")) ?? {});
export const lerMomentos = (p: string) => lerJ(join(p, "momentos.json"), EsquemaMomentos);
export const lerCamera = (p: string) => lerJ(join(p, "camera.json"), EsquemaCamera);

/** O vídeo da live: fonte.<ext> (baixado ou enviado). */
export function fonteDe(p: string): string | null {
  if (!existsSync(p)) return null;
  const f = readdirSync(p).find((x) => /^fonte\.[a-z0-9]+$/i.test(x) && VIDEO.test(x));
  return f ? join(p, f) : null;
}

export function pastaCortes(p: string) {
  const d = join(p, "cortes");
  mkdirSync(d, { recursive: true });
  return d;
}

export const mmss = (s: number) => {
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
};

/** "1:02:03", "12:34", "75" ou 75 → segundos. */
export function segundos(x: unknown): number {
  if (typeof x === "number") return x;
  const s = String(x ?? "").trim().replace(",", ".");
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const partes = s.split(":").map(Number);
  if (partes.some((n) => Number.isNaN(n))) return NaN;
  return partes.reduce((t, n) => t * 60 + n, 0);
}

export const duracaoDe = (c: Corte) => (c.edicao ? duracaoEdicao(c.edicao) : c.trechos.reduce((t, x) => t + x.ate - x.de, 0) / (c.ajustes?.velocidade ?? 1));

/**
 * Quando só um pedaço da live foi baixado (link + minutagem), o vídeo no PC começa nesse ponto. Todo tempo guardado é
 * do vídeo no PC; na tela e para a IA, soma o deslocamento (o relógio da live).
 */
export const deslocamento = (p: string) => lerJ<{ trecho?: [number, number] | null }>(join(p, "origem.json"))?.trecho?.[0] ?? 0;

/** A parte da live pedida, em tempo do vídeo no PC: [início, fim]. */
export function janelaPedida(p: string, duracao: number): [number, number] {
  const pd = lerPedido(p), d = deslocamento(p);
  const de = pd.trecho_de != null ? Math.max(0, pd.trecho_de - d) : 0;
  const ate = pd.trecho_ate != null ? Math.min(duracao, pd.trecho_ate - d) : duracao;
  return ate > de ? [de, ate] : [0, duracao];
}
