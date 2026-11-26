// Medidas de imagem em quadros RGB pequenos (amostras de 2 por segundo):
// borda preta, vinheta, saturação, brilho, paleta e matizes.

export type TipoQuadro = "cheio" | "pilar" | "tarja" | "janela" | "borda_parcial" | "flutuante" | "fundo_escuro" | "preto";

const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * Classifica o quadro quanto à borda preta.
 * - pilar: faixas pretas dos lados (vídeo em pé dentro do 16:9)
 * - tarja: faixas em cima e embaixo
 * - janela: faixas nos quatro lados
 * - borda_parcial: faixa num lado só
 * - flutuante: print ou quadro solto sobre fundo escuro, sem encostar nas bordas (design, não borda)
 * - fundo_escuro: fundo preto com texto ou gráfico solto (escolha de design, não borda)
 * - preto: quadro todo escuro
 * Uma coluna (ou linha) só é borda se TODOS os pixels dela forem pretos (os três canais baixos; azul puro
 * não é preto); vinheta não engana. E a faixa tem que terminar num degrau nítido de brilho.
 */
export function classificarBorda(rgb: Uint8Array, largura: number, altura: number, limiar = 24): TipoQuadro {
  return medirFaixas(rgb, largura, altura, limiar).tipo;
}

export interface Faixas {
  tipo: TipoQuadro;
  /** largura (em pixels deste quadro) de cada faixa preta de verdade; 0 = sem faixa naquele lado */
  esq: number;
  dir: number;
  topo: number;
  base: number;
}

/** Igual a classificarBorda, mas devolve também o tamanho de cada faixa (para recortar). */
export function medirFaixas(rgb: Uint8Array, largura: number, altura: number, limiar = 24): Faixas {
  const so = (tipo: TipoQuadro): Faixas => ({ tipo, esq: 0, dir: 0, topo: 0, base: 0 });
  const forca = (k: number) => Math.max(rgb[k], rgb[k + 1], rgb[k + 2]);
  const colunaClara = new Uint8Array(largura);
  const linhaClara = new Uint8Array(altura);
  let claros = 0;
  let x0 = largura, x1 = -1, y0 = altura, y1 = -1;
  for (let y = 0; y < altura; y++) {
    for (let x = 0; x < largura; x++) {
      const k = (y * largura + x) * 3;
      if (forca(k) > limiar) {
        claros++;
        colunaClara[x] = 1;
        linhaClara[y] = 1;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (claros < 0.02 * largura * altura) return so("preto");
  let caixa = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (forca((y * largura + x) * 3) > limiar) caixa++;
    }
  }
  if (caixa / ((x1 - x0 + 1) * (y1 - y0 + 1)) < 0.5) return so("fundo_escuro");
  // conteúdo pequeno sobre o preto (frase digitada, logo): é desenho. Faixa de verdade deixa pelo menos ~31% da
  // tela com imagem (vídeo em pé dentro do 16:9).
  if ((x1 - x0 + 1) * (y1 - y0 + 1) < 0.25 * largura * altura) return so("fundo_escuro");

  const esq = colunaClara.indexOf(1);
  const dir = largura - 1 - colunaClara.lastIndexOf(1);
  const topo = linhaClara.indexOf(1);
  const base = altura - 1 - linhaClara.lastIndexOf(1);
  const minX = Math.max(2, Math.round(0.02 * largura));
  const minY = Math.max(2, Math.round(0.02 * altura));
  /** fração de pixels claros e força média (maior canal) num retângulo */
  const regiao = (xa: number, xb: number, ya: number, yb: number) => {
    let c = 0, s = 0, n = 0;
    for (let y = Math.max(0, ya); y <= Math.min(altura - 1, yb); y++) {
      for (let x = Math.max(0, xa); x <= Math.min(largura - 1, xb); x++) {
        const v = forca((y * largura + x) * 3);
        if (v > limiar) c++;
        s += v;
        n++;
      }
    }
    return { fracao: n ? c / n : 0, media: n ? s / n : 0 };
  };
  const faixaClara = (xa: number, xb: number, ya: number, yb: number) => regiao(xa, xb, ya, yb).fracao;
  // Faixa preta de verdade termina num degrau: logo depois dela a imagem já é clara em boa parte da extensão
  // e bem mais clara que o limiar. Lado escuro que clareia aos poucos (degradê, cena noturna) não é faixa.
  // Olha as duas linhas logo depois da faixa (a primeira pode ser a mistura da beirada).
  const degrau = (a: { fracao: number; media: number }, b: { fracao: number; media: number }) =>
    Math.max(a.fracao, b.fracao) >= 0.5 && Math.max(a.media, b.media) >= 2 * limiar;
  const fEsq = esq >= minX && degrau(regiao(esq, esq, y0, y1), regiao(esq + 1, esq + 1, y0, y1));
  const xd = largura - 1 - dir;
  const fDir = dir >= minX && degrau(regiao(xd, xd, y0, y1), regiao(xd - 1, xd - 1, y0, y1));
  const fTopo = topo >= minY && degrau(regiao(x0, x1, topo, topo), regiao(x0, x1, topo + 1, topo + 1));
  const yb = altura - 1 - base;
  const fBase = base >= minY && degrau(regiao(x0, x1, yb, yb), regiao(x0, x1, yb - 1, yb - 1));
  const lados = fEsq && fDir;
  const cimaBaixo = fTopo && fBase;
  const com = (tipo: TipoQuadro): Faixas => ({ tipo, esq: fEsq ? esq : 0, dir: fDir ? dir : 0, topo: fTopo ? topo : 0, base: fBase ? base : 0 });
  if (lados && cimaBaixo) return com("janela");

  // Borda de verdade: a imagem encosta na outra dupla de lados de ponta a ponta.
  // Print ou quadro flutuando sobre fundo escuro não encosta (tem fundo em cima e embaixo dele).
  const fy = Math.max(1, Math.round(0.03 * altura));
  const fx = Math.max(1, Math.round(0.03 * largura));
  if (lados) {
    const encosta = faixaClara(x0, x1, 0, fy - 1) >= 0.6 && faixaClara(x0, x1, altura - fy, altura - 1) >= 0.6;
    return encosta ? com("pilar") : so("flutuante");
  }
  if (cimaBaixo) {
    const encosta = faixaClara(0, fx - 1, y0, y1) >= 0.6 && faixaClara(largura - fx, largura - 1, y0, y1) >= 0.6;
    return encosta ? com("tarja") : so("flutuante");
  }
  // Faixa num lado só: a imagem que sobra ainda encosta de ponta a ponta nos dois lados vizinhos (vídeo deslocado).
  // Texto gigante ou peça sobre fundo bem escuro tem margem dos lados: é design (fundo_escuro), não borda.
  // (No vídeo do Yamal, "OUSMANE DEMBÉLÉ" em nome gigante virou "borda" e reprovou o portão à toa.)
  const encostaLargura = x0 <= fx && x1 >= largura - 1 - fx;
  const encostaAltura = y0 <= fy && y1 >= altura - 1 - fy;
  const parcial = ((fTopo || fBase) && encostaLargura) || ((fEsq || fDir) && encostaAltura);
  if (parcial) return com("borda_parcial");
  if (fEsq || fDir || fTopo || fBase) return so("fundo_escuro");
  return so("cheio");
}

/**
 * Razão entre o brilho dos cantos e o brilho do centro. 1 = sem vinheta; quanto menor, mais escuro nos cantos.
 * Devolve null em quadro escuro demais para medir.
 */
export function razaoVinheta(rgb: Uint8Array, largura: number, altura: number): number | null {
  const media = (xa: number, xb: number, ya: number, yb: number) => {
    let s = 0, n = 0;
    for (let y = Math.floor(ya); y < Math.ceil(yb); y++) {
      for (let x = Math.floor(xa); x < Math.ceil(xb); x++) {
        const k = (y * largura + x) * 3;
        s += luma(rgb[k], rgb[k + 1], rgb[k + 2]);
        n++;
      }
    }
    return s / n;
  };
  const w = largura, h = altura;
  const centro = media(w * 0.25, w * 0.75, h * 0.25, h * 0.75);
  if (centro < 25) return null;
  const cw = w * 0.15, ch = h * 0.15;
  const cantos =
    (media(0, cw, 0, ch) + media(w - cw, w, 0, ch) + media(0, cw, h - ch, h) + media(w - cw, w, h - ch, h)) / 4;
  return cantos / centro;
}

/** Saturação média (0 a 1) e brilho médio (0 a 255). */
export function saturacaoEBrilho(rgb: Uint8Array): { saturacao: number; brilho: number } {
  let s = 0, l = 0;
  const n = rgb.length / 3;
  for (let k = 0; k < rgb.length; k += 3) {
    const r = rgb[k], g = rgb[k + 1], b = rgb[k + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    s += mx === 0 ? 0 : (mx - mn) / mx;
    l += luma(r, g, b);
  }
  return { saturacao: s / n, brilho: l / n };
}

/** Matiz em graus (0 a 360), saturação e valor (0 a 1). */
export function hsv(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, mx === 0 ? 0 : d / mx, mx / 255];
}

/** Junta a cor de muitos quadros para tirar a paleta e os matizes no fim. */
export class AcumuladorDeCor {
  // histograma de 4 bits por canal (4096 caixas), com a soma da cor real para não perder precisão
  peso = new Float64Array(4096);
  soma = new Float64Array(4096 * 3);
  matizes = new Float64Array(12);
  pixels = 0;

  adicionar(rgb: Uint8Array): void {
    for (let k = 0; k < rgb.length; k += 3) {
      const r = rgb[k], g = rgb[k + 1], b = rgb[k + 2];
      const c = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      this.peso[c]++;
      this.soma[c * 3] += r;
      this.soma[c * 3 + 1] += g;
      this.soma[c * 3 + 2] += b;
      const [h, s, v] = hsv(r, g, b);
      if (s > 0.4 && v > 0.25) this.matizes[Math.floor(h / 30) % 12]++;
    }
    this.pixels += rgb.length / 3;
  }

  /** Paleta por k-médias com peso, começo determinístico (mesmo vídeo, mesma paleta). */
  paleta(k = 6): { hex: string; parcela: number }[] {
    const caixas: { cor: [number, number, number]; peso: number }[] = [];
    for (let c = 0; c < 4096; c++) {
      if (this.peso[c] > 0) {
        const p = this.peso[c];
        caixas.push({ cor: [this.soma[c * 3] / p, this.soma[c * 3 + 1] / p, this.soma[c * 3 + 2] / p], peso: p });
      }
    }
    if (!caixas.length) return [];
    const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const ordenadas = [...caixas].sort((a, b) => b.peso - a.peso);
    const centros: number[][] = [];
    for (const cx of ordenadas) {
      if (centros.length >= k) break;
      if (centros.every((c) => dist(c, cx.cor) >= 40)) centros.push([...cx.cor]);
    }
    let pesos: number[] = [];
    for (let it = 0; it < 20; it++) {
      const novas = centros.map(() => [0, 0, 0]);
      pesos = centros.map(() => 0);
      for (const cx of caixas) {
        let melhor = 0, md = Infinity;
        for (let j = 0; j < centros.length; j++) {
          const d = dist(centros[j], cx.cor);
          if (d < md) { md = d; melhor = j; }
        }
        pesos[melhor] += cx.peso;
        for (let q = 0; q < 3; q++) novas[melhor][q] += cx.cor[q] * cx.peso;
      }
      for (let j = 0; j < centros.length; j++) if (pesos[j] > 0) centros[j] = novas[j].map((v) => v / pesos[j]);
    }
    const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
    return centros
      .map((c, j) => ({ hex: hex(c), parcela: Math.round((pesos[j] / this.pixels) * 1000) / 1000 }))
      .filter((p) => p.parcela > 0)
      .sort((a, b) => b.parcela - a.parcela);
  }

  /** Parcela da tela com cor forte (saturação > 0,4) em cada faixa de 30 graus de matiz. */
  faixasDeMatiz(): { de_grau: number; parcela: number }[] {
    return [...this.matizes].map((v, i) => ({ de_grau: i * 30, parcela: Math.round((v / (this.pixels || 1)) * 1000) / 1000 }));
  }
}
