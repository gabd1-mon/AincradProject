// Motor de trilha: toca uma PARTITURA em JSON (sintetizada por nós, sem amostra de ninguém) e grava um laço
// em wav que emenda sem costura. As trilhas prontas dos moldes (gerar-trilhas-estilos.ts) são partituras; quando a
// pessoa pede música nova, o Claude escreve uma partitura do zero e roda este comando.
//
// uso: node scripts/compor-trilha.ts <partitura.json> <saida.wav>
//
// Partitura:
// {
//   "bpm": 100, "tom": 50,            // tom = nota MIDI da tônica (48 = Dó3, 50 = Ré3, 45 = Lá2)
//   "acordes": [[0,"M"],[7,"M"],[9,"m"],[5,"M"]],  // grau em semitons a partir do tom + qualidade
//   "compassos_por_acorde": 2,        // opcional (2)
//   "swing": 0.3,                     // opcional: atrasa as colcheias de contratempo (0 a 0,5)
//   "eco": 0.4,                       // opcional: quanto de sala (0 a 0,7)
//   "filtro": "lowpass=f=5000",       // opcional: filtro final do ffmpeg
//   "camadas": [ ["violao","arpejo","0.1.2.1.3.2.1.2.",0.3,12], ... ]
// }
// Camada = [instrumento, papel, padrão, volume, oitava?]. Padrão: 16 passos por compasso (semicolcheias), repete.
//  - papel "pad" e "drone": padrão ignorado (acorde inteiro / tônica o laço todo)
//  - "baixo": R tônica, 5 quinta, 8 oitava, - segura, . pausa
//  - "arpejo" e "melodia": 0-9 = nota do acorde (0 grave, 3+ sobe de oitava), - segura, . pausa
//  - "acorde": x = acorde inteiro curto
//  - "perc": x = batida
// Qualidades: M m 7 M7 m7 sus dim. Instrumentos: ver INST abaixo.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { rodar } from "../src/ferramentas.ts";
import { hz, sala } from "./gerar-trilhas.ts";

const TAXA = 48000;
const PI2 = 2 * Math.PI;
const r = () => Math.random() * 2 - 1;

export type Camada = [string, "pad" | "drone" | "baixo" | "arpejo" | "melodia" | "acorde" | "perc", string, number, number?];
export interface Partitura { bpm: number; tom: number; acordes: [number, string][]; compassos_por_acorde?: number; swing?: number; eco?: number; filtro?: string; camadas: Camada[]; descricao?: string }

const QUAL: Record<string, number[]> = { M: [0, 4, 7], m: [0, 3, 7], "7": [0, 4, 7, 10], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus: [0, 5, 7], dim: [0, 3, 6] };

const harm = (f: number, x: number, n: number, peso: (h: number) => number) => { let s = 0; for (let h = 1; h <= n && h * f < TAXA * 0.45; h++) s += Math.sin(PI2 * h * f * x) * peso(h); return s; };
const modal = (f: number, x: number, p: number[][]) => p.reduce((s, [razao, g, q]) => s + g * Math.sin(PI2 * f * razao * x) * Math.exp(-q * x), 0);
const vib = (x: number, fundo = 0.005, atraso = 0.4) => 1 + fundo * Math.min(1, x / atraso) * Math.sin(PI2 * 5.2 * x);

/** Instrumento: som(f, x) com x = tempo desde o ataque; ataque/saída em s; perc ignora a nota. */
interface Inst { som: (f: number, x: number) => number; ataque: number; saida: number; perc?: boolean }
export const INST: Record<string, Inst> = {
  piano: { ataque: 0.004, saida: 0.3, som: (f, x) => harm(f, x, 6, (h) => Math.exp(-x * (1.2 + h * 0.8)) / h ** 1.2) },
  piano_velho: { ataque: 0.004, saida: 0.25, som: (f, x) => 0.5 * (harm(f * 1.004, x, 6, (h) => Math.exp(-x * (1.5 + h)) / h) + harm(f * 0.996, x, 6, (h) => Math.exp(-x * (1.5 + h)) / h)) },
  eletrico: { ataque: 0.003, saida: 0.4, som: (f, x) => (Math.sin(PI2 * f * x) + 0.25 * Math.sin(PI2 * 2 * f * x) * Math.exp(-3 * x) + 0.15 * Math.sin(PI2 * 14 * f * x) * Math.exp(-20 * x)) * Math.exp(-0.8 * x) * (1 + 0.15 * Math.sin(PI2 * 5 * x)) },
  violao: { ataque: 0.002, saida: 0.2, som: (f, x) => harm(f, x, 8, (h) => Math.exp(-x * (1.5 + h * 1.2)) / h) },
  harpa: { ataque: 0.002, saida: 0.6, som: (f, x) => harm(f, x, 6, (h) => Math.exp(-x * (0.8 + h * 0.6)) / h ** 1.3) },
  marimba: { ataque: 0.002, saida: 0.2, som: (f, x) => modal(f, x, [[1, 1, 6], [4, 0.35, 20], [10, 0.08, 40]]) },
  vidro: { ataque: 0.002, saida: 0.5, som: (f, x) => modal(f, x, [[1, 1, 3], [2.32, 0.5, 5], [4.25, 0.3, 8], [6.63, 0.12, 12]]) },
  caixinha: { ataque: 0.002, saida: 0.5, som: (f, x) => modal(f, x, [[1, 1, 3], [3, 0.3, 8], [6.1, 0.1, 15]]) },
  cordas: { ataque: 0.6, saida: 1.2, som: (f, x) => [0.997, 1, 1.003].reduce((s, d) => s + harm(f * d * vib(x), x, 10, (h) => 1 / h ** 1.4), 0) / 3 },
  pad: { ataque: 1.2, saida: 1.5, som: (f, x) => 0.5 * (harm(f * 0.998, x, 3, (h) => [1, 0.3, 0.15][h - 1]) + harm(f * 1.002, x, 3, (h) => [1, 0.3, 0.15][h - 1])) },
  metais: { ataque: 0.15, saida: 0.8, som: (f, x) => { const b = Math.min(1, x / 0.5); return harm(f, x, 14, (h) => Math.exp(-h * (1.6 - 1.2 * b)) * 1.5); } },
  flauta: { ataque: 0.08, saida: 0.2, som: (f, x) => harm(f * vib(x, 0.006), x, 3, (h) => [1, 0.2, 0.05][h - 1]) + r() * 0.03 },
  clarinete: { ataque: 0.04, saida: 0.1, som: (f, x) => harm(f * vib(x, 0.004), x, 9, (h) => (h % 2 ? 1 / h : 0.08 / h)) },
  tuba: { ataque: 0.03, saida: 0.08, som: (f, x) => harm(f, x, 6, (h) => 1 / h ** 1.5) * Math.exp(-2 * x) },
  baixo_acustico: { ataque: 0.003, saida: 0.1, som: (f, x) => harm(f, x, 5, (h) => Math.exp(-x * (2 + h)) / h) },
  baixo_synth: { ataque: 0.003, saida: 0.08, som: (f, x) => harm(f, x, 10, (h) => Math.exp(-x * (1 + h * 0.5)) / h) },
  sub: { ataque: 0.02, saida: 0.2, som: (f, x) => Math.sin(PI2 * f * x) + 0.1 * Math.sin(PI2 * 2 * f * x) },
  "808": { ataque: 0.002, saida: 0.1, som: (f, x) => Math.tanh(1.5 * Math.sin(PI2 * (f * x + (f * (1 - Math.exp(-x * 30))) / 30))) * Math.exp(-1.2 * x) },
  lead_quad: { ataque: 0.01, saida: 0.1, som: (f, x) => harm(f * vib(x, 0.006, 0.2), x, 11, (h) => (h % 2 ? 1 / h : 0)) },
  serra_arp: { ataque: 0.002, saida: 0.05, som: (f, x) => harm(f, x, 8, (h) => Math.exp(-x * (4 + h)) / h) },
  // percussão
  bumbo: { perc: true, ataque: 0.001, saida: 0, som: (_, x) => Math.sin(PI2 * (50 * x + (100 * (1 - Math.exp(-x * 30))) / 30)) * Math.exp(-x * 7) },
  caixa: { perc: true, ataque: 0.001, saida: 0, som: (_, x) => r() * Math.exp(-x * 18) * 0.6 + Math.sin(PI2 * 190 * x) * Math.exp(-x * 25) * 0.5 },
  palma: { perc: true, ataque: 0.001, saida: 0, som: (_, x) => r() * ([0, 0.011, 0.022].reduce((s, t) => s + (x >= t ? Math.exp(-(x - t) * 250) : 0), 0) + Math.exp(-x * 15) * 0.4) },
  chimbal: { perc: true, ataque: 0.001, saida: 0, som: (_, x) => r() * Math.exp(-x * 70) * 0.45 },
  shaker: { perc: true, ataque: 0.008, saida: 0, som: (_, x) => r() * Math.exp(-x * 35) * 0.4 },
  bloco: { perc: true, ataque: 0.001, saida: 0, som: (_, x) => modal(1100, x, [[1, 1, 25], [3.93, 0.4, 45], [9.5, 0.15, 80]]) },
  tique: { perc: true, ataque: 0.001, saida: 0, som: (_, x) => r() * Math.exp(-x * 400) * 0.6 + Math.sin(PI2 * 3000 * x) * Math.exp(-x * 300) * 0.4 },
  taiko: { perc: true, ataque: 0.001, saida: 0, som: (_, x) => Math.sin(PI2 * (60 * x + (60 * (1 - Math.exp(-x * 12))) / 12)) * Math.exp(-x * 3) + r() * Math.exp(-x * 30) * 0.3 },
  tambor: { perc: true, ataque: 0.003, saida: 0, som: (_, x) => Math.sin(PI2 * (hz(33) * x + (hz(33) * 0.6 * (1 - Math.exp(-x * 25))) / 25)) * Math.exp(-x * 4.5) },
  vassoura: { perc: true, ataque: 0.001, saida: 0, som: (_, x) => (x < 0.15 ? r() * Math.sin((Math.PI * x) / 0.15) * 0.3 : 0) },
};

interface Nota { t: number; dur: number; f: number; vol: number; inst: Inst; pan: number }

/** Transforma a partitura em notas e a duração do laço. */
export function notas(p: Partitura): { dur: number; lista: Nota[] } {
  const passo = 60 / p.bpm / 4, cpa = p.compassos_por_acorde ?? 2, porAcorde = cpa * 16, total = p.acordes.length * porAcorde, dur = total * passo;
  const lista: Nota[] = [];
  p.camadas.forEach(([nome, papel, padrao, vol, oit = 0], ci) => {
    const inst = INST[nome];
    if (!inst) throw new Error(`instrumento desconhecido: ${nome} (tem: ${Object.keys(INST).join(", ")})`);
    const pan = papel === "baixo" || papel === "drone" || nome === "bumbo" ? 0 : Math.sin(ci * 2.3) * 0.45;
    const raiz = (k: number) => { const [g] = p.acordes[k]; let n = p.tom + g; if (n > p.tom + 6) n -= 12; return n; };
    const tons = (k: number) => (QUAL[p.acordes[k][1]] ?? QUAL.M).map((q) => raiz(k) + q);
    const quando = (s: number) => s * passo + (p.swing && s % 4 === 2 ? p.swing * passo : 0);
    if (papel === "pad") p.acordes.forEach((_, k) => tons(k).forEach((n) => lista.push({ t: k * porAcorde * passo - 0.4, dur: porAcorde * passo + 0.8, f: hz(n + 12 + oit), vol, inst, pan })));
    if (papel === "drone") [0, dur / 2].forEach((t) => [0, 7].forEach((iv) => lista.push({ t, dur: dur * 0.62, f: hz(p.tom - 12 + iv + oit), vol, inst, pan })));
    if (["pad", "drone"].includes(papel)) return;
    for (let s = 0; s < total; s++) {
      const c = padrao[s % padrao.length];
      if (c === "." || c === "-" || c === undefined) continue;
      let seg = 1;
      while (padrao[(s + seg) % padrao.length] === "-" && seg < 64) seg++;
      const k = Math.floor(s / porAcorde), tt = tons(k), d = seg * passo;
      if (papel === "perc") lista.push({ t: quando(s), dur: d, f: 0, vol, inst, pan });
      else if (papel === "acorde") tt.forEach((n) => lista.push({ t: quando(s), dur: Math.min(d, passo * 2), f: hz(n + 12 + oit), vol: vol / tt.length * 1.6, inst, pan }));
      else if (papel === "baixo") lista.push({ t: quando(s), dur: d, f: hz(raiz(k) - 12 + ({ R: 0, "5": 7, "8": 12 } as Record<string, number>)[c] + oit), vol, inst, pan });
      else { const i = Number(c); lista.push({ t: quando(s), dur: d, f: hz(tt[i % tt.length] + 12 * Math.floor(i / tt.length) + oit), vol, inst, pan }); }
    }
  });
  return { dur, lista };
}

/** Toca a partitura e grava o laço em wav. */
export async function compor(p: Partitura, saida: string) {
  const { dur, lista } = notas(p), n = Math.round(dur * TAXA);
  const e = new Float32Array(n), d = new Float32Array(n);
  for (const nt of lista) {
    const ini = Math.round(nt.t * TAXA), cauda = nt.inst.perc ? 1.5 : nt.dur + nt.inst.saida * 4, tam = Math.round(Math.min(cauda, dur) * TAXA);
    for (let k = 0; k < tam; k++) {
      const x = k / TAXA;
      const env = nt.inst.perc ? 1 : Math.min(1, x / nt.inst.ataque) * (x < nt.dur ? 1 : Math.exp(-(x - nt.dur) / nt.inst.saida));
      const v = nt.vol * env * nt.inst.som(nt.f, x), i = (((ini + k) % n) + n) % n;
      e[i] += v * (1 - nt.pan);
      d[i] += v * (1 + nt.pan);
    }
  }
  const eco = p.eco ?? 0.4, se = sala(e, eco, 0), sd = sala(d, eco, 23);
  let pico = 1e-9;
  for (let i = 0; i < n; i++) pico = Math.max(pico, Math.abs(se[i]), Math.abs(sd[i]));
  const bruto = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { bruto[2 * i] = (se[i] / pico) * 0.8; bruto[2 * i + 1] = (sd[i] / pico) * 0.8; }
  const raw = `${saida}.f32`;
  writeFileSync(raw, Buffer.from(bruto.buffer));
  await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", "-f", "f32le", "-ar", String(TAXA), "-ac", "2", "-i", raw, "-af", `highpass=f=30,${p.filtro ?? "lowpass=f=12000"},alimiter=limit=0.85:level=0`, "-c:a", "pcm_s16le", saida]);
  rmSync(raw);
  return dur;
}

if (import.meta.main) {
  const [entrada, saida] = process.argv.slice(2);
  if (!entrada || !saida) throw new Error("uso: node scripts/compor-trilha.ts <partitura.json> <saida.wav>");
  const dur = await compor(JSON.parse(readFileSync(entrada, "utf8")), saida);
  console.log(`${saida} (${dur.toFixed(1)} s, laço)`);
}
