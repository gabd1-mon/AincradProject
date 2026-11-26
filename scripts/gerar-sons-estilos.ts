// Kit de efeitos sonoros de cada molde, sintetizado por nós (sem amostra de ninguém). Pixel art e Reels já têm
// os seus (graficos/public/pixel/sons e reels/); o 3D está em gerar-sons-3d.ts. Grava em
// graficos/public/sons/<molde>/ com a lista em sons.json.
//
// uso: node scripts/gerar-sons-estilos.ts [molde]
import { join } from "node:path";
import { TAXA, curva, env, gravar, mixar, passaBaixa, passaFaixa, rnd, ruido, voz, type Kit } from "./gerar-sons-3d.ts";

const PASTA = join(import.meta.dirname, "..", "graficos", "public", "sons");
const amostras = (dur: number) => new Float32Array(Math.round(dur * TAXA));
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Corpo que vibra (sino, vidro, madeira, tambor): parciais [razão, ganho, queda/s]. */
function modal(f: number, parciais: number[][], dur: number, ataque = 0.002): Float32Array {
  const out = amostras(dur);
  for (let i = 0; i < out.length; i++) {
    const t = i / TAXA;
    let s = 0;
    for (const [r, g, q] of parciais) s += g * Math.sin(2 * Math.PI * f * r * t) * Math.exp(-q * t);
    out[i] = s * Math.min(1, t / ataque);
  }
  return out;
}
const SINO = [[1, 1, 3], [2.76, 0.5, 5], [5.4, 0.3, 8], [8.93, 0.15, 12]];
const VIDRO = [[1, 1, 6], [2.32, 0.6, 9], [4.25, 0.4, 14], [6.63, 0.2, 20]];
const MADEIRA = [[1, 1, 25], [3.93, 0.4, 45], [9.5, 0.15, 80]];
const MARIMBA = [[1, 1, 9], [4, 0.35, 30], [10, 0.08, 60]];
const PELE = [[1, 1, 9], [1.59, 0.5, 14], [2.14, 0.3, 20], [2.65, 0.2, 28]];

/** Ruído com filtro que anda de f0 a f1 e envelope dado. */
function sopro(dur: number, f0: number, f1: number, q: number, e: (t: number) => number): Float32Array {
  const out = amostras(dur), bp = passaFaixa();
  for (let i = 0; i < out.length; i++) { const t = i / TAXA; out[i] = bp(ruido(), f0 + (f1 - f0) * (t / dur), q) * e(t) * 3; }
  return out;
}
/** Onda simples com altura variando: sen, quadrada ou serra. */
function onda(dur: number, f: (t: number) => number, e: (t: number) => number, tipo: "sen" | "quad" | "serra" = "sen"): Float32Array {
  const out = amostras(dur);
  let fase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / TAXA;
    fase += f(t) / TAXA;
    const p = fase % 1;
    out[i] = (tipo === "sen" ? Math.sin(2 * Math.PI * p) : tipo === "quad" ? (p < 0.5 ? 0.6 : -0.6) : (2 * p - 1) * 0.6) * e(t);
  }
  return out;
}
/** Estalo curto (clique de tecla, mouse, trava). */
const estalo = (f: number, dur = 0.03, g = 1) => sopro(dur, f, f, 3, (t) => Math.exp(-t * 180) * g);
/** Notas em sequência: [início, nota MIDI]. */
const melodia = (dur: number, notas: number[][], corpo = MARIMBA) => mixar(dur, notas.map(([t, n]) => [t, modal(hz(n), corpo, Math.max(0.05, dur - t)), 0.8]));
const decai = (q: number) => (t: number) => Math.exp(-q * t);
/** Batidas espalhadas com jeito humano (teclado, carimbos). */
const rajada = (dur: number, n: number, som: () => Float32Array) => mixar(dur, Array.from({ length: n }, (_, k) => [k * (dur / n) + (rnd() - 0.5) * 0.04, som(), 0.6 + rnd() * 0.4] as [number, Float32Array, number]));

const KITS: Record<string, { filtro: string; kit: Kit }> = {
  "cartoon-anos-30": {
    // rádio velho: banda estreita e um pouco de saturação
    filtro: "highpass=f=180,lowpass=f=5500,acompressor=threshold=-18dB:ratio=3,volume=2",
    kit: {
      boing: { descricao: "mola: boing", gerar: () => onda(0.7, (t) => 220 * (1 + 0.5 * Math.sin(2 * Math.PI * 14 * t) * Math.exp(-4 * t)) * (1 + t * 0.4), decai(4)) },
      buzina: { descricao: "buzina de pera (fonfon)", gerar: () => mixar(0.65, [[0, voz({ dur: 0.25, f0: () => 330, boca: () => [[700, 120, 1], [1500, 200, 0.5], [2600, 300, 0.2]], amp: env(0.01, 0.25, 0.05), sopro: 0.15, queda: 0.6 })], [0.32, voz({ dur: 0.28, f0: () => 262, boca: () => [[700, 120, 1], [1500, 200, 0.5], [2600, 300, 0.2]], amp: env(0.01, 0.28, 0.08), sopro: 0.15, queda: 0.6 })]]) },
      apito: { descricao: "apito que sobe e desce (queda de desenho)", gerar: () => onda(1.1, curva([[0, 1800], [1.1, 300]]), (t) => Math.min(1, t / 0.02) * Math.min(1, (1.1 - t) / 0.1) * (1 + 0.1 * Math.sin(2 * Math.PI * 6 * t))) },
      xilofone: { descricao: "xilofone subindo (entrada de cena)", gerar: () => melodia(1.1, [[0, 72], [0.08, 76], [0.16, 79], [0.24, 84]], MADEIRA) },
      chiado_filme: { descricao: "chiado e estalos de filme antigo, laço de 4 s", gerar: () => { const out = amostras(4), lp = passaBaixa(3000); for (let i = 0; i < out.length; i++) out[i] = lp(ruido()) * 0.08 + (rnd() < 0.0006 ? ruido() * 1.2 : 0); return out; } },
      pancada: { descricao: "pancada de desenho (bonk)", gerar: () => mixar(0.5, [[0, modal(180, MADEIRA, 0.4)], [0, onda(0.3, curva([[0, 500], [0.3, 120]]), decai(10)), 0.6]]) },
    },
  },
  "backroom-3d": {
    // sala grande e vazia
    filtro: "highpass=f=30,aecho=0.8:0.6:120|260|430:0.35|0.25|0.15,lowpass=f=8000,volume=1.8",
    kit: {
      lampada: { descricao: "zumbido de lâmpada fluorescente, laço de 4 s", gerar: () => { const out = amostras(4); for (let i = 0; i < out.length; i++) { const t = i / TAXA; out[i] = (Math.sin(2 * Math.PI * 120 * t) * 0.5 + Math.sin(2 * Math.PI * 240 * t) * 0.25 + Math.sin(2 * Math.PI * 360 * t) * 0.15 + ruido() * 0.03) * (rnd() < 0.00002 ? 0 : 1) * (0.9 + 0.1 * Math.sin(2 * Math.PI * 0.7 * t)); } return out; } },
      passos_carpete: { descricao: "passos abafados no carpete", gerar: () => mixar(3.2, Array.from({ length: 6 }, (_, k) => [k * 0.52, onda(0.15, () => 70, decai(30)), 0.8] as [number, Float32Array, number]).concat(Array.from({ length: 6 }, (_, k) => [k * 0.52, sopro(0.12, 500, 400, 1, decai(30)), 0.3] as [number, Float32Array, number]))) },
      drone: { descricao: "drone grave de tensão, laço de 5 s", gerar: () => mixar(5, [[0, onda(5, () => 55, (t) => Math.min(1, t / 1) * Math.min(1, (5 - t) / 1), "serra"), 0.5], [0, onda(5, () => 55.6, (t) => Math.min(1, t / 1) * Math.min(1, (5 - t) / 1), "serra"), 0.5], [0, onda(5, () => 82.4, (t) => Math.min(1, t / 1.5) * Math.min(1, (5 - t) / 1) * 0.5), 0.4]]) },
      rangido: { descricao: "porta rangendo devagar", gerar: () => { const out = amostras(1.6), bp = passaFaixa(); let fase = 0; for (let i = 0; i < out.length; i++) { const t = i / TAXA, f = 30 + 25 * Math.sin(t * 3) + t * 15; fase += f / TAXA; out[i] = bp(Math.exp(-(fase % 1) * 30) * (1 + ruido() * 0.3), 900 + 300 * Math.sin(t * 2), 4) * env(0.1, 1.6, 0.3)(t) * 4; } return out; } },
      batida_longe: { descricao: "pancada distante no corredor", gerar: () => modal(60, PELE, 1.2) },
    },
  },
  "terminal-ascii": {
    filtro: "highpass=f=60,lowpass=f=10000,volume=0.6",
    kit: {
      teclado: { descricao: "teclado mecânico digitando, 2 s", gerar: () => rajada(2, 16, () => mixar(0.06, [[0, estalo(3500, 0.025)], [0.012, estalo(1800, 0.03, 0.6)]])) },
      bip: { descricao: "bip de terminal", gerar: () => onda(0.12, () => 880, env(0.002, 0.12, 0.02), "quad") },
      erro: { descricao: "erro de acesso (bip grave duplo)", gerar: () => mixar(0.5, [[0, onda(0.16, () => 150, env(0.002, 0.16, 0.02), "quad")], [0.22, onda(0.2, () => 110, env(0.002, 0.2, 0.03), "quad")]]) },
      glitch: { descricao: "glitch digital picotado", gerar: () => { const out = amostras(0.6); let v = 0; for (let i = 0; i < out.length; i++) { if (i % Math.floor(200 + rnd() * 900) === 0) v = ruido(); out[i] = (rnd() < 0.3 ? v : Math.sign(Math.sin(i * 0.05 * (1 + v)))) * 0.5 * (rnd() < 0.85 ? 1 : 0); } return out; } },
      dados: { descricao: "dados chegando (modem rápido), 1,5 s", gerar: () => { const out = amostras(1.5); let fase = 0, f = 1200; for (let i = 0; i < out.length; i++) { if (i % 900 === 0) f = 600 + rnd() * 2200; fase += f / TAXA; out[i] = (fase % 1 < 0.5 ? 0.4 : -0.4) * env(0.01, 1.5, 0.1)(i / TAXA); } return out; } },
      acesso: { descricao: "acesso liberado (subida digital)", gerar: () => mixar(0.5, [[0, onda(0.09, () => 660, env(0.002, 0.09, 0.01), "quad")], [0.1, onda(0.09, () => 880, env(0.002, 0.09, 0.01), "quad")], [0.2, onda(0.2, () => 1320, env(0.002, 0.2, 0.05), "quad")]]) },
    },
  },
  "documentario-dossie": {
    filtro: "highpass=f=50,aecho=0.85:0.3:25|60:0.15|0.08,volume=2",
    kit: {
      maquina_escrever: { descricao: "máquina de escrever + sininho + volta do carro", gerar: () => mixar(2.4, [[0, rajada(1.4, 9, () => mixar(0.1, [[0, modal(900, MADEIRA, 0.08)], [0, estalo(2500, 0.04, 0.8)]]))], [1.5, modal(2600, SINO, 0.6), 0.5], [1.75, sopro(0.5, 800, 2500, 2, env(0.02, 0.5, 0.15)), 0.7]]) },
      flash: { descricao: "flash de câmera antiga (carrega e dispara)", gerar: () => mixar(1.1, [[0, onda(0.7, curva([[0, 2000], [0.7, 7000]]), (t) => (t / 0.7) * 0.15)], [0.72, estalo(1500, 0.05, 1.5)], [0.74, sopro(0.3, 3000, 1500, 0.8, decai(12)), 0.6]]) },
      papel: { descricao: "folha de papel arrastando", gerar: () => sopro(0.6, 2500, 4500, 0.9, (t) => env(0.05, 0.6, 0.2)(t) * (0.7 + 0.3 * ruido())) },
      carimbo: { descricao: "carimbo na mesa (CONFIDENCIAL)", gerar: () => mixar(0.5, [[0, modal(95, PELE, 0.4)], [0, estalo(1200, 0.05, 1)]]) },
      foto_mesa: { descricao: "foto jogada na mesa", gerar: () => mixar(0.4, [[0, sopro(0.15, 3000, 2000, 1, decai(25))], [0.06, estalo(900, 0.04, 0.8)]]) },
    },
  },
  "documentario-mapa-antigo": {
    filtro: "highpass=f=40,aecho=0.8:0.4:60|140:0.2|0.1,volume=2",
    kit: {
      pena: { descricao: "pena riscando o papel, 1,5 s", gerar: () => mixar(1.5, Array.from({ length: 5 }, (_, k) => [k * 0.28, sopro(0.22, 4000, 6000, 3, (t) => Math.sin((Math.PI * t) / 0.22)), 0.7] as [number, Float32Array, number])) },
      vento: { descricao: "vento de mar aberto, laço de 4 s", gerar: () => { const out = amostras(4), bp = passaFaixa(); for (let i = 0; i < out.length; i++) { const t = i / TAXA; out[i] = bp(ruido(), 500 + 300 * Math.sin(t * 1.3) + 150 * Math.sin(t * 3.1), 1.5) * (0.6 + 0.4 * Math.sin(t * 0.9)) * Math.min(1, t, 4 - t) * 3; } return out; } },
      tambor_guerra: { descricao: "tambor de guerra (três batidas)", gerar: () => mixar(2.4, [[0, modal(70, PELE, 1.4)], [0.55, modal(70, PELE, 1.4), 0.8], [1.1, modal(62, PELE, 1.3)]]) },
      pagina: { descricao: "página virando", gerar: () => sopro(0.45, 1500, 5000, 0.8, (t) => env(0.03, 0.45, 0.25)(t)) },
      sino_navio: { descricao: "sino de navio", gerar: () => mixar(2, [[0, modal(520, SINO, 2)], [0.45, modal(520, SINO, 1.55), 0.7]]) },
    },
  },
  "intro-animada": {
    filtro: "highpass=f=25,aecho=0.8:0.5:70|180:0.3|0.15,volume=2",
    kit: {
      riser: { descricao: "subida de tensão (riser) de 2 s", gerar: () => mixar(2, [[0, sopro(2, 300, 7000, 1.5, (t) => (t / 2) ** 2)], [0, onda(2, curva([[0, 110], [2, 880]]), (t) => (t / 2) ** 2 * 0.4, "serra"), 0.5]]) },
      impacto: { descricao: "impacto de cinema", gerar: () => mixar(2, [[0, onda(1.5, curva([[0, 70], [1.5, 35]]), decai(2.5))], [0, sopro(0.8, 2000, 400, 0.5, decai(5)), 0.8], [0, modal(55, PELE, 2), 0.6]]) },
      succao: { descricao: "sucção invertida antes do corte", gerar: () => sopro(1.2, 6000, 800, 0.7, (t) => (t / 1.2) ** 3) },
      drop: { descricao: "queda grave (sub drop)", gerar: () => onda(1.5, curva([[0, 120], [1.5, 30]]), decai(2)) },
      brilho: { descricao: "brilho de logo aparecendo", gerar: () => mixar(1.6, Array.from({ length: 10 }, (_, k) => [k * 0.05, modal(hz(84 + [0, 4, 7, 11, 12, 16, 19, 23, 24, 28][k]), VIDRO, 1.1), 0.25] as [number, Float32Array, number])) },
    },
  },
  "apple-glass": {
    filtro: "highpass=f=80,aecho=0.85:0.25:30|70:0.1|0.05,volume=2",
    kit: {
      clique: { descricao: "clique macio de interface", gerar: () => onda(0.04, () => 2200, decai(150)) },
      toggle: { descricao: "botão ligando (dois toques)", gerar: () => mixar(0.15, [[0, onda(0.04, () => 1600, decai(150))], [0.06, onda(0.05, () => 2400, decai(120))]]) },
      swish: { descricao: "deslizar suave de tela", gerar: () => sopro(0.4, 800, 3000, 1.2, (t) => Math.sin((Math.PI * t) / 0.4) * 0.6) },
      ding: { descricao: "ding de vidro (notificação)", gerar: () => melodia(1.2, [[0, 88], [0.09, 95]], VIDRO) },
      aparece: { descricao: "janela surgindo (bolha suave)", gerar: () => onda(0.18, curva([[0, 400], [0.18, 1200]]), env(0.01, 0.18, 0.08)) },
    },
  },
  "saas-motion": {
    filtro: "highpass=f=70,aecho=0.85:0.2:25|60:0.1|0.05,volume=2",
    kit: {
      clique: { descricao: "clique de mouse", gerar: () => mixar(0.08, [[0, estalo(4000, 0.015)], [0.03, estalo(2500, 0.015, 0.5)]]) },
      pop: { descricao: "pop de card aparecendo", gerar: () => onda(0.1, curva([[0, 300], [0.1, 900]]), decai(30)) },
      sucesso: { descricao: "sucesso (arpejo alegre)", gerar: () => melodia(1.2, [[0, 72], [0.08, 76], [0.16, 79], [0.24, 84]]) },
      digitar: { descricao: "digitação leve em notebook, 1,5 s", gerar: () => rajada(1.5, 12, () => estalo(2800, 0.02, 0.6)) },
      notificacao: { descricao: "notificação de venda", gerar: () => melodia(1, [[0, 84], [0.12, 91]], SINO) },
      whoosh: { descricao: "troca de tela", gerar: () => sopro(0.35, 600, 4000, 1, (t) => Math.sin((Math.PI * t) / 0.35)) },
    },
  },
};

if (import.meta.main) {
  const so = process.argv[2];
  for (const [molde, { filtro, kit }] of Object.entries(KITS)) if (!so || so === molde) await gravar(join(PASTA, molde), kit, filtro);
}
