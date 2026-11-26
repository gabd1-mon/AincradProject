// A câmera virtual: para cada plano do clipe, decide o recorte (tamanho e posição) que preenche a tela de
// saída sem sobrar faixa preta e deixa o assunto no centro. Só conta; não lê vídeo (fácil de testar).
//
// Regras:
// - O recorte tem sempre a proporção da saída e fica sempre dentro da área útil: por isso nunca sobra borda.
// - Um tipo de assunto por plano (o de maior prioridade que aparece em pelo menos 30% das amostras).
// - Assunto que quase não anda: câmera parada. Que anda: câmera acompanha, suave e com velocidade máxima.
// - Pode aproximar além do mínimo (até zoom_maximo) para conseguir pôr o assunto no centro.
import type { Caixa } from "./detectar.ts";
import type { RegrasEnquadramento } from "../modos.ts";
import type { Retangulo } from "./area.ts";

export type Assunto = RegrasEnquadramento["prioridade"][number];

export interface Amostra {
  /** segundos desde o começo do clipe */
  t: number;
  /** caixas em pixels da área útil */
  caixas: Caixa[];
}

export interface Ponto {
  t: number;
  /** canto de cima à esquerda do recorte, em pixels da área útil */
  x: number;
  y: number;
}

export interface PlanoCamera {
  de_s: number;
  ate_s: number;
  /**
   * "grupo" = vários rostos do mesmo tamanho (comemoração, foto do time): câmera parada no meio do grupo.
   * "seguro" = sem zoom extra e câmera parada no meio: usado quando o zoom fez aparecer borda.
   */
  assunto: Assunto | "grupo" | "seguro";
  camera: "parada" | "acompanha";
  zoom: number;
  /** tamanho do recorte, em pixels da área útil */
  w: number;
  h: number;
  pontos: Ponto[];
  /**
   * "recorte": o recorte (w x h nos pontos) enche a tela.
   * "desfoque": o recorte (a área inteira do plano, em pé) vai inteiro no meio, com ele mesmo ampliado e
   * desfocado atrás. Câmera parada; nada é cortado do vídeo.
   */
  layout: "recorte" | "desfoque";
}

/** Onde fica o rosto no recorte, de cima para baixo (0,45 = um pouco acima do meio, como em entrevista). */
export const ROSTO_ALTURA = 0.45;
/** Pessoa grande: mira o peito/cabeça, não a cintura. */
const PESSOA_ALTURA = 0.3;

/** Ponto do assunto de um tipo numa amostra, ou null se ele não aparece. */
export function pontoDoAssunto(caixas: Caixa[], tipo: Assunto, W: number, H: number): { x: number; y: number } | null {
  const centro = (c: Caixa) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 });
  if (tipo === "centro") return { x: W / 2, y: H / 2 };
  if (tipo === "rosto") {
    const r = caixas.filter((c) => c.classe === "rosto").sort((a, b) => b.w * b.h - a.w * a.h)[0];
    return r ? centro(r) : null;
  }
  if (tipo === "bola") {
    const b = caixas.filter((c) => c.classe === "bola").sort((a, b) => b.nota - a.nota)[0];
    return b ? centro(b) : null;
  }
  const ps = caixas.filter((c) => c.classe === "pessoa");
  if (!ps.length) return null;
  const maior = [...ps].sort((a, b) => b.w * b.h - a.w * a.h)[0];
  if (maior.w * maior.h > 0.05 * W * H) return { x: maior.x + maior.w / 2, y: maior.y + maior.h * PESSOA_ALTURA };
  // jogada aberta: o meio do grupo, pesando quem aparece maior
  let sx = 0, sy = 0, sp = 0;
  for (const p of ps) {
    const peso = p.w * p.h;
    sx += (p.x + p.w / 2) * peso;
    sy += (p.y + p.h / 2) * peso;
    sp += peso;
  }
  return { x: sx / sp, y: sy / sp };
}

const centroDe = (c: Caixa) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 });

/** Rostos que contam: os que têm pelo menos 30% do tamanho do maior (rosto pequeno no fundo não conta). */
export function rostosGrandes(caixas: Caixa[]): Caixa[] {
  const rs = caixas.filter((c) => c.classe === "rosto");
  const maior = Math.max(0, ...rs.map((r) => r.w * r.h));
  return rs.filter((r) => r.w * r.h >= 0.3 * maior);
}

/** Amostra de grupo: 3 ou mais rostos com pelo menos metade do tamanho do maior. */
export function ehGrupo(caixas: Caixa[]): boolean {
  const rs = caixas.filter((c) => c.classe === "rosto");
  const maior = Math.max(0, ...rs.map((r) => r.w * r.h));
  return rs.filter((r) => r.w * r.h >= 0.5 * maior).length >= 3;
}

/**
 * Segue UM rosto pelo plano: começa no maior e, a cada amostra, fica com o rosto mais perto do anterior.
 * Só troca de pessoa se a seguida sumir por mais de `trocaApos_s`; aí pega o maior.
 * Sem isso, a câmera pula de jogador em jogador quando o "maior rosto" muda.
 */
export function seguirRosto(amostras: Amostra[], W: number, trocaApos_s = 1): ({ x: number; y: number } | null)[] {
  let atual: { x: number; y: number; w: number } | null = null;
  let vistoEm = -Infinity;
  return amostras.map((a) => {
    const rs = rostosGrandes(a.caixas);
    if (!rs.length) return null;
    if (atual) {
      const ref = atual;
      const perto = rs
        .map((r) => ({ r, d: Math.hypot(centroDe(r).x - ref.x, centroDe(r).y - ref.y) }))
        .sort((p, q) => p.d - q.d)[0];
      if (perto.d <= Math.max(0.15 * W, 2 * ref.w)) {
        atual = { ...centroDe(perto.r), w: perto.r.w };
        vistoEm = a.t;
        return { x: atual.x, y: atual.y };
      }
      if (a.t - vistoEm <= trocaApos_s) return null;
    }
    const maior = [...rs].sort((p, q) => q.w * q.h - p.w * p.h)[0];
    atual = { ...centroDe(maior), w: maior.w };
    vistoEm = a.t;
    return { x: atual.x, y: atual.y };
  });
}

/** Preenche os buracos de uma série: linha reta entre os conhecidos, e repete o mais perto nas pontas. */
export function preencher(serie: ({ x: number; y: number } | null)[]): { x: number; y: number }[] | null {
  const conhecidos = serie.map((p, i) => (p ? i : -1)).filter((i) => i >= 0);
  if (!conhecidos.length) return null;
  return serie.map((p, i) => {
    if (p) return p;
    const antes = conhecidos.filter((k) => k < i).pop();
    const depois = conhecidos.find((k) => k > i);
    if (antes === undefined) return serie[depois!]!;
    if (depois === undefined) return serie[antes]!;
    const a = serie[antes]!, b = serie[depois]!, f = (i - antes) / (depois - antes);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  });
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const par = (v: number) => Math.max(2, 2 * Math.floor(v / 2));

/** Maior recorte com a proporção da saída que cabe na área útil (zoom 1). */
export function recorteCheio(W: number, H: number, proporcao: number): { w: number; h: number } {
  return W / H > proporcao ? { w: H * proporcao, h: H } : { w: W, h: W / proporcao };
}

/**
 * Planeja a câmera de um plano. `amostras` são só as que caem dentro dele.
 * `limite` é a área útil deste plano (em pixels da área útil do clipe): o recorte nunca sai dela.
 */
export function planejarPlano(
  amostrasClipe: Amostra[],
  de: number,
  ate: number,
  limite: Retangulo,
  proporcao: number,
  regras: RegrasEnquadramento,
  seguro = false,
): PlanoCamera {
  const W = limite.w, H = limite.h;
  const amostras = amostrasClipe.map((a) => ({ t: a.t, caixas: a.caixas.map((c) => ({ ...c, x: c.x - limite.x, y: c.y - limite.y })) }));
  // 1. tipo de assunto do plano
  let assunto: PlanoCamera["assunto"] = "centro";
  let serie: { x: number; y: number }[] | null = null;
  for (const tipo of seguro ? (["centro"] as const) : regras.prioridade) {
    const pts = tipo === "rosto" ? seguirRosto(amostras, W) : amostras.map((a) => pontoDoAssunto(a.caixas, tipo, W, H));
    const achou = pts.filter(Boolean).length;
    if (tipo === "centro" || (amostras.length && achou / amostras.length >= 0.3)) {
      assunto = tipo;
      serie = preencher(pts);
      // muitos rostos parecidos na maior parte do plano: enquadra o grupo, sem perseguir ninguém
      if (tipo === "rosto" && amostras.filter((a) => ehGrupo(a.caixas)).length >= amostras.length / 2) {
        assunto = "grupo";
        const todos = amostras.flatMap((a) => rostosGrandes(a.caixas).map(centroDe));
        const meio = { x: mediana(todos.map((p) => p.x)), y: mediana(todos.map((p) => p.y)) };
        serie = amostras.map(() => meio);
      }
      break;
    }
  }
  const tempos = amostras.length ? amostras.map((a) => a.t) : [de];
  if (!serie || !serie.length) serie = tempos.map(() => ({ x: W / 2, y: H / 2 }));
  if (seguro) assunto = "seguro";

  // 2. tamanho do recorte: o cheio dividido pelo zoom; zoom extra só para conseguir centralizar
  const cheio = recorteCheio(W, H, proporcao);
  const subidaRosto = assunto === "rosto" ? (0.5 - ROSTO_ALTURA) : 0;
  let zoom = regras.zoom_minimo;
  if (assunto === "rosto" || assunto === "bola" || assunto === "pessoa") {
    const mx = mediana(serie.map((p) => p.x));
    const my = mediana(serie.map((p) => p.y));
    // largura máxima que ainda deixa o assunto no meio sem o recorte sair da área
    const meiaW = Math.min(mx, W - mx);
    const wPeloX = 2 * meiaW;
    // na vertical, o centro do recorte fica um pouco abaixo do rosto: resolve h em my + subida*h
    const hPeloY = Math.min(my / (0.5 - subidaRosto), (H - my) / (0.5 + subidaRosto));
    const wPossivel = Math.min(wPeloX, hPeloY * proporcao);
    zoom = limitar(cheio.w / Math.max(1, wPossivel), regras.zoom_minimo, regras.zoom_maximo);
  }
  let w = par(cheio.w / zoom);
  let h = par(w / proporcao);
  if (h > H) { h = par(H); w = par(h * proporcao); }
  if (w > W) { w = par(W); h = par(w / proporcao); }
  zoom = Math.round((cheio.w / w) * 1000) / 1000;

  // 3. caminho do centro do recorte, sempre dentro da área
  const dentro = (c: { x: number; y: number }) => ({ x: limitar(c.x, w / 2, W - w / 2), y: limitar(c.y, h / 2, H - h / 2) });
  const alvos = serie.map((p) => ({ x: p.x, y: p.y + subidaRosto * h }));
  const xs = alvos.map((a) => a.x), ys = alvos.map((a) => a.y);
  const andou = Math.max((Math.max(...xs) - Math.min(...xs)) / W, (Math.max(...ys) - Math.min(...ys)) / H);
  let camera: PlanoCamera["camera"] = "parada";
  let caminho: { x: number; y: number }[];
  if (andou < regras.camera.parada_se_mover_menos_que || alvos.length < 3) {
    const c = dentro({ x: mediana(xs), y: mediana(ys) });
    caminho = alvos.map(() => c);
  } else {
    camera = "acompanha";
    // média móvel centrada
    const meia = Math.max(1, Math.round((regras.camera.suavizar_s * regras.camera.amostras_por_s) / 2));
    const suave = alvos.map((_, i) => {
      const viz = alvos.slice(Math.max(0, i - meia), i + meia + 1);
      return { x: viz.reduce((s, v) => s + v.x, 0) / viz.length, y: viz.reduce((s, v) => s + v.y, 0) / viz.length };
    });
    // velocidade máxima (em larguras do recorte por segundo)
    caminho = [dentro(suave[0])];
    for (let i = 1; i < suave.length; i++) {
      const passo = regras.camera.velocidade_max * w * Math.max(1e-3, tempos[i] - tempos[i - 1]);
      const ant = caminho[i - 1];
      const alvo = dentro(suave[i]);
      caminho.push({ x: ant.x + limitar(alvo.x - ant.x, -passo, passo), y: ant.y + limitar(alvo.y - ant.y, -passo, passo) });
    }
  }
  const pontos = caminho.map((c, i) => ({
    t: Math.round(tempos[i] * 1000) / 1000,
    x: Math.round(limitar(c.x - w / 2, 0, W - w)) + limite.x,
    y: Math.round(limitar(c.y - h / 2, 0, H - h)) + limite.y,
  }));
  return { de_s: de, ate_s: ate, assunto, camera, zoom, w, h, pontos, layout: "recorte" };
}

/**
 * Divide o clipe pelos cortes e planeja cada plano. `trecho` diz a área útil de cada plano (sem ele, a área
 * inteira) e se aquele plano vai no enquadramento seguro.
 */
export function planejarClipe(
  amostras: Amostra[],
  cortes_s: number[],
  duracao: number,
  W: number,
  H: number,
  proporcao: number,
  regras: RegrasEnquadramento,
  trecho: (de: number, ate: number) => { limite: Retangulo; seguro: boolean } = () => ({ limite: { x: 0, y: 0, w: W, h: H }, seguro: false }),
): PlanoCamera[] {
  const bordas = [0, ...cortes_s.filter((c) => c > 0 && c < duracao), duracao];
  return bordas.slice(1).map((ate, i) => {
    const de = bordas[i];
    const { limite, seguro } = trecho(de, ate);
    if (regras.vertical.estilo === "desfoque" && limite.w / limite.h < regras.vertical.usar_se_proporcao_menor_que) {
      return planoComDesfoque(de, ate, limite);
    }
    return planejarPlano(amostras.filter((a) => a.t >= de - 1e-6 && a.t < ate - 1e-6), de, ate, limite, proporcao, regras, seguro);
  });
}

/** Vídeo em pé inteiro no meio, com fundo desfocado: sem recorte, sem zoom, câmera parada. */
export function planoComDesfoque(de: number, ate: number, limite: Retangulo): PlanoCamera {
  const par = (v: number) => v - (v % 2);
  return {
    de_s: de,
    ate_s: ate,
    assunto: "centro",
    camera: "parada",
    zoom: 1,
    w: par(limite.w),
    h: par(limite.h),
    pontos: [{ t: de, x: limite.x, y: limite.y }],
    layout: "desfoque",
  };
}
