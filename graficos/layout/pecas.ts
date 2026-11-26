// Onde fica cada coisa em cada peça (em px, tela 1920x1080). Contas puras: os componentes do Remotion usam
// estas caixas para posicionar, e o teste de colisão usa as mesmas caixas para provar que nada se sobrepõe.
import { COR, FOLGA, SEGURA_LAYOUT as SEGURA, TELA, type NomeFonte } from "../tema.ts";
import { encaixar, medir, type Encaixe } from "./texto.ts";

export interface Caixa {
  id: string;
  /** fundo: elemento que passa da borda de propósito (mapa em tela cheia, jogador recortado saindo embaixo) */
  papel: "texto" | "quadro" | "cartao" | "barra" | "fundo";
  x: number;
  y: number;
  w: number;
  h: number;
  /** caixa de dentro de outra (texto no cartão): pode sobrepor o pai, nunca outro texto */
  dentroDe?: string;
  texto?: {
    linhas: string[];
    fonte: NomeFonte;
    tamanho: number;
    entrelinha: number;
    espacamento: number;
    alinhar: "left" | "center" | "right";
    cor: string;
  };
}

export interface Layout {
  caixas: Caixa[];
  avisos: string[];
}

const W = TELA.largura, H = TELA.altura;
const meio = (w: number) => (W - w) / 2;

function caixaDeTexto(id: string, e: Encaixe, x: number, y: number, fonte: NomeFonte, entrelinha: number, espacamento: number, alinhar: "left" | "center" | "right", cor: string, w = e.largura): Caixa {
  return { id, papel: "texto", x, y, w, h: e.altura, texto: { linhas: e.linhas, fonte, tamanho: e.tamanho, entrelinha, espacamento, alinhar, cor } };
}

function avisar(avisos: string[], nome: string, e: Encaixe, onde: string) {
  if (!e.coube) avisos.push(`${nome}: o texto não coube em ${onde} nem no menor tamanho (${e.tamanho} px, ${e.linhas.length} linhas). Encurte.`);
}

// ---------- 1. máquina de escrever ----------
export interface DadosMaquina { texto: string }
export function layoutMaquina(d: DadosMaquina): Layout {
  const avisos: string[] = [];
  const texto = d.texto.toUpperCase();
  const larguraMax = 0.7 * SEGURA.w;
  const e = encaixar({ texto, fonte: "BebasNeue", max: 116, min: 48, larguraMax, linhasMax: 3, entrelinha: 1.05, espacamento: 0.02 });
  avisar(avisos, "maquina_de_escrever", e, "3 linhas");
  const cursor = 0.12 * e.tamanho; // o cursor fica depois da última letra
  const w = e.largura + cursor;
  return { caixas: [caixaDeTexto("texto", e, meio(w), (H - e.altura) / 2, "BebasNeue", 1.05, 0.02, "left", COR.heroi, w)], avisos };
}

// ---------- 2. número grande ----------
export interface DadosNumero { numero: string; legenda?: string; cor?: "branco" | "amarelo" | "vermelho" }
export function layoutNumero(d: DadosNumero): Layout {
  const avisos: string[] = [];
  const cor = d.cor === "amarelo" ? COR.marcaTexto : d.cor === "vermelho" ? COR.heroi : COR.branco;
  const num = encaixar({ texto: d.numero, fonte: "Anton", max: 420, min: 120, larguraMax: 0.8 * SEGURA.w, linhasMax: 1, entrelinha: 1.0 });
  avisar(avisos, "numero_grande", num, "1 linha");
  const leg = d.legenda
    ? encaixar({ texto: d.legenda.toUpperCase(), fonte: "BarlowExtraBold", max: 64, min: 40, larguraMax: 0.8 * SEGURA.w, linhasMax: 2, entrelinha: 1.1, espacamento: 0.06 })
    : null;
  if (leg) avisar(avisos, "numero_grande (legenda)", leg, "2 linhas");
  const espaco = leg ? 28 : 0;
  const total = num.altura + espaco + (leg?.altura ?? 0);
  const y0 = (H - total) / 2;
  const caixas = [caixaDeTexto("numero", num, meio(num.largura), y0, "Anton", 1.0, 0, "center", cor)];
  if (leg) caixas.push(caixaDeTexto("legenda", leg, meio(leg.largura), y0 + num.altura + espaco, "BarlowExtraBold", 1.1, 0.06, "center", COR.branco));
  return { caixas, avisos };
}

// ---------- 3. nome gigante ----------
export interface DadosNome { nome: string }
export function linhasDoNome(nome: string): string[] {
  const p = nome.toUpperCase().split(/\s+/).filter(Boolean);
  return p.length <= 1 ? p : [p[0], p.slice(1).join(" ")];
}
export function layoutNome(d: DadosNome): Layout {
  const avisos: string[] = [];
  const linhas = linhasDoNome(d.nome);
  const entrelinha = 0.95;
  // cada linha no maior tamanho que cabe na largura; depois as duas cabem juntas na altura
  let tamanhos = linhas.map((l) => Math.min(0.46 * H, (SEGURA.w / Math.max(1, medir(l, "Anton", 1))) * 0.98));
  const vao = FOLGA + 4;
  const altura = tamanhos.reduce((s, t) => s + t * entrelinha, 0) + (linhas.length - 1) * vao;
  if (altura > SEGURA.h) tamanhos = tamanhos.map((t) => (t * SEGURA.h) / altura);
  if (Math.min(...tamanhos) < 120) avisos.push(`nome_gigante: nome longo demais, a letra ficou com ${Math.round(Math.min(...tamanhos))} px (pouco "gigante")`);
  const total = tamanhos.reduce((s, t) => s + t * entrelinha, 0) + (linhas.length - 1) * vao;
  let y = (H - total) / 2;
  const caixas = linhas.map((l, i) => {
    const t = Math.floor(tamanhos[i]);
    const w = medir(l, "Anton", t);
    const c: Caixa = { id: `linha${i + 1}`, papel: "texto", x: meio(w), y, w, h: t * entrelinha, texto: { linhas: [l], fonte: "Anton", tamanho: t, entrelinha, espacamento: 0, alinhar: "center", cor: i === 0 ? COR.branco : COR.heroi } };
    y += t * entrelinha + vao;
    return c;
  });
  return { caixas, avisos };
}

// ---------- 4. quadro vermelho ----------
export interface DadosQuadro { legenda?: string }
export function layoutQuadro(d: DadosQuadro): Layout {
  const avisos: string[] = [];
  const leg = d.legenda ? encaixar({ texto: d.legenda.toUpperCase(), fonte: "BarlowBold", max: 56, min: 40, larguraMax: 0.62 * W, linhasMax: 2, entrelinha: 1.1, espacamento: 0.04 }) : null;
  if (leg) avisar(avisos, "quadro_vermelho (legenda)", leg, "2 linhas");
  const espaco = leg ? 32 : 0;
  // o quadro diminui se a legenda precisar de altura
  const qh = Math.min(0.62 * W * (9 / 16), SEGURA.h - espaco - (leg?.altura ?? 0));
  const qw = qh * (16 / 9);
  const total = qh + espaco + (leg?.altura ?? 0);
  const y0 = (H - total) / 2;
  const caixas: Caixa[] = [{ id: "quadro", papel: "quadro", x: meio(qw), y: y0, w: qw, h: qh }];
  if (leg) caixas.push(caixaDeTexto("legenda", leg, meio(leg.largura), y0 + qh + espaco, "BarlowBold", 1.1, 0.04, "center", COR.branco));
  return { caixas, avisos };
}

// ---------- 5. print de matéria ----------
export interface DadosMateria { titulo: string; veiculo?: string; destaque?: string }
export function layoutMateria(d: DadosMateria): Layout {
  const avisos: string[] = [];
  const cw = 1180, pad = 72;
  const dentro = cw - 2 * pad;
  const veic = encaixar({ texto: (d.veiculo ?? "Matéria").toUpperCase(), fonte: "BarlowBold", max: 40, min: 40, larguraMax: dentro, linhasMax: 1, entrelinha: 1.2, espacamento: 0.12 });
  const tit = encaixar({ texto: d.titulo, fonte: "BarlowExtraBold", max: 80, min: 44, larguraMax: dentro, linhasMax: 4, entrelinha: 1.14 });
  avisar(avisos, "print_materia (título)", tit, "4 linhas");
  if (d.destaque && !d.titulo.toLowerCase().includes(d.destaque.toLowerCase())) avisos.push(`print_materia: o destaque "${d.destaque}" não está no título`);
  const barras = 3 * 22 + 2 * 18;
  let ch = pad + veic.altura + 24 + tit.altura + 40 + barras + pad;
  if (ch > SEGURA.h) {
    avisos.push("print_materia: cartão mais alto que a zona segura");
    ch = SEGURA.h;
  }
  const cx = meio(cw), cy = (H - ch) / 2;
  const caixas: Caixa[] = [
    { id: "cartao", papel: "cartao", x: cx, y: cy, w: cw, h: ch },
    { ...caixaDeTexto("veiculo", veic, cx + pad, cy + pad, "BarlowBold", 1.2, 0.12, "left", COR.heroi), dentroDe: "cartao" },
    { ...caixaDeTexto("titulo", tit, cx + pad, cy + pad + veic.altura + 24, "BarlowExtraBold", 1.14, 0, "left", COR.tinta), dentroDe: "cartao" },
    { id: "barras", papel: "barra", x: cx + pad, y: cy + pad + veic.altura + 24 + tit.altura + 40, w: dentro, h: barras, dentroDe: "cartao" },
  ];
  return { caixas, avisos };
}

/** Em que linhas e de que parte da linha está o destaque (para o marca-texto). */
export function trechosDoDestaque(linhas: string[], destaque: string | undefined, fonte: NomeFonte, tamanho: number, espacamento = 0) {
  if (!destaque) return [];
  const alvo = destaque.toLowerCase();
  const juntas = linhas.join(" ");
  const inicio = juntas.toLowerCase().indexOf(alvo);
  if (inicio < 0) return [];
  const fim = inicio + alvo.length;
  const r: { linha: number; x: number; w: number }[] = [];
  let pos = 0;
  linhas.forEach((l, i) => {
    const a = Math.max(inicio, pos), b = Math.min(fim, pos + l.length);
    if (a < b) r.push({ linha: i, x: medir(l.slice(0, a - pos), fonte, tamanho, espacamento), w: medir(l.slice(a - pos, b - pos), fonte, tamanho, espacamento) });
    pos += l.length + 1;
  });
  return r;
}

// ---------- 6. placar ----------
// Duas colunas: nome do time em cima, gols embaixo; o "×" no meio, na altura dos gols. Nome comprido quebra em
// até 2 linhas dentro da coluna, sem empurrar o placar.
export interface DadosPlacar { time_a: string; gols_a: number; time_b: string; gols_b: number; competicao?: string }
export function layoutPlacar(d: DadosPlacar): Layout {
  const avisos: string[] = [];
  const cw = 1400, pad = 56;
  const vs = "X", espaco = 40;
  const ga = String(d.gols_a), gb = String(d.gols_b);
  const comp = d.competicao
    ? encaixar({ texto: d.competicao.toUpperCase(), fonte: "BarlowBold", max: 40, min: 40, larguraMax: cw - 2 * pad, linhasMax: 1, entrelinha: 1.2, espacamento: 0.14 })
    : null;
  if (comp) avisar(avisos, "placar (competição)", comp, "1 linha");
  const tamVs = 96;
  const wvs = medir(vs, "Anton", tamVs);
  const colW = (cw - 2 * pad - wvs - 2 * espaco) / 2;
  const nome = (t: string) => encaixar({ texto: t.toUpperCase(), fonte: "BarlowExtraBold", max: 64, min: 40, larguraMax: colW, linhasMax: 2, entrelinha: 1.05 });
  const na = nome(d.time_a), nb = nome(d.time_b);
  avisar(avisos, "placar (time A)", na, "2 linhas");
  avisar(avisos, "placar (time B)", nb, "2 linhas");
  // gols: o mesmo tamanho nos dois lados, o maior que cabe na coluna (até 200 px)
  const tamGol = Math.min(200, Math.floor((colW / Math.max(medir(ga, "Anton", 1), medir(gb, "Anton", 1))) * 0.9));
  const alturaNomes = Math.max(na.altura, nb.altura);
  const topo = pad + (comp ? comp.altura + 28 : 0);
  const ch = topo + alturaNomes + 20 + tamGol + pad;
  const cx = meio(cw), cy = (H - ch) / 2;
  const centroA = cx + pad + colW / 2, centroB = cx + cw - pad - colW / 2;
  const yNomes = cy + topo, yGols = yNomes + alturaNomes + 20;
  const wga = medir(ga, "Anton", tamGol), wgb = medir(gb, "Anton", tamGol);
  const caixas: Caixa[] = [
    { id: "cartao", papel: "cartao", x: cx, y: cy, w: cw, h: ch },
    { ...caixaDeTexto("time_a", na, centroA - na.largura / 2, yNomes + alturaNomes - na.altura, "BarlowExtraBold", 1.05, 0, "center", COR.branco), dentroDe: "cartao" },
    { ...caixaDeTexto("time_b", nb, centroB - nb.largura / 2, yNomes + alturaNomes - nb.altura, "BarlowExtraBold", 1.05, 0, "center", COR.branco), dentroDe: "cartao" },
    { ...caixaDeTexto("gols_a", { tamanho: tamGol, linhas: [ga], largura: wga, altura: tamGol, coube: true }, centroA - wga / 2, yGols, "Anton", 1.0, 0, "center", COR.branco), dentroDe: "cartao" },
    { ...caixaDeTexto("gols_b", { tamanho: tamGol, linhas: [gb], largura: wgb, altura: tamGol, coube: true }, centroB - wgb / 2, yGols, "Anton", 1.0, 0, "center", COR.branco), dentroDe: "cartao" },
    { ...caixaDeTexto("vs", { tamanho: tamVs, linhas: [vs], largura: wvs, altura: tamVs, coube: true }, W / 2 - wvs / 2, yGols + (tamGol - tamVs) / 2, "Anton", 1.0, 0, "center", COR.cinza), dentroDe: "cartao" },
  ];
  if (comp) caixas.push({ ...caixaDeTexto("competicao", comp, meio(comp.largura), cy + pad, "BarlowBold", 1.2, 0.14, "center", COR.cinza), dentroDe: "cartao" });
  return { caixas, avisos };
}

// ---------- 7. ranking ----------
export interface ItemRanking { nome: string; valor: number; rotulo?: string }
export interface DadosRanking { titulo: string; itens: ItemRanking[]; destaque?: string }
export const RANKING_MAXIMO = 8;
export function layoutRanking(d: DadosRanking): Layout {
  const avisos: string[] = [];
  let itens = d.itens;
  if (itens.length > RANKING_MAXIMO) {
    avisos.push(`ranking: ${itens.length} itens, só cabem ${RANKING_MAXIMO}; os de baixo ficaram de fora`);
    itens = itens.slice(0, RANKING_MAXIMO);
  }
  const tit = encaixar({ texto: d.titulo.toUpperCase(), fonte: "Anton", max: 96, min: 48, larguraMax: SEGURA.w, linhasMax: 1, entrelinha: 1.05 });
  avisar(avisos, "ranking (título)", tit, "1 linha");
  const yLista = SEGURA.y + tit.altura + 40;
  const altura = SEGURA.y + SEGURA.h - yLista;
  const passo = Math.min(112, altura / Math.max(1, itens.length));
  const tamLinha = Math.max(40, Math.min(60, Math.floor(passo * 0.52)));
  const xPos = SEGURA.x, wPos = 110;
  const xNome = xPos + wPos + 16, wNome = 600;
  const maior = Math.max(1, ...itens.map((i) => i.valor));
  const wValor = Math.max(...itens.map((i) => medir(i.rotulo ?? String(i.valor), "Anton", tamLinha)), 1);
  const xBarra = xNome + wNome + 24;
  const wBarraMax = SEGURA.x + SEGURA.w - wValor - 24 - xBarra;
  const caixas: Caixa[] = [caixaDeTexto("titulo", tit, SEGURA.x, SEGURA.y, "Anton", 1.05, 0, "left", COR.branco)];
  itens.forEach((it, i) => {
    const y = yLista + i * passo;
    const meioLinha = y + passo / 2;
    const n = encaixar({ texto: it.nome.toUpperCase(), fonte: "BarlowBold", max: tamLinha, min: 40, larguraMax: wNome, linhasMax: 1, entrelinha: 1.1 });
    avisar(avisos, `ranking (item ${i + 1})`, n, "1 linha");
    const pos = String(i + 1);
    const wb = Math.max(8, (it.valor / maior) * wBarraMax);
    const cor = d.destaque && it.nome.toLowerCase() === d.destaque.toLowerCase() ? COR.heroi : COR.branco;
    caixas.push(
      caixaDeTexto(`pos${i + 1}`, { tamanho: tamLinha, linhas: [pos], largura: medir(pos, "Anton", tamLinha), altura: tamLinha * 1.1, coube: true }, xPos, meioLinha - tamLinha * 0.55, "Anton", 1.1, 0, "left", COR.cinza),
      caixaDeTexto(`nome${i + 1}`, n, xNome, meioLinha - n.altura / 2, "BarlowBold", 1.1, 0, "left", cor),
      { id: `barra${i + 1}`, papel: "barra", x: xBarra, y: meioLinha - passo * 0.18, w: wb, h: passo * 0.36 },
      caixaDeTexto(`valor${i + 1}`, { tamanho: tamLinha, linhas: [it.rotulo ?? String(it.valor)], largura: medir(it.rotulo ?? String(it.valor), "Anton", tamLinha), altura: tamLinha * 1.1, coube: true }, xBarra + wb + 24, meioLinha - tamLinha * 0.55, "Anton", 1.1, 0, "left", cor),
    );
  });
  return { caixas, avisos };
}

// ---------- 8. troféus ----------
/** Taças que aparecem uma a uma (título conquistado, "as três taças"); cada uma com o nome embaixo. */
export interface DadosTrofeus { titulo?: string; itens: string[] }
export const TROFEUS_MAXIMO = 5;
export function layoutTrofeus(d: DadosTrofeus): Layout {
  const avisos: string[] = [];
  const itens = d.itens.slice(0, TROFEUS_MAXIMO);
  if (d.itens.length > TROFEUS_MAXIMO) avisos.push(`trofeus: ${d.itens.length} taças, só cabem ${TROFEUS_MAXIMO}`);
  const tit = d.titulo ? encaixar({ texto: d.titulo.toUpperCase(), fonte: "Anton", max: 96, min: 56, larguraMax: SEGURA.w, linhasMax: 1, entrelinha: 1.05 }) : null;
  if (tit) avisar(avisos, "trofeus (título)", tit, "1 linha");
  const n = Math.max(1, itens.length), gap = 70;
  const tw = Math.min(260, (SEGURA.w - gap * (n - 1)) / n), th = tw * 1.25;
  const rotulos = itens.map((t) => encaixar({ texto: t.toUpperCase(), fonte: "BarlowBold", max: 40, min: 28, larguraMax: tw + gap * 0.8, linhasMax: 2, entrelinha: 1.05, espacamento: 0.03 }));
  rotulos.forEach((r, i) => avisar(avisos, `trofeus (taça ${i + 1})`, r, "2 linhas"));
  const altRot = Math.max(0, ...rotulos.map((r) => r.altura));
  const total = (tit ? tit.altura + 60 : 0) + th + 28 + altRot;
  let y = (H - total) / 2;
  const caixas: Caixa[] = [];
  if (tit) {
    caixas.push(caixaDeTexto("titulo", tit, meio(tit.largura), y, "Anton", 1.05, 0, "center", COR.branco));
    y += tit.altura + 60;
  }
  const x0 = meio(n * tw + (n - 1) * gap);
  itens.forEach((_, i) => {
    const x = x0 + i * (tw + gap);
    caixas.push({ id: `taca${i + 1}`, papel: "quadro", x, y, w: tw, h: th });
    const r = rotulos[i];
    caixas.push(caixaDeTexto(`rotulo${i + 1}`, r, x + (tw - r.largura) / 2, y + th + 28, "BarlowBold", 1.05, 0.03, "center", COR.marcaTexto));
  });
  return { caixas, avisos };
}

// ---------- 9. foto ----------
/** Um quadro do clipe congelado como foto num cartão branco inclinado, com o mesmo quadro desfocado atrás. */
export interface DadosFoto { legenda?: string }
export function layoutFoto(d: DadosFoto): Layout {
  const avisos: string[] = [];
  const leg = d.legenda ? encaixar({ texto: d.legenda.toUpperCase(), fonte: "Anton", max: 72, min: 44, larguraMax: 0.7 * W, linhasMax: 2, entrelinha: 1.05 }) : null;
  if (leg) avisar(avisos, "foto (legenda)", leg, "2 linhas");
  const espaco = leg ? 40 : 0;
  const qh = Math.min(0.56 * W * (9 / 16), SEGURA.h - espaco - (leg?.altura ?? 0) - 40);
  const qw = qh * (16 / 9);
  const y0 = (H - (qh + espaco + (leg?.altura ?? 0))) / 2;
  const caixas: Caixa[] = [{ id: "foto", papel: "quadro", x: meio(qw), y: y0, w: qw, h: qh }];
  if (leg) caixas.push(caixaDeTexto("legenda", leg, meio(leg.largura), y0 + qh + espaco, "Anton", 1.05, 0, "center", COR.branco));
  return { caixas, avisos };
}

// ---------- 10. jogador recortado ----------
/**
 * O jogador sem fundo (recortado de um quadro do clipe) de um lado, com contorno branco, e o texto do outro:
 * título grande e uma linha de apoio. `imagem` é preenchida pela montagem (o PNG recortado).
 */
export interface DadosRecorte { titulo?: string; texto?: string; lado?: "esquerda" | "direita"; imagem?: string; proporcao?: number; estilo?: "poster" | "classico"; clones?: boolean }
export function layoutRecorte(d: DadosRecorte): Layout {
  const avisos: string[] = [];
  const direita = d.lado !== "esquerda"; // o jogador fica à direita por padrão; o texto, à esquerda
  const ph = SEGURA.h + 40, pw = Math.min(0.5 * W, ph * (d.proporcao ?? 0.9));
  const px = direita ? W - SEGURA.x - pw + 20 : SEGURA.x - 20;
  const caixas: Caixa[] = [{ id: "jogador", papel: "fundo", x: px, y: H - ph, w: pw, h: ph }];
  const colW = W - pw - 2 * SEGURA.x - 60;
  const colX = direita ? SEGURA.x : px + pw + 60;
  const tit = d.titulo ? encaixar({ texto: d.titulo.toUpperCase(), fonte: "Anton", max: 150, min: 64, larguraMax: colW, linhasMax: 3, entrelinha: 1.0 }) : null;
  const txt = d.texto ? encaixar({ texto: d.texto, fonte: "BarlowBold", max: 52, min: 36, larguraMax: colW, linhasMax: 3, entrelinha: 1.15, espacamento: 0.01 }) : null;
  if (tit) avisar(avisos, "recorte (título)", tit, "3 linhas");
  if (txt) avisar(avisos, "recorte (texto)", txt, "3 linhas");
  const total = (tit?.altura ?? 0) + (tit && txt ? 30 : 0) + (txt?.altura ?? 0);
  let y = (H - total) / 2;
  if (tit) {
    caixas.push(caixaDeTexto("titulo", tit, colX, y, "Anton", 1.0, 0, "left", COR.branco));
    y += tit.altura + 30;
  }
  if (txt) caixas.push(caixaDeTexto("texto", txt, colX, y, "BarlowBold", 1.15, 0.01, "left", COR.marcaTexto));
  return { caixas, avisos };
}

// ---------- 11. palavra de impacto ----------
/** Uma palavra só, enorme, em tela cheia (passa da borda de propósito), para a frase-chave do bloco. */
export interface DadosImpacto { palavra: string; cor?: "branco" | "vermelho" | "amarelo"; apoio?: string }
export function layoutImpacto(d: DadosImpacto): Layout {
  const avisos: string[] = [];
  const p = d.palavra.toUpperCase();
  // tamanho para a palavra ocupar quase toda a zona segura (legível inteira); o zoom da peça leva ela até a borda
  const largura1 = medir(p, "Anton", 100);
  const tam = Math.max(120, Math.min(520, (0.95 * SEGURA.w * 100) / Math.max(1, largura1)));
  const w = medir(p, "Anton", tam);
  const caixas: Caixa[] = [{ id: "palavra", papel: "texto", x: meio(w), y: (H - tam * 1.0) / 2 - (d.apoio ? 40 : 0), w, h: tam, texto: { linhas: [p], fonte: "Anton", tamanho: tam, entrelinha: 1.0, espacamento: 0, alinhar: "center", cor: d.cor === "vermelho" ? COR.heroi : d.cor === "amarelo" ? COR.marcaTexto : COR.branco } }];
  if (d.apoio) {
    const a = encaixar({ texto: d.apoio.toUpperCase(), fonte: "BarlowBold", max: 48, min: 36, larguraMax: SEGURA.w, linhasMax: 1, entrelinha: 1.1, espacamento: 0.08 });
    avisar(avisos, "palavra_impacto (apoio)", a, "1 linha");
    caixas.push(caixaDeTexto("apoio", a, meio(a.largura), (H + tam) / 2 + 10, "BarlowBold", 1.1, 0.08, "center", COR.branco));
  }
  return { caixas, avisos };
}

// ---------- 12. mapa ----------
/** Mapa (contornos de domínio público, Natural Earth) que aproxima até o lugar, com pino e nome. */
export interface DadosMapa { lugar: string; lat: number; lon: number; legenda?: string; pais?: string }
export function layoutMapa(d: DadosMapa): Layout {
  const avisos: string[] = [];
  const nome = encaixar({ texto: d.lugar.toUpperCase(), fonte: "Anton", max: 110, min: 60, larguraMax: 0.5 * W, linhasMax: 1, entrelinha: 1.0 });
  avisar(avisos, "mapa (lugar)", nome, "1 linha");
  const caixas: Caixa[] = [
    { id: "mapa", papel: "fundo", x: 0, y: 0, w: W, h: H },
    caixaDeTexto("lugar", nome, SEGURA.x, H - SEGURA.y - nome.altura - (d.legenda ? 70 : 0), "Anton", 1.0, 0, "left", COR.branco),
  ];
  if (d.legenda) {
    const l = encaixar({ texto: d.legenda.toUpperCase(), fonte: "BarlowBold", max: 44, min: 32, larguraMax: 0.6 * W, linhasMax: 1, entrelinha: 1.1, espacamento: 0.05 });
    avisar(avisos, "mapa (legenda)", l, "1 linha");
    caixas.push(caixaDeTexto("legenda", l, SEGURA.x, H - SEGURA.y - l.altura, "BarlowBold", 1.1, 0.05, "left", COR.marcaTexto));
  }
  return { caixas, avisos };
}

// ---------- 13. lado a lado ----------
/** Tela dividida na diagonal: o clipe (fundo) à esquerda, a silhueta com X à direita (bom × ruim). */
export interface DadosLado { esquerda: string; direita: string; nome_esquerda?: string; nome_direita?: string; foco_x?: number; imagem?: string; proporcao?: number; recortar?: boolean }
export function layoutLado(d: DadosLado): Layout {
  const avisos: string[] = [];
  const caixas: Caixa[] = [{ id: "paineis", papel: "fundo", x: 0, y: 0, w: W, h: H }];
  const lados: [string, string, string | undefined, number, string][] = [["esq", d.esquerda, d.nome_esquerda, W * 0.25, COR.marcaTexto], ["dir", d.direita, d.nome_direita, W * 0.75, COR.heroi]];
  for (const [id, titulo, nome, cx, cor] of lados) {
    const t = encaixar({ texto: titulo.toUpperCase(), fonte: "Anton", max: 120, min: 70, larguraMax: 0.4 * W, linhasMax: 1, entrelinha: 1.0 });
    avisar(avisos, `lado_a_lado (${id})`, t, "1 linha");
    const yT = H - SEGURA.y - t.altura;
    caixas.push(caixaDeTexto(id, t, cx - t.largura / 2, yT, "Anton", 1.0, 0, "center", cor));
    if (nome) {
      const n = encaixar({ texto: nome.toUpperCase(), fonte: "BarlowExtraBold", max: 56, min: 36, larguraMax: 0.4 * W, linhasMax: 1, entrelinha: 1.1, espacamento: 0.08 });
      caixas.push(caixaDeTexto(id + "_nome", n, cx - n.largura / 2, yT - n.altura - 24, "BarlowExtraBold", 1.1, 0.08, "center", COR.branco));
    }
  }
  return { caixas, avisos };
}

// ---------- 14. ilustração ----------
/** Desenho animado em pictograma (estilo olímpico): chute de joelho, 1 em N jogadores, bola do esporte. */
export interface DadosIlustracao { cena: "joelho" | "proporcao" | "esporte" | "esportes"; esporte?: string; itens?: string[]; total?: number; destaque?: number; titulo?: string }
export function layoutIlustracao(d: DadosIlustracao): Layout {
  const avisos: string[] = [];
  const caixas: Caixa[] = [{ id: "desenho", papel: "fundo", x: 0, y: 0, w: W, h: H }];
  if (d.titulo) {
    const t = encaixar({ texto: d.titulo.toUpperCase(), fonte: "Anton", max: 150, min: 70, larguraMax: SEGURA.w, linhasMax: 1, entrelinha: 1.0 });
    avisar(avisos, "ilustracao (titulo)", t, "1 linha");
    caixas.push(caixaDeTexto("titulo", t, meio(t.largura), H - SEGURA.y - t.altura, "Anton", 1.0, 0, "center", COR.branco));
  }
  return { caixas, avisos };
}

// ---------- tabela de peças ----------
/** Campos obrigatórios de cada peça (o validador do plano avisa o que falta antes do render). */
export const CAMPOS_OBRIGATORIOS: Record<string, string[]> = {
  maquina_de_escrever: ["texto"],
  numero_grande: ["numero"],
  nome_gigante: ["nome"],
  quadro_vermelho: [],
  print_materia: ["titulo"],
  placar: ["time_a", "gols_a", "time_b", "gols_b"],
  ranking: ["titulo", "itens"],
  trofeus: ["itens"],
  foto: [],
  recorte: [],
  palavra_impacto: ["palavra"],
  mapa: ["lugar", "lat", "lon"],
  lado_a_lado: ["esquerda", "direita"],
  ilustracao: ["cena"],
};

export const LAYOUTS = {
  maquina_de_escrever: (d: Record<string, unknown>) => layoutMaquina(d as unknown as DadosMaquina),
  numero_grande: (d: Record<string, unknown>) => layoutNumero(d as unknown as DadosNumero),
  nome_gigante: (d: Record<string, unknown>) => layoutNome(d as unknown as DadosNome),
  quadro_vermelho: (d: Record<string, unknown>) => layoutQuadro(d as unknown as DadosQuadro),
  print_materia: (d: Record<string, unknown>) => layoutMateria(d as unknown as DadosMateria),
  placar: (d: Record<string, unknown>) => layoutPlacar(d as unknown as DadosPlacar),
  ranking: (d: Record<string, unknown>) => layoutRanking(d as unknown as DadosRanking),
  trofeus: (d: Record<string, unknown>) => layoutTrofeus(d as unknown as DadosTrofeus),
  foto: (d: Record<string, unknown>) => layoutFoto(d as unknown as DadosFoto),
  recorte: (d: Record<string, unknown>) => layoutRecorte(d as unknown as DadosRecorte),
  palavra_impacto: (d: Record<string, unknown>) => layoutImpacto(d as unknown as DadosImpacto),
  mapa: (d: Record<string, unknown>) => layoutMapa(d as unknown as DadosMapa),
  lado_a_lado: (d: Record<string, unknown>) => layoutLado(d as unknown as DadosLado),
  ilustracao: (d: Record<string, unknown>) => layoutIlustracao(d as unknown as DadosIlustracao),
} as const;
export type ModeloGrafico = keyof typeof LAYOUTS;
