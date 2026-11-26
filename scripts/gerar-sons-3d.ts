// Sons do molde 3D, sintetizados por nós (sem amostra de ninguém): patas por chão e passo, e a voz de cada bicho
// do catálogo 3D. Vozes por síntese de formantes (fonte de pulsos + filtros da boca), patas por pancada grave +
// estalo + grãos do chão. Grava em graficos/public/sons/3d/.
//
// uso: node scripts/gerar-sons-3d.ts
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rodar } from "../src/ferramentas.ts";

const PASTA = join(import.meta.dirname, "..", "graficos", "public", "sons", "3d");
export const TAXA = 48000;

// Sorteio com semente, para o som sair igual toda vez.
let semente = 7;
export const semear = (s: number) => (semente = s);
export const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
export const ruido = () => rnd() * 2 - 1;

/** Curva por pontos [t, valor], linear entre eles. */
export const curva = (p: number[][]) => (t: number) => {
  if (t <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (t <= p[i][0]) return p[i - 1][1] + ((t - p[i - 1][0]) / (p[i][0] - p[i - 1][0])) * (p[i][1] - p[i - 1][1]);
  return p[p.length - 1][1];
};

/** Filtro passa-faixa (biquad) que aceita frequência mudando a cada amostra. */
export function passaFaixa() {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x: number, f: number, q: number) => {
    const w = (2 * Math.PI * Math.min(f, TAXA * 0.45)) / TAXA, al = Math.sin(w) / (2 * q), a0 = 1 + al;
    const y = (al * x - al * x2 + 2 * Math.cos(w) * y1 - (1 - al) * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}
export const passaBaixa = (corte: number) => { let y = 0; const k = 1 - Math.exp((-2 * Math.PI * corte) / TAXA); return (x: number) => (y += k * (x - y)); };

export interface Voz {
  dur: number;
  f0: (t: number) => number;
  /** formantes [frequência, largura, ganho] no tempo t */
  boca: (t: number) => number[][];
  amp: (t: number) => number;
  /** fração de sopro (ruído) na fonte */
  sopro?: number;
  /** quanto os harmônicos caem (maior = som mais puro) */
  queda?: number;
  vib?: { taxa: number; fundo: number };
  aspereza?: number;
}

/** Voz por formantes: soma de harmônicos (com tremor natural) passando pelos filtros da boca. */
export function voz(v: Voz): Float32Array {
  const n = Math.round(v.dur * TAXA), out = new Float32Array(n);
  const filtros = [passaFaixa(), passaFaixa(), passaFaixa(), passaFaixa()];
  let fase = 0, jit = 0;
  const sopro = passaBaixa(2500);
  const queda = v.queda ?? 1.1;
  for (let i = 0; i < n; i++) {
    const t = i / TAXA;
    jit += (ruido() * 0.002 - jit * 0.01);
    const vib = v.vib ? 1 + v.vib.fundo * Math.sin(2 * Math.PI * v.vib.taxa * t) : 1;
    const f = v.f0(t) * vib * (1 + jit);
    fase += f / TAXA;
    let s = 0;
    const harm = Math.min(40, Math.floor((TAXA * 0.45) / f));
    for (let h = 1; h <= harm; h++) s += Math.sin(2 * Math.PI * h * fase) / h ** queda;
    if (v.aspereza) s *= 1 + v.aspereza * Math.sin(2 * Math.PI * f * 0.5 * t); // sub-harmônico: rouco
    s = s * (1 - (v.sopro ?? 0.1)) + sopro(ruido()) * (v.sopro ?? 0.1) * 4;
    let y = 0;
    v.boca(t).forEach(([ff, bw, g], k) => (y += filtros[k](s, ff, ff / bw) * g));
    out[i] = y * v.amp(t);
  }
  return out;
}

/** Junta pedaços com início em segundos. */
export function mixar(dur: number, partes: [number, Float32Array, number?][]): Float32Array {
  const out = new Float32Array(Math.round(dur * TAXA));
  for (const [t0, p, g = 1] of partes) {
    const o = Math.round(t0 * TAXA);
    for (let i = 0; i < p.length && o + i < out.length; i++) out[o + i] += p[i] * g;
  }
  return out;
}

/** Bufada / ronco do nariz: ruído grave tremendo. */
export function bufada(dur: number, tremor = 28, corte = 900): Float32Array {
  const n = Math.round(dur * TAXA), out = new Float32Array(n), lp = passaBaixa(corte);
  for (let i = 0; i < n; i++) {
    const t = i / TAXA, env = Math.min(1, t / 0.03) * Math.exp(-3 * t / dur);
    out[i] = lp(ruido()) * env * (0.6 + 0.4 * Math.sin(2 * Math.PI * tremor * t));
  }
  return out;
}

type Chao = "terra" | "areia" | "grama" | "neve";
const CHAO: Record<Chao, { corte: number; graos: number; brilho: number; corpo: number }> = {
  terra: { corte: 2200, graos: 30, brilho: 0.5, corpo: 1 },
  areia: { corte: 1200, graos: 90, brilho: 0.15, corpo: 0.7 },
  grama: { corte: 3500, graos: 60, brilho: 0.1, corpo: 0.6 },
  neve: { corte: 5000, graos: 160, brilho: 0.25, corpo: 0.5 },
};

/** Um passo: casco (duro) ou pata macia, no chão dado. */
function passo(chao: Chao, casco: boolean, forca = 1): Float32Array {
  const c = CHAO[chao], dur = 0.22, n = Math.round(dur * TAXA), out = new Float32Array(n);
  const lp = passaBaixa(c.corte), bp = passaFaixa();
  const fc = (casco ? 120 : 80) * (0.9 + rnd() * 0.2);
  for (let i = 0; i < n; i++) {
    const t = i / TAXA;
    const corpo = Math.sin(2 * Math.PI * fc * t * (1 - 2 * t)) * Math.exp(-(casco ? 38 : 25) * t) * c.corpo;
    const estalo = casco ? bp(ruido(), 2800, 2) * Math.exp(-400 * t) * c.brilho * 3 : 0;
    const grao = rnd() < c.graos / 1000 ? ruido() * 2 : 0;
    const chao = lp(ruido() * 0.5 + grao) * Math.exp(-(casco ? 22 : 30) * t);
    out[i] = (corpo * 0.9 + estalo + chao * (casco ? 0.7 : 0.4)) * forca * (casco ? 1 : 0.5);
  }
  return out;
}

/** Laço de passos: batidas dentro de um ciclo (frações), repetido até `dur`. */
function passos(chao: Chao, casco: boolean, ciclo: number, batidas: number[], dur: number): Float32Array {
  const partes: [number, Float32Array, number][] = [];
  for (let t = 0; t < dur - 0.25; t += ciclo)
    for (const b of batidas) partes.push([t + b * ciclo + (rnd() - 0.5) * 0.012, passo(chao, casco), 0.75 + rnd() * 0.35]);
  return mixar(dur, partes);
}

const ANDAR = [0, 0.25, 0.5, 0.75];
const TROTE = [0, 0.5];
const GALOPE = [0, 0.13, 0.27]; // três batidas e o voo
export const vogal = { i: [[300, 60, 1], [2300, 150, 0.5], [3000, 250, 0.3]], a: [[800, 90, 1], [1250, 120, 0.7], [2600, 200, 0.3]], u: [[350, 60, 1], [800, 100, 0.4], [2500, 250, 0.1]], m: [[260, 50, 1], [1000, 200, 0.08], [2500, 300, 0.05]] };
export const misturaBoca = (de: number[][], para: number[][], k: number) => de.map((f, i) => f.map((x, j) => x + (para[i][j] - x) * k));
export const env = (ataque: number, dur: number, saida = 0.25) => (t: number) => Math.min(1, t / ataque) * Math.min(1, Math.max(0, (dur - t) / saida));

const SONS: Record<string, { descricao: string; gerar: () => Float32Array }> = {};
for (const chao of Object.keys(CHAO) as Chao[]) {
  SONS[`casco_andar_${chao}`] = { descricao: `casco andando (${chao}), laço de 4 s`, gerar: () => passos(chao, true, 1.1, ANDAR, 4.4) };
  SONS[`casco_trote_${chao}`] = { descricao: `casco trotando (${chao}), laço de 4 s`, gerar: () => passos(chao, true, 0.55, TROTE, 4.4) };
  SONS[`casco_galope_${chao}`] = { descricao: `casco galopando (${chao}), laço de 4 s`, gerar: () => passos(chao, true, 0.42, GALOPE, 4.2) };
  SONS[`pata_andar_${chao}`] = { descricao: `pata macia andando (${chao}), cão, gato, raposa`, gerar: () => passos(chao, false, 0.9, ANDAR, 3.6) };
  SONS[`pata_correr_${chao}`] = { descricao: `pata macia correndo (${chao})`, gerar: () => passos(chao, false, 0.36, GALOPE, 3.6) };
}

Object.assign(SONS, {
  relincho: {
    descricao: "cavalo relinchando + bufada",
    gerar: () => mixar(2.1, [[0, voz({ dur: 1.5, f0: curva([[0, 480], [0.15, 950], [0.5, 1050], [1.1, 780], [1.5, 420]]), boca: (t) => misturaBoca(vogal.i, vogal.a, Math.min(1, t / 1.2)), amp: env(0.04, 1.5, 0.4), sopro: 0.25, vib: { taxa: 15, fundo: 0.09 }, aspereza: 0.3 })], [1.45, bufada(0.55), 0.9]]),
  },
  zurro: {
    descricao: "burro zurrando (i-ó i-ó)",
    gerar: () => {
      const partes: [number, Float32Array, number][] = [];
      for (let k = 0; k < 4; k++) {
        const t0 = k * 0.78, g = 1 - k * 0.15;
        partes.push([t0, voz({ dur: 0.34, f0: curva([[0, 850], [0.34, 1000]]), boca: () => vogal.i, amp: env(0.04, 0.34, 0.08), sopro: 0.55, aspereza: 0.5 }), g * 0.7]);
        partes.push([t0 + 0.34, voz({ dur: 0.42, f0: curva([[0, 210], [0.42, 160]]), boca: () => vogal.a, amp: env(0.02, 0.42, 0.1), sopro: 0.2, queda: 0.7, aspereza: 0.8 }), g]);
      }
      return mixar(3.3, partes);
    },
  },
  mugido: {
    descricao: "vaca mugindo (mmmuuu)",
    gerar: () => voz({ dur: 2.0, f0: curva([[0, 105], [0.3, 140], [1.3, 150], [2, 110]]), boca: (t) => (t < 0.35 ? misturaBoca(vogal.m, vogal.u, t / 0.35) : misturaBoca(vogal.u, vogal.a, Math.min(1, (t - 0.35) / 1.2) * 0.6)), amp: env(0.15, 2, 0.5), sopro: 0.06, queda: 0.9, vib: { taxa: 5, fundo: 0.02 } }),
  },
  touro: {
    descricao: "touro bufando e berrando grave",
    gerar: () => mixar(2.2, [[0, bufada(0.5, 22, 700)], [0.55, voz({ dur: 1.5, f0: curva([[0, 75], [0.4, 95], [1.5, 70]]), boca: (t) => misturaBoca(vogal.u, vogal.a, Math.min(1, t / 0.8)), amp: env(0.1, 1.5, 0.4), sopro: 0.12, queda: 0.75, aspereza: 0.9 })]]),
  },
  uivo: {
    descricao: "lobo uivando",
    gerar: () => voz({ dur: 3.0, f0: curva([[0, 330], [0.7, 600], [2.2, 630], [3, 400]]), boca: (t) => misturaBoca(vogal.u, vogal.a, Math.sin((Math.PI * t) / 3) * 0.35), amp: env(0.35, 3, 0.8), sopro: 0.06, queda: 1.9, vib: { taxa: 5, fundo: 0.015 } }),
  },
  latido: {
    descricao: "cão (husky) latindo duas vezes",
    gerar: () => {
      const late = () => voz({ dur: 0.2, f0: curva([[0, 420], [0.05, 620], [0.2, 360]]), boca: () => vogal.a, amp: env(0.008, 0.2, 0.12), sopro: 0.3, queda: 0.8, aspereza: 0.4 });
      return mixar(0.9, [[0, late()], [0.34, late(), 0.85]]);
    },
  },
  miado: {
    descricao: "gato miando (mi-a-u)",
    gerar: () => voz({ dur: 0.95, f0: curva([[0, 560], [0.3, 820], [0.6, 720], [0.95, 460]]), boca: (t) => (t < 0.35 ? misturaBoca(vogal.i, vogal.a, t / 0.35) : misturaBoca(vogal.a, vogal.u, (t - 0.35) / 0.6)), amp: env(0.06, 0.95, 0.3), sopro: 0.15, queda: 1.3, vib: { taxa: 7, fundo: 0.02 } }),
  },
  raposa: {
    descricao: "raposa dando o grito agudo",
    gerar: () => voz({ dur: 0.7, f0: curva([[0, 900], [0.2, 1350], [0.7, 780]]), boca: () => [[1000, 150, 1], [2100, 200, 0.6], [3200, 300, 0.3]], amp: env(0.02, 0.7, 0.25), sopro: 0.4, queda: 0.8, aspereza: 0.6 }),
  },
  alpaca: {
    descricao: "alpaca zumbindo de boca fechada",
    gerar: () => voz({ dur: 1.3, f0: curva([[0, 210], [0.5, 260], [1.3, 200]]), boca: () => vogal.m, amp: env(0.2, 1.3, 0.4), sopro: 0.05, queda: 1.4, vib: { taxa: 4, fundo: 0.03 } }),
  },
  cervo: {
    descricao: "cervo berrando (assobio que sobe) + grunhidos",
    gerar: () => {
      const g = () => voz({ dur: 0.14, f0: () => 120, boca: () => vogal.a, amp: env(0.01, 0.14, 0.08), sopro: 0.3, queda: 0.8, aspereza: 0.8 });
      return mixar(2.6, [[0, voz({ dur: 1.8, f0: curva([[0, 380], [0.6, 1500], [1.3, 1600], [1.8, 700]]), boca: () => [[1400, 600, 1], [2600, 500, 0.3], [400, 100, 0.2]], amp: env(0.1, 1.8, 0.4), sopro: 0.2, queda: 2.2 })], [1.9, g()], [2.15, g(), 0.8], [2.38, g(), 0.6]]);
    },
  },
  cobra_sibilo: {
    descricao: "cobra sibilando",
    gerar: () => {
      const n = 1.6 * TAXA, out = new Float32Array(n), bp = passaFaixa();
      for (let i = 0; i < n; i++) { const t = i / TAXA; out[i] = bp(ruido(), 6500, 1.2) * Math.min(1, t / 0.2) * Math.min(1, (1.6 - t) / 0.4); }
      return out;
    },
  },
  cobra_chocalho: {
    descricao: "chocalho de cascavel",
    gerar: () => {
      const n = 1.6 * TAXA, out = new Float32Array(n), bp = passaFaixa();
      for (let i = 0; i < n; i++) {
        const t = i / TAXA, fase = (t * 55) % 1;
        out[i] = bp(ruido() * Math.exp(-fase * 18), 4200, 2) * Math.min(1, t / 0.1) * Math.min(1, (1.6 - t) / 0.3) * 2;
      }
      return out;
    },
  },
});

// efeitos de AÇÃO do 3D Explicativo (o que acontece na tela, não o passo do bicho)
const seno = (t: number, f: number) => Math.sin(2 * Math.PI * f * t);
Object.assign(SONS, {
  choque: {
    descricao: "chifrada: duas cabeças batendo (pancada grave + estalo de osso)",
    gerar: () => {
      const n = 0.9 * TAXA, out = new Float32Array(n), pb = passaBaixa(500), bp = passaFaixa();
      for (let i = 0; i < n; i++) {
        const t = i / TAXA, golpe = Math.exp(-t * 9);
        out[i] = pb(ruido()) * golpe * 3 + seno(t, 70 * (1 - t * 0.4)) * golpe * 0.9 + bp(ruido(), 2600, 3) * Math.exp(-t * 60) * 1.5;
      }
      return out;
    },
  },
  raio_x: {
    descricao: "raio X ligando: varredura que sobe com zumbido elétrico",
    gerar: () => {
      const n = 1.1 * TAXA, out = new Float32Array(n), bp = passaFaixa();
      for (let i = 0; i < n; i++) {
        const t = i / TAXA, f = 300 + 2600 * (t / 1.1) ** 2, env = Math.min(1, t / 0.08) * Math.min(1, (1.1 - t) / 0.35);
        out[i] = (bp(ruido(), f, 4) * 1.4 + seno(t, 120) * 0.15 * Math.sign(seno(t, 60))) * env;
      }
      return out;
    },
  },
  ding: {
    descricao: "ding claro quando a parte do corpo acende",
    gerar: () => {
      const n = 1.2 * TAXA, out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / TAXA, env = Math.min(1, t / 0.004) * Math.exp(-t * 4);
        out[i] = (seno(t, 1568) + seno(t, 3136) * 0.35 + seno(t, 4704) * 0.12) * env;
      }
      return out;
    },
  },
  revela: {
    descricao: "pop suave quando um rótulo ou objeto aparece",
    gerar: () => {
      const n = 0.35 * TAXA, out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / TAXA;
        out[i] = seno(t, 380 + 900 * Math.exp(-t * 25)) * Math.exp(-t * 14);
      }
      return out;
    },
  },
});

export type Kit = Record<string, { descricao: string; gerar: () => Float32Array }>;

/** Grava cada som do kit em wav (pico normalizado, filtro final do ffmpeg) e a lista em sons.json. */
export async function gravar(pasta: string, kit: Kit, filtro: string) {
  mkdirSync(pasta, { recursive: true });
  for (const [nome, s] of Object.entries(kit)) {
    semente = 7;
    const x = s.gerar();
    const pico = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
    const raw = join(pasta, `${nome}.f32`);
    writeFileSync(raw, Buffer.from(x.map((v) => (v / pico) * 0.7).buffer));
    await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", "-f", "f32le", "-ar", String(TAXA), "-ac", "1", "-i", raw, "-af", `${filtro},alimiter=limit=0.8:level=0`, "-c:a", "pcm_s16le", join(pasta, `${nome}.wav`)]);
    rmSync(raw);
  }
  writeFileSync(join(pasta, "sons.json"), JSON.stringify(Object.fromEntries(Object.entries(kit).map(([k, v]) => [k, v.descricao])), null, 2));
  console.log(`${Object.keys(kit).length} sons em ${pasta}`);
}

// ar livre: um eco curto de chão, sem sala
if (import.meta.main) await gravar(PASTA, SONS, "highpass=f=40,aecho=0.85:0.4:35|80:0.12|0.06,lowpass=f=9000,volume=2.4");
