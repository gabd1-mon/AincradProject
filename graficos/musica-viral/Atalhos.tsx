// Reels "Atalhos" (Agepê): estilo Estação da Ilusão, tudo em código. Só o áudio vem de fora.
// Área segura do vertical: x 60–940, y 250–1470.
import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, interpolate, Easing } from "remotion";
import B from "./batida.json" with { type: "json" };

const W = 1080, H = 1920, FPS = 30;
const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const rng = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const ease = Easing.bezier(0.22, 1, 0.36, 1);
const ir = (t: number, a: number, b: number, v0: number, v1: number, e = ease) =>
  interpolate(t, [a, b], [v0, v1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: e });
const mix = (a: string, b: string, k: number) => {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, "0")).join("");
};

// cenas (s) e versos com o tempo de cada palavra (da transcrição)
const CENAS = [0, 1.03, 2.2, 3.47, 4.67, 5.57, 6.93, 7.83, 9.17, 10.47, 11.9, 13.2, 14.13, 15.5, 16.43, 17.8, 20.1];
const N = CENAS.length - 1;
const VERSOS: [number, string, string?][][] = [
  [[1.0, "Tentei"], [1.7, "de"], [1.8, "novo"], [2.2, "me"], [2.4, "curar"], [3.0, "da"], [3.1, "dor"], [3.4, "da"], [3.6, "solidão", "ouro"]],
  [[4.5, "E"], [5.0, "me"], [5.2, "perdi"], [5.7, "pelos"], [6.1, "atalhos", "ouro"], [6.8, "do"], [7.0, "meu"], [7.2, "coração", "ouro"]],
  [[7.9, "Então"], [8.8, "cantei"], [9.4, "a"], [9.5, "poesia", "ouro"], [10.4, "no"], [10.6, "sofrer"], [11.2, "sem"], [11.4, "fim"]],
  [[11.9, "E"], [12.6, "duvidei"], [13.4, "que"], [13.5, "o"], [13.6, "mundo", "ouro"], [13.9, "sorrisse"], [14.9, "pra"], [15.1, "mim"]],
  [[15.4, "Desembarquei"], [16.6, "no"], [16.7, "patamar"], [17.4, "do"], [17.7, "sonho"], [18.1, "da"], [18.3, "ilusão", "ouro"]],
];

// ---------- câmera na batida ----------
const BATIDAS = (() => { const p = B.pulso, b: number[] = []; for (let i = 1; i < p.length - 1; i++) if (p[i] >= 0.3 && p[i] >= p[i - 1] && p[i] >= p[i + 1] && (!b.length || i - b[b.length - 1] >= 9)) b.push(i); return b; })();
const FOCO = [[540, 700], [560, 1080], [470, 880], [540, 700], [600, 1080], [540, 940], [540, 940], [470, 880], [540, 900], [540, 1050], [540, 800], [540, 720], [540, 950], [600, 1100], [540, 900], [600, 820]];
type Cam = { x: number; y: number; s: number; r: number };
const MOVES: Cam[] = [
  { x: 0, y: 0, s: 0.12, r: 0 },      // soco pra dentro
  { x: 45, y: -10, s: 0.05, r: -2.4 }, // inclina pra esquerda
  { x: 0, y: -60, s: 0.0, r: 0 },      // grua (sobe e abre)
  { x: -45, y: 10, s: 0.14, r: 2.4 },  // inclina pra direita e aproxima
  { x: -95, y: 20, s: 0.06, r: 0.6 },  // chicote de lado
  { x: 0, y: 55, s: 0.09, r: -1.2 },   // contra-plongée
];
const camera = (t: number): Cam => {
  const f = t * FPS; let k = -1;
  for (let i = 0; i < BATIDAS.length && BATIDAS[i] <= f; i++) k = i;
  const cur = MOVES[(k + MOVES.length) % MOVES.length], prev = MOVES[(k - 1 + MOVES.length * 2) % MOVES.length];
  const dt = k < 0 ? 0 : t - BATIDAS[k] / FPS, e = k < 0 ? 0 : 1 - Math.pow(2, -10 * cl(dt / 0.38));
  const forca = k < 0 ? 0 : B.pulso[BATIDAS[k]], soco = forca * Math.exp(-dt / 0.11), tremor = forca > 0.6 ? 7 * Math.exp(-dt / 0.07) * Math.sin(dt * 95) : 0;
  const L = (a: number, b: number) => a + (b - a) * e;
  return {
    x: L(prev.x, cur.x) + 16 * Math.sin(t * 0.9) + tremor,
    y: L(prev.y, cur.y) + 12 * Math.cos(t * 0.7),
    s: L(prev.s, cur.s) + soco * 0.06,
    r: L(prev.r, cur.r) + 0.5 * Math.sin(t * 0.6),
  };
};
// passagem de cena: chicote horizontal, mergulho (zoom) e chicote vertical, alternando
const passagem = (j: number, d: number, entrando: boolean) => {
  const u = cl((d + 0.2) / 0.4), e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, modo = j % 3;
  if (modo === 1) { const sc = entrando ? 0.45 + 0.55 * e : 1 + 2.2 * e; return `translate(540 960) scale(${sc}) translate(-540 -960)`; }
  const v = entrando ? 1 - e : -e, dir = j % 2 ? 1 : -1;
  return modo === 0 ? `translate(${v * W * dir} 0)` : `translate(0 ${v * H * dir})`;
};

// ---------- peças de cenário ----------
const Ceu: React.FC<{ chuva: number; noite?: number }> = ({ chuva, noite = 0 }) => {
  const top = mix(mix("#6d7fa6", "#3d4658", chuva), "#2a2240", noite);
  const mid = mix(mix("#e9a98a", "#8d8e98", chuva), "#a05a5a", noite);
  const bot = mix(mix("#f6d9a6", "#b5b2a8", chuva), "#e09a6a", noite);
  return (<>
    <defs><linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset=".55" stopColor={mid} /><stop offset="1" stopColor={bot} /></linearGradient></defs>
    <rect width={W} height={H} fill="url(#ceu)" />
  </>);
};

const Sol: React.FC<{ x: number; y: number; k: number; g: number }> = ({ x, y, k, g }) => (
  <g opacity={k}>
    <circle cx={x} cy={y} r={420 + g * 40} fill="url(#halo)" />
    <circle cx={x} cy={y} r={120} fill="#fff1cf" />
  </g>
);

const Nuvens: React.FC<{ t: number; escuro: number; n?: number }> = ({ t, escuro, n = 7 }) => (
  <g>{Array.from({ length: n }, (_, i) => {
    const x = ((rng(i) * 1500 + t * (12 + rng(i + 9) * 22)) % 1600) - 260, y = 300 + rng(i + 3) * 520, s = 0.7 + rng(i + 5) * 0.9;
    return <g key={i} transform={`translate(${x} ${y}) scale(${s})`} opacity={0.55 + escuro * 0.4} fill={mix("#fbe6cf", "#5b5f6e", escuro)}>
      <ellipse cx={0} cy={0} rx={150} ry={42} /><ellipse cx={-60} cy={-24} rx={70} ry={46} /><ellipse cx={50} cy={-34} rx={90} ry={58} />
    </g>;
  })}</g>
);

const Pessoa: React.FC<{ x: number; y: number; s: number; guarda?: number }> = ({ x, y, s, guarda = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill="#2a1d18">
    <circle cx={0} cy={-150} r={14} /><path d="M-12 -136h24l6 60h-10l-4 60h-8l-2-50-2 50h-8l-4-60h-10z" />
    <rect x={20} y={-60} width={28} height={24} rx={3} /><path d="M27 -60v-6h14v6" stroke="#2a1d18" strokeWidth={3} fill="none" />
    {guarda > 0 && <g opacity={guarda}><path d="M-60 -170 Q0 -215 60 -170Z" /><path d="M0 -190V-120" stroke="#2a1d18" strokeWidth={3} /></g>}
  </g>
);

const Plataforma: React.FC<{ t: number; chuva: number; g: number }> = ({ t, chuva, g }) => {
  const piso = mix("#8a6a55", "#5e5552", chuva);
  return (<g>
    <path d="M0 1150 L60 1090 L130 1110 L170 1040 L260 1080 L330 1020 L420 1070 L520 1000 L610 1060 L700 1030 L790 1080 L880 1010 L980 1070 L1080 1040 V1160 H0Z" fill={mix("#7d6a7e", "#3f4352", chuva)} opacity={0.85} />
    <rect y={1150} width={W} height={30} fill="#3a2e2a" />
    <rect y={1180} width={W} height={H - 1180} fill={piso} />
    <rect y={1180} width={W} height={14} fill={mix("#e8d6b0", "#b9b2a4", chuva)} />
    <g stroke="#3b2a20" strokeOpacity={0.35} strokeWidth={2}>
      {[1240, 1320, 1430, 1580, 1780].map((y) => <path key={y} d={`M0 ${y}H${W}`} />)}
      {[-600, -300, 0, 300, 600, 900, 1200, 1500].map((x) => <path key={x} d={`M${540 + (x - 540) * 0.25} 1194 L${x} ${H}`} />)}
    </g>
    {/* reflexo molhado */}
    <rect y={1194} width={W} height={H - 1194} fill="url(#reflexo)" opacity={chuva * 0.7} />
    {/* poste com relógio */}
    <rect x={222} y={640} width={14} height={540} fill="#3a2a20" />
    <circle cx={229} cy={600} r={74} fill="#f4ead2" stroke="#3a2a20" strokeWidth={10} />
    <path d={`M229 600 L${229 + 44 * Math.sin(t * 0.6)} ${600 - 44 * Math.cos(t * 0.6)}`} stroke="#3a2a20" strokeWidth={6} strokeLinecap="round" />
    <path d={`M229 600 L${229 + 60 * Math.sin(t * 6)} ${600 - 60 * Math.cos(t * 6)}`} stroke="#9b2f20" strokeWidth={3} />
    {/* banco vazio */}
    <g fill="#4a3426"><rect x={760} y={1230} width={200} height={16} /><rect x={760} y={1190} width={200} height={12} /><rect x={772} y={1246} width={10} height={50} /><rect x={938} y={1246} width={10} height={50} /></g>
    {/* poeira na luz */}
    {Array.from({ length: 26 }, (_, i) => {
      const y = 700 + ((rng(i) * 600 - t * (8 + rng(i + 2) * 10)) % 600 + 600) % 600, x = 380 + rng(i + 7) * 600 + Math.sin(t + i) * 14;
      return <circle key={i} cx={x} cy={y} r={2 + rng(i + 4) * 3} fill="#fff4d6" opacity={(0.35 + g * 0.4) * (1 - chuva)} />;
    })}
  </g>);
};

const Chuva: React.FC<{ t: number; k: number }> = ({ t, k }) => (
  <g opacity={k}>
    <g stroke="#dfe6f0" strokeOpacity={0.45} strokeWidth={2.2} strokeLinecap="round">
      {Array.from({ length: 140 }, (_, i) => {
        const sp = 1700 + rng(i) * 900, y = ((rng(i + 1) * H + t * sp) % (H + 200)) - 100, x = rng(i + 2) * (W + 300) - (y * 0.12);
        return <path key={i} d={`M${x} ${y} l-10 ${48 + rng(i + 3) * 40}`} />;
      })}
    </g>
    {Array.from({ length: 14 }, (_, i) => {
      const c = (t * 1.6 + rng(i)) % 1, x = 100 + rng(i + 11) * 880, y = 1300 + rng(i + 13) * 560;
      return <ellipse key={`p${i}`} cx={x} cy={y} rx={10 + c * 90} ry={3 + c * 22} fill="none" stroke="#e6ecf4" strokeOpacity={0.5 * (1 - c)} strokeWidth={2} />;
    })}
    {Array.from({ length: 18 }, (_, i) => {
      const x = rng(i + 30) * W, y = 260 + rng(i + 31) * 1200 + ((t * 30 * rng(i + 32)) % 80), r = 6 + rng(i + 33) * 16;
      return <g key={`g${i}`} opacity={0.55}><circle cx={x} cy={y} r={r} fill="#ffffff" fillOpacity={0.12} stroke="#ffffff" strokeOpacity={0.35} /><circle cx={x - r * 0.35} cy={y - r * 0.35} r={r * 0.25} fill="#fff" fillOpacity={0.6} /></g>;
    })}
  </g>
);

// ---------- cenas ----------
const C0Relogio: React.FC<{ lt: number; g: number }> = ({ lt, g }) => (
  <g transform={`translate(0 ${ir(lt, 0, 1.3, -220, 0)})`}>
    <Ceu chuva={0} /><Sol x={540} y={1150} k={1} g={g} /><Nuvens t={lt + 3} escuro={0} />
    <g transform="translate(540 860)">
      <circle r={300} fill="#f4ead2" stroke="#3a2a20" strokeWidth={22} />
      {Array.from({ length: 12 }, (_, i) => <rect key={i} x={-5} y={-270} width={10} height={i % 3 ? 26 : 46} fill="#3a2a20" transform={`rotate(${i * 30})`} />)}
      <text y={-120} textAnchor="middle" fontFamily="Georgia" fontStyle="italic" fontSize={46} fill="#7a3e1c">Agepê</text>
      <text y={150} textAnchor="middle" fontFamily="Georgia" fontSize={30} letterSpacing={10} fill="#7a3e1c">ATALHOS</text>
      <rect x={-7} y={-150} width={14} height={160} rx={7} fill="#3a2a20" transform={`rotate(${lt * 40 + 300})`} />
      <rect x={-4} y={-230} width={8} height={240} rx={4} fill="#9b2f20" transform={`rotate(${lt * 360})`} />
      <circle r={16} fill="#3a2a20" />
    </g>
  </g>
);

const C1Plataforma: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => (
  <g transform={`translate(540 1100) scale(${1 + lt * 0.025}) translate(-540 -1100)`}>
    <Ceu chuva={0} /><Sol x={760} y={760} k={1} g={g} /><Nuvens t={t} escuro={0} />
    <Plataforma t={t} chuva={0} g={g} />
    <Pessoa x={560} y={1300} s={2.3} />
  </g>
);

// coração de trilhos visto de cima (atalhos)
const coracao = (s: number, k = 25) => [540 + k * 16 * Math.sin(s) ** 3, 860 - k * (13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s))];
const pathCoracao = (() => { const p: string[] = []; for (let i = 0; i <= 120; i++) { const [x, y] = coracao(Math.PI + (i / 120) * Math.PI * 2); p.push(`${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`); } return p.join(" "); })();
const ATALHOS = [[0.7, 5.0], [2.1, 5.7], [4.3, 6.1], [5.6, 6.8], [1.4, 7.0], [3.6, 7.2]].map(([s, quando], i) => {
  const [x, y] = coracao(s), [x2, y2] = coracao(s + 0.01), nx = -(y2 - y), ny = x2 - x, l = Math.hypot(nx, ny) || 1, dir = i % 2 ? 1 : -1;
  const ex = x + (nx / l) * 200 * dir, ey = y + (ny / l) * 200 * dir;
  return { d: `M${x} ${y} Q${x + (nx / l) * 60 * dir + 80} ${y + (ny / l) * 60 * dir} ${ex} ${ey}`, quando, ex, ey };
});
const Trilho: React.FC<{ d: string }> = ({ d }) => (<g fill="none">
  <path d={d} stroke="#7a6450" strokeWidth={70} strokeLinecap="round" />
  <path d={d} stroke="#4a3426" strokeWidth={50} strokeDasharray="9 17" />
  <path d={d} stroke="#d9d2c6" strokeWidth={34} /><path d={d} stroke="#7a6450" strokeWidth={24} />
</g>);
const C2Trilhos: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => {
  const u = cl(lt / 3.3), entrada = cl(u / 0.2), volta = cl((u - 0.2) / 0.8);
  const s = Math.PI + volta * Math.PI * 2;
  const [hx, hy] = coracao(s), [tx, ty] = coracao(Math.PI);
  const px = u < 0.2 ? 540 : hx, py = u < 0.2 ? 1920 + (ty - 1920) * entrada : hy;
  return (<g transform={`translate(540 860) rotate(${ir(lt, 0, 3.4, -8, 4)}) scale(${ir(lt, 0, 1.2, 1.35, 1)}) translate(-540 -860)`}>
    <rect x={-300} y={-300} width={W + 600} height={H + 600} fill="#b98e64" />
    <rect x={-300} y={-300} width={W + 600} height={H + 600} filter="url(#cascalho)" opacity={0.5} />
    {Array.from({ length: 30 }, (_, i) => <circle key={i} cx={rng(i) * W} cy={rng(i + 1) * H} r={10 + rng(i + 2) * 26} fill="#6f7f4a" opacity={0.5} />)}
    <defs><mask id="revela"><path d={pathCoracao} stroke="#fff" strokeWidth={90} fill="none" pathLength={1} strokeDasharray={`${ir(lt, 0.2, 2.6, 0, 1.02)} 2`} />
      <rect x={480} y={tx === 540 ? ty : ty} width={120} height={700} fill="#fff" />
      {ATALHOS.map((a, i) => <path key={i} d={a.d} stroke="#fff" strokeWidth={90} fill="none" pathLength={1} strokeDasharray={`${ir(t, a.quando, a.quando + 0.5, 0, 1.05)} 2`} />)}
    </mask></defs>
    <g mask="url(#revela)">
      <Trilho d={`M540 1980 L540 ${ty}`} />
      {ATALHOS.map((a, i) => <Trilho key={i} d={a.d} />)}
      <Trilho d={pathCoracao} />
      {ATALHOS.map((a, i) => <rect key={i} x={a.ex - 26} y={a.ey - 26} width={52} height={52} fill="#9b2f20" transform={`rotate(45 ${a.ex} ${a.ey})`} />)}
    </g>
    {Array.from({ length: 10 }, (_, i) => {
      const s2 = s - i * 0.06, [x, y] = u < 0.2 ? [540, py + i * 30] : coracao(s2);
      return <circle key={i} cx={x} cy={y} r={20 - i * 1.6} fill="#ffd98a" opacity={(1 - i / 10) * 0.7} />;
    })}
    <circle cx={px} cy={py} r={60 + g * 30} fill="url(#halo)" /><circle cx={px} cy={py} r={18} fill="#fff6dc" />
  </g>);
};

const Envelope: React.FC<{ x: number; y: number; r: number; s: number; aberto?: number }> = ({ x, y, r, s }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <rect x={-60} y={-40} width={120} height={80} fill="#f4e8cc" stroke="#a88a62" strokeWidth={2} />
    <path d="M-60 -40 L0 8 L60 -40" fill="none" stroke="#a88a62" strokeWidth={2} />
    <circle cx={0} cy={6} r={10} fill="#9b2f20" />
  </g>
);
const C3Cartas: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => (
  <g>
    <Ceu chuva={0} noite={0.75} /><Sol x={540} y={1200} k={0.9} g={g} /><Nuvens t={t} escuro={0.15} n={5} />
    {Array.from({ length: 18 }, (_, i) => {
      const sp = 300 + rng(i) * 260, y = 2050 - ((lt + rng(i + 1) * 4) * sp) % 2300, x = 80 + rng(i + 2) * 920 + Math.sin(lt * 1.5 + i) * 60;
      return <Envelope key={i} x={x} y={y} r={Math.sin(lt * 2 + i) * 30 + i * 20} s={0.6 + rng(i + 3) * 0.9 + g * 0.08} />;
    })}
    {Array.from({ length: 30 }, (_, i) => <circle key={`d${i}`} cx={rng(i + 50) * W} cy={(rng(i + 51) * H - lt * 60 * (1 + rng(i))) % H + (lt * 60 > rng(i + 51) * H ? H : 0)} r={2 + rng(i + 52) * 4} fill="#ffe0b0" opacity={0.6} />)}
  </g>
);

const C4Chuva: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => {
  const k = ir(lt, 0, 1.4, 0, 1);
  return (<g>
    <Ceu chuva={k} /><Sol x={760} y={ir(lt, 0, 2.5, 760, 980)} k={1 - k * 0.92} g={g} /><Nuvens t={t} escuro={k} n={11} />
    <Plataforma t={t} chuva={k} g={g} />
    <Pessoa x={ir(lt, 1.6, 2.4, 560, 900, Easing.inOut(Easing.quad))} y={1300} s={2.3} guarda={k} />
    <Chuva t={t} k={k} />
  </g>);
};

const Trem: React.FC<{ x: number; g: number; t: number }> = ({ x, g, t }) => (
  <g transform={`translate(${x} 0)`}>
    {[0, 1].map((v) => <g key={v} transform={`translate(${v * 1040} 0)`}>
      <rect x={0} y={840} width={1020} height={290} rx={18} fill="#2c3550" />
      <rect x={0} y={1060} width={1020} height={22} fill="#c9a24a" />
      {Array.from({ length: 6 }, (_, i) => <rect key={i} x={40 + i * 165} y={890} width={120} height={110} rx={10} fill="#ffd98a" opacity={0.75 + 0.25 * Math.sin(t * 9 + i + v) * g} />)}
      {[160, 300, 720, 860].map((c) => <circle key={c} cx={c} cy={1140} r={34} fill="#14182a" />)}
    </g>)}
  </g>
);
const Bilhete: React.FC<{ x: number; y: number; r: number }> = ({ x, y, r }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`}>
    <rect x={-250} y={-95} width={500} height={190} fill="#f2e3be" stroke="#b07b4a" strokeWidth={3} strokeDasharray="8 6" />
    <text x={-215} y={-30} fontFamily="Georgia" fontSize={28} letterSpacing={4} fill="#7a3e1c">PASSAGEM · 1ª CLASSE</text>
    <text x={-215} y={40} fontFamily="Georgia" fontWeight="bold" fontSize={50} fill="#3a1d0c">DESTINO: ILUSÃO</text>
  </g>
);
const Polaroide: React.FC<{ x: number; y: number; r: number; s: number }> = ({ x, y, r, s }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <rect x={-170} y={-200} width={340} height={400} fill="#f7f0e0" />
    <rect x={-145} y={-175} width={290} height={280} fill="#d99a72" />
    <circle cx={60} cy={-80} r={50} fill="#fff1cf" opacity={0.9} />
    <g fill="#4a2c22"><circle cx={-40} cy={-30} r={22} /><circle cx={25} cy={-36} r={22} /><path d="M-78 105q38-110 76 0zM-12 105q38-118 76 0z" /></g>
    <text y={165} textAnchor="middle" fontFamily="Segoe Script" fontSize={30} fill="#5a3a2a">nós, 1978</text>
  </g>
);
const C5Estacao: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => (
  <g>
    <Ceu chuva={ir(lt, 0, 1.5, 0.6, 0.1)} noite={0.35} /><Sol x={540} y={760} k={ir(lt, 0, 2, 0.2, 1)} g={g} /><Nuvens t={t} escuro={0.3} />
    <Plataforma t={t} chuva={ir(lt, 0, 1.5, 0.6, 0.2)} g={g} />
    <Trem x={ir(lt, 0, 1.6, 1150, -260)} g={g} t={t} />
    <Pessoa x={ir(lt, 2.4, 4, 900, 640, Easing.linear)} y={1300} s={2.3} />
    {lt > 1.1 && <Bilhete x={430} y={ir(lt, 1.2, 2.0, -200, 400, Easing.bezier(0.3, 1.4, 0.5, 1))} r={ir(lt, 1.2, 2.0, -50, -6)} />}
    {lt > 2.2 && <Polaroide x={730} y={ir(lt, 2.3, 3.0, -300, 770, Easing.bezier(0.3, 1.3, 0.5, 1))} r={ir(lt, 2.3, 3.0, 30, 7)} s={1} />}
  </g>
);

// ---------- v3: a história do cara no carro ----------
const CeuNoite: React.FC<{ t: number; sonho?: number }> = ({ t, sonho = 0 }) => (<>
  <defs><linearGradient id={`noite${sonho}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={mix("#0c1024", "#8a7ab8", sonho)} /><stop offset=".6" stopColor={mix("#2a2440", "#e6a6c0", sonho)} /><stop offset="1" stopColor={mix("#6a3e4a", "#ffe0c0", sonho)} /></linearGradient></defs>
  <rect x={-200} y={-200} width={W + 400} height={H + 400} fill={`url(#noite${sonho})`} />
  {Array.from({ length: 50 }, (_, i) => <circle key={i} cx={rng(i + 70) * W} cy={rng(i + 71) * 1000} r={1.5 + rng(i + 72) * 2.5} fill="#fff6e0" opacity={(0.3 + 0.7 * Math.abs(Math.sin(t * 2 + i))) * (1 - sonho * 0.6)} />)}
</>);

const CarroLado: React.FC<{ x: number; y: number; s?: number; farol?: number; giro?: number; luzInterna?: number }> = ({ x, y, s = 1, farol = 0, giro = 0, luzInterna = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx={0} cy={0} rx={300} ry={18} fill="#000" opacity={0.45} />
    <path d="M288 -100 L1200 -10 L1200 -260Z" fill="url(#feixe)" opacity={farol} />
    <path d="M-280 -60 L-270 -110 Q-260 -126 -230 -128 L-150 -130 L-90 -200 Q-80 -210 -60 -210 L90 -210 Q115 -210 130 -195 L190 -135 L260 -128 Q285 -125 288 -100 L290 -60 Q290 -40 270 -40 L-262 -40 Q-282 -40 -280 -60Z" fill="#6e2a2a" stroke="#2a0e0e" strokeWidth={4} />
    <path d="M-270 -112 L284 -104" stroke="#e8c9a0" strokeOpacity={0.5} strokeWidth={3} />
    <path d="M-75 -196 L-138 -136 L0 -136 L0 -196Z M15 -196 L15 -136 L172 -136 L112 -196Z" fill={mix("#1a2236", "#ffd98a", luzInterna)} />
    <path d="M-40 -190 L-90 -140 M60 -190 L20 -140" stroke="#fff" strokeOpacity={0.25} strokeWidth={8} />
    <rect x={276} y={-112} width={14} height={22} rx={4} fill="#ffe7a8" opacity={0.5 + farol * 0.5} />
    <rect x={-286} y={-108} width={12} height={20} rx={3} fill="#ff3b30" /><circle cx={-286} cy={-98} r={30} fill="#ff3b30" opacity={0.25} />
    {[-170, 175].map((cx) => <g key={cx} transform={`translate(${cx} -40) rotate(${giro})`}>
      <circle r={46} fill="#111" /><circle r={24} fill="#b9b2a8" />
      {[0, 60, 120].map((a) => <rect key={a} x={-2} y={-22} width={4} height={44} fill="#555" transform={`rotate(${a})`} />)}
    </g>)}
  </g>
);

const CarroCima: React.FC<{ x: number; y: number; ang: number; s?: number }> = ({ x, y, ang, s = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${ang}) scale(${s})`}>
    <path d="M-40 -100 L40 -100 L200 -480 L-200 -480Z" fill="url(#feixeCima)" />
    <rect x={-64} y={-112} width={128} height={224} rx={36} fill="#6e2a2a" stroke="#2a0e0e" strokeWidth={4} />
    <path d="M-50 -50 L50 -50 L42 -10 L-42 -10Z" fill="#1a2236" /><rect x={-46} y={-10} width={92} height={80} rx={10} fill="#5a2020" />
    <path d="M-42 70 L42 70 L50 92 L-50 92Z" fill="#1a2236" />
    <rect x={-54} y={-110} width={22} height={10} rx={3} fill="#ffe7a8" /><rect x={32} y={-110} width={22} height={10} rx={3} fill="#ffe7a8" />
    <rect x={-54} y={102} width={22} height={8} fill="#ff3b30" /><rect x={32} y={102} width={22} height={8} fill="#ff3b30" />
  </g>
);

const Estrada: React.FC<{ d: string }> = ({ d }) => (<g fill="none" strokeLinecap="round">
  <path d={d} stroke="#cfc6b8" strokeWidth={128} /><path d={d} stroke="#2e2c33" strokeWidth={116} />
  <path d={d} stroke="#f2c14e" strokeWidth={6} strokeDasharray="30 26" />
</g>);

// rua de lado, andando (desl = quanto o mundo andou)
const Rua: React.FC<{ t: number; desl: number }> = ({ t, desl }) => (<g>
  <CeuNoite t={t} />
  <g fill="#161424">{Array.from({ length: 14 }, (_, i) => {
    const x = ((i * 160 - desl * 0.3) % 2240 + 2240) % 2240 - 300, h = 200 + rng(i + 40) * 420;
    return <g key={i}><rect x={x} y={1100 - h} width={150} height={h} />
      {Array.from({ length: 6 }, (_, j) => rng(i * 7 + j) > 0.5 ? <rect key={j} x={x + 20 + (j % 2) * 60} y={1100 - h + 30 + Math.floor(j / 2) * 70} width={30} height={40} fill="#ffcf7a" opacity={0.5} /> : null)}</g>;
  })}</g>
  <rect y={1100} width={W} height={H - 1100} fill="#1c1a20" /><rect y={1100} width={W} height={10} fill="#3a3640" />
  {Array.from({ length: 8 }, (_, i) => { const x = ((i * 300 - desl) % 2400 + 2400) % 2400 - 300; return <rect key={i} x={x} y={1250} width={150} height={10} fill="#f2c14e" opacity={0.8} />; })}
  {Array.from({ length: 4 }, (_, i) => {
    const x = ((i * 700 - desl * 1.4) % 2800 + 2800) % 2800 - 300;
    return <g key={`p${i}`}><rect x={x} y={480} width={12} height={620} fill="#0c0a10" /><path d={`M${x + 6} 490 L${x - 190} 1140 L${x + 200} 1140Z`} fill="url(#cone)" /><circle cx={x + 6} cy={490} r={16} fill="#ffcf7a" /></g>;
  })}
</g>);

// dentro do carro, de perfil: ele no banco do motorista
const Interior: React.FC<{ t: number; g: number; beber?: number; cantar?: boolean }> = ({ t, g, beber = 0, cantar }) => (<g>
  <rect x={-200} y={-200} width={W + 400} height={H + 400} fill="#0d0a0c" />
  <defs><clipPath id="janela"><path d="M90 420 Q100 360 170 350 L960 330 Q1000 330 1000 380 L1000 1150 L90 1150Z" /></clipPath></defs>
  <g clipPath="url(#janela)">
    <CeuNoite t={t} />
    {Array.from({ length: 16 }, (_, i) => { const x = ((rng(i + 90) * 1400 - t * 260) % 1400 + 1400) % 1400 - 160; return <circle key={i} cx={x} cy={650 + rng(i + 91) * 420} r={30 + rng(i + 92) * 50} fill={i % 3 ? "#ffb45a" : "#7aa0ff"} opacity={0.4} filter="url(#bokeh)" />; })}
    <Chuva t={t} k={0.8} />
  </g>
  <path d="M90 420 Q100 360 170 350 L960 330 Q1000 330 1000 380 L1000 1150 L90 1150Z" fill="none" stroke="#1c1418" strokeWidth={30} />
  <path d="M-100 1250 Q540 1130 1180 1250 L1180 2100 L-100 2100Z" fill="#1a1216" />
  <path d="M-100 1250 Q540 1130 1180 1250" stroke="#ffb45a" strokeOpacity={0.35 + g * 0.3} strokeWidth={4} fill="none" />
  <g transform="translate(620 1300)"><rect width={300} height={90} rx={10} fill="#2a1d18" /><rect x={14} y={14} width={272} height={40} rx={6} fill="#ffcf7a" opacity={0.6 + g * 0.4} />
    {Array.from({ length: 14 }, (_, i) => <rect key={i} x={24 + i * 18} y={20} width={2} height={i % 2 ? 14 : 24} fill="#5a3a20" />)}
    <rect x={40 + (Math.sin(t * 1.3) * 0.5 + 0.5) * 220} y={16} width={4} height={36} fill="#b3261e" /></g>
  <ellipse cx={780} cy={1110} rx={70} ry={250} fill="none" stroke="#241a1e" strokeWidth={30} />
  <g fill="#120c10">
    <path d="M220 1500 Q230 1060 330 990 L520 975 Q600 1010 620 1180 L640 1500Z" />
    <g transform={`rotate(${cantar ? -14 - g * 8 : -beber * 0.3} 470 960)`}>
      <rect x={430} y={880} width={70} height={110} /><circle cx={470} cy={830} r={82} /><path d="M545 805 L582 848 L545 862Z" />
      {cantar && <ellipse cx={550} cy={892} rx={12} ry={12 + g * 12} fill="#4a2a2a" />}
    </g>
    {cantar
      ? <path d="M540 990 L720 1060 L760 1040 L770 1070 L720 1095 L520 1030Z" />
      : <g transform={`rotate(${-beber} 560 1010)`}>
        <path d="M540 990 L700 1120 L680 1150 L520 1030Z" />
        <g transform="translate(700 1135) rotate(-30)"><rect x={-18} y={-90} width={36} height={110} rx={8} fill="#2f5a3a" /><rect x={-8} y={-130} width={16} height={44} fill="#2f5a3a" /><rect x={-12} y={-60} width={24} height={34} fill="#e8d6b0" opacity={0.7} /></g>
      </g>}
  </g>
  {cantar && Array.from({ length: 7 }, (_, i) => {
    const a = (t * 0.8 + i / 7) % 1;
    return <text key={i} x={560 + a * 330 + Math.sin(a * 9 + i) * 40} y={880 - a * 520} fontSize={60 + (i % 3) * 18} fill="#ffe7b0" opacity={Math.sin(a * Math.PI)} filter="url(#brilho)">{i % 2 ? "♪" : "♫"}</text>;
  })}
</g>);

const V0ParaBrisa: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => {
  const rev = ir(lt, 0.05, 0.8, 0, 1, Easing.linear);
  return (<g>
    <CeuNoite t={t} />
    {Array.from({ length: 22 }, (_, i) => <circle key={i} cx={rng(i + 120) * W} cy={500 + rng(i + 121) * 900} r={40 + rng(i + 122) * 90} fill={i % 3 ? "#ffb45a" : "#ff5a6a"} opacity={0.35} filter="url(#bokeh)" />)}
    <rect width={W} height={H} fill="#c8c0d0" opacity={0.12} />
    <Chuva t={t} k={1} />
    <defs><clipPath id="dedo"><rect x={140} y={500} width={rev * 800} height={400} /></clipPath></defs>
    <text x={540} y={800} textAnchor="middle" fontFamily="Segoe Script" fontSize={170} fill="#f4ecff" opacity={0.75} clipPath="url(#dedo)" filter="url(#brilho)">Atalhos</text>
    <text x={540} y={600} textAnchor="middle" fontFamily="Georgia" fontStyle="italic" fontSize={60} fill="#fff1cf" opacity={ir(lt, 0.3, 0.7, 0, 0.9)}>Agepê</text>
    <path d="M-100 1500 Q540 1380 1180 1500 L1180 2100 L-100 2100Z" fill="#120c10" />
    <text x={540} y={1440} textAnchor="middle" fontFamily="Courier New" fontWeight="bold" fontSize={70} fill="#ffb45a" opacity={0.7 + g * 0.3} filter="url(#brilho)">00:47</text>
  </g>);
};

const V1Sozinho: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => (
  <g transform={`translate(560 1100) scale(${1 + lt * 0.06}) translate(-560 -1100)`}>
    <Rua t={t} desl={0} />
    <rect x={372} y={300} width={16} height={800} fill="#0c0a10" /><path d="M380 320 L460 300 L470 320" stroke="#0c0a10" strokeWidth={14} fill="none" />
    <path d="M465 330 L150 1180 L860 1180Z" fill="url(#cone)" opacity={0.9 + g * 0.1} /><circle cx={465} cy={330} r={20} fill="#ffe0a0" />
    <CarroLado x={560} y={1215} s={1.2} />
    <ellipse cx={560} cy={1240} rx={420} ry={40} fill="#ffcf7a" opacity={0.12} />
    <Chuva t={t} k={1} />
  </g>
);

const V3BancoVazio: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => {
  const balanco = 22 * Math.sin(lt * 4.2) * Math.exp(-lt * 0.5) + 5 * Math.sin(t * 2.3);
  const luz = ((lt * 0.8) % 1) * 2000 - 600;
  return (<g>
    <rect x={-200} y={-200} width={W + 400} height={H + 400} fill="#0d0a0c" />
    <defs><clipPath id="parabrisa"><path d="M40 260 L1040 260 L980 880 L100 880Z" /></clipPath></defs>
    <g clipPath="url(#parabrisa)"><CeuNoite t={t} />
      {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={rng(i + 140) * W} cy={600 + rng(i + 141) * 280} r={30 + rng(i + 142) * 40} fill="#ffb45a" opacity={0.4} filter="url(#bokeh)" />)}
      <Chuva t={t} k={0.9} /></g>
    <path d="M40 260 L1040 260 L980 880 L100 880Z" fill="none" stroke="#1c1418" strokeWidth={26} />
    {/* banco do passageiro vazio */}
    <path d="M600 1000 Q600 900 700 890 L900 890 Q980 900 980 1000 L1000 1520 L580 1520Z" fill="#4a3a36" />
    <rect x={690} y={790} width={200} height={110} rx={40} fill="#4a3a36" />
    <path d="M560 1520 L1040 1520 L1060 1760 L540 1760Z" fill="#3a2c28" />
    <path d={`M${luz} 700 L${luz + 260} 700 L${luz + 60} 1800 L${luz - 200} 1800Z`} fill="#ffcf7a" opacity={0.18} />
    {/* motorista de costas */}
    <g fill="#120c10"><circle cx={260} cy={950} r={120} /><path d="M40 1800 Q60 1140 260 1080 Q460 1140 480 1800Z" /></g>
    {/* retrovisor com a foto balançando */}
    <rect x={400} y={280} width={280} height={80} rx={14} fill="#1c1418" /><rect x={416} y={292} width={248} height={56} rx={8} fill="#3a3550" />
    <g transform={`rotate(${balanco} 540 360)`}>
      <path d="M540 360 L540 520" stroke="#c9a24a" strokeWidth={3} />
      <rect x={470} y={520} width={140} height={168} fill="#f7f0e0" /><rect x={480} y={530} width={120} height={118} fill="#d99a72" />
      <g fill="#4a2c22"><circle cx={522} cy={575} r={13} /><circle cx={560} cy={572} r={13} /><path d="M500 648q22-60 44 0zM538 648q22-64 44 0z" /></g>
    </g>
  </g>);
};

const V4Arranca: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => {
  const desl = 900 * lt * lt, cx = ir(lt, 0.15, 0.95, 520, 640, Easing.in(Easing.quad));
  const farol = lt < 0.08 ? 0 : lt < 0.16 ? (Math.floor(lt * 60) % 2) : 1;
  return (<g>
    <Rua t={t} desl={desl} />
    <path d={`M${cx - 330} 1110 L${cx - 330 - 500 * lt} 1115 L${cx - 330} 1120Z`} fill="#ff3b30" opacity={0.6} filter="url(#brilho)" />
    <CarroLado x={cx} y={1215} s={1.2} farol={farol} giro={desl * 0.8} />
  </g>);
};

// coração de estradas visto de cima, com o carro andando
const V5Mapa: React.FC<{ t: number; lt: number; g: number; fase: number }> = ({ t, lt, g, fase }) => {
  const tt = fase === 1 ? lt : 1.36 + lt, u = cl(tt / 2.3), s = Math.PI + u * Math.PI * 1.9;
  const [x, y] = coracao(s), [x2, y2] = coracao(s + 0.01), ang = (Math.atan2(x2 - x, -(y2 - y)) * 180) / Math.PI;
  const z = fase === 1 ? ir(lt, 0, 1.36, 1.9, 1.25) : ir(lt, 0, 0.9, 1.15, 0.78), mira = fase === 1 ? 0.35 : 0.85;
  const fx = x + (540 - x) * mira, fy = y + (860 - y) * mira, [tx, ty] = coracao(Math.PI);
  return (<g transform={`translate(540 940) scale(${z}) translate(${-fx} ${-fy})`}>
    <rect x={-1200} y={-1200} width={W + 2400} height={H + 2400} fill="#1d2a22" />
    <rect x={-1200} y={-1200} width={W + 2400} height={H + 2400} filter="url(#cascalho)" opacity={0.35} />
    {Array.from({ length: 70 }, (_, i) => <circle key={i} cx={-500 + rng(i + 200) * 2100} cy={-300 + rng(i + 201) * 2400} r={4 + rng(i + 202) * 6} fill="#ffcf7a" opacity={0.3 + 0.5 * Math.abs(Math.sin(t * 3 + i))} />)}
    <defs><mask id="ruas"><rect x={-1200} y={-1200} width={W + 2400} height={H + 2400} fill="#000" />
      <path d={pathCoracao} stroke="#fff" strokeWidth={150} fill="none" pathLength={1} strokeDasharray={`${fase === 1 ? ir(lt, 0, 1.2, 0.05, 1.02) : 1.02} 2`} />
      <rect x={470} y={ty} width={140} height={1400} fill="#fff" />
      {ATALHOS.map((a, i) => <path key={i} d={a.d} stroke="#fff" strokeWidth={150} fill="none" pathLength={1} strokeDasharray={`${ir(tt, 0.15 + i * 0.2, 0.45 + i * 0.2, 0, 1.05)} 2`} />)}
    </mask></defs>
    <g mask="url(#ruas)">
      <Estrada d={`M540 3000 L540 ${ty}`} />
      {ATALHOS.map((a, i) => <Estrada key={i} d={a.d} />)}
      <Estrada d={pathCoracao} />
      {ATALHOS.map((a, i) => <circle key={i} cx={a.ex} cy={a.ey} r={34} fill="#b3261e" stroke="#fff1cf" strokeWidth={6} />)}
    </g>
    {fase === 2 && <path d={pathCoracao} stroke="#ff4f6b" strokeWidth={22} fill="none" pathLength={1} strokeDasharray={`${ir(lt, 0, 0.8, 0, 1.02)} 2`} filter="url(#brilho)" opacity={0.85} />}
    <CarroCima x={x} y={y} ang={ang} s={0.55} />
  </g>);
};

const V8Caderno: React.FC<{ t: number; lt: number; g: number }> = ({ lt, g }) => {
  const rev = ir(lt, 0.05, 1.2, 0, 1, Easing.linear), w1 = cl(rev * 2) * 600, w2 = cl(rev * 2 - 1) * 600;
  const px = -300 + (rev < 0.5 ? w1 : w2), py = rev < 0.5 ? -150 : 10;
  return (<g>
    <rect x={-200} y={-200} width={W + 400} height={H + 400} fill="#140e0c" />
    <circle cx={540} cy={860} r={760} fill="url(#halo)" opacity={0.3 + g * 0.1} />
    <g transform="translate(540 880) rotate(-5)">
      <rect x={-390} y={-310} width={780} height={620} fill="#000" opacity={0.4} transform="translate(14 18)" />
      <rect x={-390} y={-310} width={780} height={620} fill="#f3e8cf" />
      {Array.from({ length: 10 }, (_, k) => <path key={k} d={`M-370 ${-230 + k * 55}H370`} stroke="#9fb3c8" strokeOpacity={0.6} strokeWidth={2} />)}
      <path d="M-310 -310V310" stroke="#d9776a" strokeWidth={3} />
      <defs><clipPath id="linha1"><rect x={-310} y={-260} width={w1} height={150} /></clipPath><clipPath id="linha2"><rect x={-310} y={-100} width={w2} height={150} /></clipPath></defs>
      <text x={-290} y={-130} fontFamily="Segoe Script" fontSize={66} fill="#2a3a6a" clipPath="url(#linha1)">Volta pra mim,</text>
      <text x={-290} y={30} fontFamily="Segoe Script" fontSize={66} fill="#2a3a6a" clipPath="url(#linha2)">meu amor…</text>
      <circle cx={180} cy={190} r={26} fill="#7a90b0" opacity={0.35} />
      <g transform={`translate(${px} ${py}) rotate(35)`}><rect x={-10} y={-260} width={20} height={250} rx={6} fill="#1c1418" /><path d="M-10 -10 L10 -10 L0 22Z" fill="#c9a24a" /></g>
    </g>
    <path d="M-200 1650 Q540 1330 1280 1650" stroke="#1c1418" strokeWidth={90} fill="none" />
  </g>);
};

const V9Folhas: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt }) => {
  const desl = 900 * lt + 600;
  return (<g>
    <Rua t={t} desl={desl} />
    <circle cx={780} cy={420} r={90} fill="#fff1cf" /><circle cx={780} cy={420} r={260} fill="url(#halo)" opacity={0.4} />
    <CarroLado x={540} y={1215} s={1.2} farol={1} giro={desl} />
    {Array.from({ length: 12 }, (_, i) => {
      const a = (lt * 1.2 + i / 12) % 1, x = 560 - a * 820, y = 1010 - a * 520 + Math.sin(a * 8 + i) * 50;
      return <g key={i} transform={`translate(${x} ${y}) rotate(${a * 540 + i * 40})`} opacity={1 - a * 0.6}>
        <rect x={-36} y={-46} width={72} height={92} fill="#f3e8cf" />
        {[0, 1, 2, 3].map((k) => <path key={k} d={`M-26 ${-28 + k * 18}H26`} stroke="#2a3a6a" strokeOpacity={0.5} strokeWidth={2} />)}
      </g>;
    })}
  </g>);
};

const V10Lua: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => {
  const rot = ir(lt, 0.55, 1.05, 0, 180, Easing.bezier(0.6, 0, 0.2, 1));
  return (<g>
    <CeuNoite t={t} />
    <circle cx={460} cy={660} r={9 + g * 4} fill="#fff6e0" filter="url(#brilho)" /><circle cx={620} cy={660} r={9 + g * 4} fill="#fff6e0" filter="url(#brilho)" />
    <g transform={`translate(540 860) rotate(${rot}) scale(${1 + lt * 0.06})`}>
      <circle r={460} fill="url(#halo)" opacity={0.45} />
      <mask id="crescente"><circle r={260} fill="#fff" /><circle cx={0} cy={-80} r={250} fill="#000" /></mask>
      <circle r={260} fill="#fff1cf" mask="url(#crescente)" />
    </g>
    <Nuvens t={t * 3} escuro={0.75} n={6} />
  </g>);
};

const V11Outdoor: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt }) => {
  const f = Math.floor(t * 30), letras = "SORRIA".split("");
  const apaga = ir(lt, 0.2, 0.9, 1, 0.25);
  return (<g>
    <Rua t={t} desl={300} />
    <rect x={290} y={900} width={20} height={200} fill="#0c0a10" /><rect x={770} y={900} width={20} height={200} fill="#0c0a10" />
    <rect x={120} y={460} width={840} height={460} fill={mix("#3a3430", "#efe2c2", apaga)} stroke="#2a201c" strokeWidth={14} />
    {[260, 540, 820].map((x, i) => <g key={x}><path d={`M${x} 430 L${x - 160} 920 L${x + 160} 920Z`} fill="url(#cone)" opacity={lt < 0.3 + i * 0.2 ? 1 : rng(f + i) > 0.6 ? 0.8 : 0} /><rect x={x - 30} y={410} width={60} height={22} fill="#2a201c" /></g>)}
    {letras.map((c, i) => {
      const fora = lt > 0.25 + i * 0.1, op = fora ? (rng(f * 3 + i) > 0.82 ? 0.7 : 0.08) : 1;
      return <text key={i} x={210 + i * 132} y={760} fontFamily="Georgia" fontWeight="bold" fontSize={170} fill="#b3261e" opacity={op} textAnchor="middle">{c}</text>;
    })}
    <text x={540} y={860} textAnchor="middle" fontFamily="Georgia" fontStyle="italic" fontSize={40} fill="#5a3a2a" opacity={apaga}>o mundo está sorrindo pra você</text>
    <Chuva t={t} k={1} />
  </g>);
};

const V12Traseira: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => (<g>
  <CeuNoite t={t} />
  <rect y={880} width={W} height={H - 880} fill="#121016" />
  <path d="M500 880 L580 880 L1500 1920 L-420 1920Z" fill="#1c1a20" />
  {Array.from({ length: 6 }, (_, i) => { const z = ((i + lt * 2) % 6) / 6, y = 880 + z * z * 1040; return <rect key={i} x={540 - (3 + z * 14)} y={y} width={6 + z * 28} height={8 + z * 90} fill="#f2c14e" opacity={0.8} />; })}
  {[-1, 1].map((l) => Array.from({ length: 5 }, (_, i) => { const z = ((i + lt * 1.2) % 5) / 5, x = 540 + l * (60 + z * z * 1300), y = 880 + z * z * 1040; return <g key={`${l}${i}`}><rect x={x - 2 - z * 6} y={y - 60 - z * 700} width={4 + z * 12} height={60 + z * 700} fill="#0c0a10" /><circle cx={x} cy={y - 60 - z * 700} r={6 + z * 20} fill="#ffcf7a" filter="url(#brilho)" /></g>; }))}
  <g transform="translate(540 1010)">
    <ellipse cx={0} cy={6} rx={220} ry={20} fill="#000" opacity={0.5} />
    <rect x={-190} y={-160} width={380} height={160} rx={30} fill="#6e2a2a" stroke="#2a0e0e" strokeWidth={4} />
    <path d="M-130 -160 L-100 -240 L100 -240 L130 -160Z" fill="#1a2236" stroke="#2a0e0e" strokeWidth={4} />
    <rect x={-60} y={-70} width={120} height={36} fill="#efe2c2" /><text x={0} y={-43} textAnchor="middle" fontFamily="Courier New" fontWeight="bold" fontSize={26} fill="#2a1a10">ATALHO</text>
    {[-150, 150].map((x) => <g key={x}><rect x={x - 30} y={-130} width={60} height={30} rx={6} fill="#ff3b30" /><circle cx={x} cy={-115} r={60 + g * 30} fill="#ff3b30" opacity={0.25} filter="url(#brilho)" /></g>)}
    <rect x={-170} y={0} width={60} height={30} fill="#111" /><rect x={110} y={0} width={60} height={30} fill="#111" />
  </g>
  <rect y={820} width={W} height={160} fill="#c8c0d0" opacity={0.12} filter="url(#bokeh)" />
  <Chuva t={t} k={1} />
</g>);

const V13Desce: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => (<g>
  <Ceu chuva={0.5} noite={0.85} /><Nuvens t={t} escuro={0.5} />
  <Plataforma t={t} chuva={0.4} g={g} />
  <CarroLado x={800} y={1290} s={1.1} luzInterna={1} />
  <path d="M760 1080 L560 1300 L960 1300Z" fill="#ffd98a" opacity={0.18} />
  <Pessoa x={ir(lt, 0, 0.95, 640, 430, Easing.linear)} y={1300} s={2.3} />
</g>);

const V14Escada: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => {
  const k = ir(lt, 0, 1.37, 0, 6, Easing.linear);
  return (<g>
    <CeuNoite t={t} sonho={1} /><Sol x={540} y={420} k={0.9} g={g} /><Nuvens t={t} escuro={0} n={9} />
    {Array.from({ length: 13 }, (_, i) => { const y = 1760 - i * 95, w = 760 - i * 46; return <g key={i}><rect x={540 - w / 2} y={y} width={w} height={95} fill={mix("#f3e2c8", "#ffd0dc", i / 12)} opacity={1 - i * 0.05} /><rect x={540 - w / 2} y={y} width={w} height={10} fill="#fff6e8" /></g>; })}
    <rect x={0} y={480} width={W} height={260} fill="#fff6f0" opacity={0.55} filter="url(#bokeh)" />
    <Pessoa x={540} y={1840 - k * 95} s={2.4 - k * 0.2} />
    {lt > 0.25 && <Bilhete x={480} y={ir(lt, 0.3, 0.95, -200, 380, Easing.bezier(0.3, 1.4, 0.5, 1))} r={ir(lt, 0.3, 0.95, -50, -6)} />}
  </g>);
};

const V15Ilusao: React.FC<{ t: number; lt: number; g: number }> = ({ t, lt, g }) => {
  const some = ir(lt, 0.45, 1.3, 1, 0), mao = ir(lt, 0, 0.7, 0, 1);
  return (<g>
    <CeuNoite t={t} sonho={1} /><Sol x={600} y={760} k={1} g={g} /><Nuvens t={t} escuro={0} n={9} />
    <g transform="translate(620 880)">
      <g opacity={some} filter="url(#brilho)" fill="#fff4e0">
        <circle cx={0} cy={-260} r={52} /><path d="M0 -210 C-60 -200 -70 -100 -60 0 L-170 280 L170 280 L60 0 C70 -100 60 -200 0 -210Z" />
        <path d="M-20 -170 Q-120 -60 -200 -20" stroke="#fff4e0" strokeWidth={22} fill="none" strokeLinecap="round" />
      </g>
      {Array.from({ length: 90 }, (_, i) => {
        const yy = -300 + rng(i + 300) * 580, larg = 50 + ((yy + 210) / 490) * 120, xx = (rng(i + 301) - 0.5) * 2 * larg;
        const d = Math.max(0, lt - 0.45 - rng(i + 302) * 0.3), sobe = d * (160 + rng(i + 303) * 260);
        return d > 0 ? <circle key={i} cx={xx + sobe * (0.4 + rng(i + 304) * 0.6)} cy={yy - sobe} r={3 + rng(i + 305) * 6} fill="#fff4e0" opacity={cl(1 - d * 0.7)} /> : null;
      })}
    </g>
    <path d={`M-60 1500 Q${120 + mao * 100} ${1250 - mao * 120} ${240 + mao * 170} ${1110 - mao * 140}`} stroke="#120c10" strokeWidth={70} fill="none" strokeLinecap="round" />
    <circle cx={250 + mao * 170} cy={1100 - mao * 140} r={46} fill="#120c10" />
    {lt > 0.9 && <Polaroide x={540} y={ir(lt, 0.95, 1.5, -300, 1000, Easing.bezier(0.3, 1.3, 0.5, 1))} r={ir(lt, 0.95, 1.5, 30, 7)} s={0.85} />}
  </g>);
};

// ---------- Claude ----------
const Asterisco: React.FC<{ s: number; giro: number }> = ({ s, giro }) => (
  <g transform={`scale(${s}) rotate(${giro})`} fill="#D97757">
    {Array.from({ length: 12 }, (_, i) => <path key={i} d="M-7 0 L0 -50 L7 0Z" transform={`rotate(${i * 30}) scale(1 ${i % 2 ? 0.75 : 1})`} />)}
    <circle r={14} />
  </g>
);
const Telegrama: React.FC<{ t: number }> = ({ t }) => {
  const lt = t - 8.2, frase = "Editado pelo Claude Code?", n = Math.floor(cl((lt - 0.35) / 1.1) * frase.length);
  const op = ir(lt, 0, 0.2, 0, 1) * ir(lt, 2.25, 2.5, 1, 0), y = ir(lt, 0, 0.4, 260, 0, Easing.bezier(0.3, 1.5, 0.5, 1));
  return (<g opacity={op} transform={`translate(540 ${470 + y}) rotate(-3) scale(0.72)`}>
    <rect x={-410} y={-200} width={820} height={400} fill="#efe2c2" stroke="#8a6a3a" strokeWidth={4} />
    <rect x={-390} y={-180} width={780} height={360} fill="none" stroke="#8a6a3a" strokeWidth={1.5} strokeDasharray="10 6" />
    <text x={-360} y={-120} fontFamily="Georgia" fontWeight="bold" fontSize={40} letterSpacing={14} fill="#7a3e1c">TELEGRAMA</text>
    <g transform="translate(-300 20)"><Asterisco s={1.3} giro={lt * 40} /></g>
    <text x={-210} y={36} fontFamily="Courier New" fontWeight="bold" fontSize={46} fill="#2a1a10">{frase.slice(0, 13)}</text>
    <text x={-210} y={96} fontFamily="Courier New" fontWeight="bold" fontSize={46} fill="#2a1a10">{n > 13 ? frase.slice(13, n) : ""}{Math.floor(lt * 3) % 2 ? "▌" : ""}</text>
    {/* carimbo batendo */}
    <g opacity={ir(lt, 0.05, 0.12, 0, 0.85)} transform={`translate(280 -110) rotate(14) scale(${ir(lt, 0.05, 0.2, 2.2, 1)})`}>
      <circle r={78} fill="none" stroke="#b3261e" strokeWidth={7} /><circle r={62} fill="none" stroke="#b3261e" strokeWidth={2} />
      <text y={-8} textAnchor="middle" fontFamily="Georgia" fontWeight="bold" fontSize={22} fill="#b3261e">CLAUDE</text>
      <text y={22} textAnchor="middle" fontFamily="Georgia" fontWeight="bold" fontSize={22} fill="#b3261e">CODE</text>
    </g>
  </g>);
};

const Frase: React.FC<{ t: number }> = ({ t }) => {
  const lt = t - 10.7, op = ir(lt, 0, 0.35, 0, 1) * ir(lt, 2.2, 2.5, 1, 0);
  const linhas = ["É…", "você não devia", "acreditar em tudo", "que você vê."];
  return (<g opacity={op} filter="url(#miragem)"><ellipse cx={540} cy={480} rx={520} ry={240} fill="#1e0f08" opacity={0.45} filter="url(#desfoca)" />
    {linhas.map((l, i) => <text key={i} x={540} y={380 + i * 96} textAnchor="middle" fontFamily="Georgia" fontStyle="italic" fontSize={i ? 76 : 100}
      fill="#fff6e2" opacity={ir(lt, i * 0.35, i * 0.35 + 0.4, 0, 1)} style={{ paintOrder: "stroke" }} stroke="#3a1d0c" strokeWidth={6}>{l}</text>)}
  </g>);
};

// bonequinho pixel do Claude (12 x 7)
const PX = ["..########..", "############", "##.######.##", "############", "..########..", ".a.b....b.a.", ".a.b....b.a."];
const Boneco: React.FC<{ passo: number }> = ({ passo }) => (
  <g>{PX.flatMap((linha, r) => [...linha].map((c, k) => {
    if (c === ".") return null;
    if ((c === "a" && passo) || (c === "b" && !passo)) return null;
    const cor = r === 2 && (k === 2 || k === 9) ? "#1a1a1a" : "#D97757";
    return <rect key={`${r}-${k}`} x={k * 16} y={r * 16} width={16} height={16} fill={r === 2 && (k === 2 || k === 9) ? cor : "#D97757"} />;
  }))}
  <rect x={48} y={32} width={16} height={16} fill="#1a1a1a" /><rect x={128} y={32} width={16} height={16} fill="#1a1a1a" /></g>
);
const LinkNaBio: React.FC<{ t: number; g: number }> = ({ t, g }) => {
  const lt = t - 14.1, x = ir(lt, 0, 1.2, -300, 600, Easing.bezier(0.25, 0.8, 0.4, 1)), andando = lt < 1.2;
  const op = ir(lt, 2.0, 2.3, 1, 0), pulo = andando ? Math.abs(Math.sin(lt * 14)) * 10 : g * 18;
  const balanco = andando ? Math.sin(lt * 9) * 6 : Math.sin(lt * 5) * 3 * Math.exp(-(lt - 1.2));
  return (<g opacity={op}>
    <path d={`M${x - 300} 1110 Q${x - 150} ${1150 + (andando ? 0 : 20)} ${x} ${1110 - pulo}`} stroke="#5a3a22" strokeWidth={5} fill="none" />
    <g transform={`translate(${x - 560} 1040) scale(1.35) rotate(${balanco} 170 60)`}>
      <rect x={0} y={0} width={340} height={124} rx={8} fill="#8a5a34" stroke="#4a2e18" strokeWidth={6} />
      <path d="M10 40H330M10 84H330" stroke="#6a4224" strokeWidth={2} />
      <text x={170} y={82} textAnchor="middle" fontFamily="Georgia" fontWeight="bold" fontSize={52} fill="#fff1cf">LINK NA BIO</text>
    </g>
    <g transform={`translate(${x - 20} ${1040 - pulo}) scale(1.5)`}><Boneco passo={Math.floor(lt * 8) % 2} /></g>
  </g>);
};

// ---------- letra ----------
const Letra: React.FC<{ t: number }> = ({ t }) => {
  const i = VERSOS.findIndex((v, j) => t >= v[0][0] - 0.1 && t < (VERSOS[j + 1]?.[0][0] ?? 19.6) - 0.1);
  if (i < 0) return null;
  const v = VERSOS[i], fim = (VERSOS[i + 1]?.[0][0] ?? 19.6) - 0.1, op = ir(t, fim - 0.25, fim, 1, 0);
  return (<div style={{ position: "absolute", left: 90, top: 1290, width: 900, textAlign: "center", opacity: op, transform: `scale(${1 + (B.grave[Math.round(t * FPS)] ?? 0) * 0.035})`, fontFamily: "Georgia", fontStyle: "italic", fontSize: 66, lineHeight: 1.12, color: "#fff4dc", textShadow: "0 4px 18px rgba(40,15,5,.85), 0 0 2px #3a1d0c" }}>
    {v.map(([ts, w, ouro], k) => {
      const a = ir(t, ts - 0.05, ts + 0.25, 0, 1);
      return <span key={k} style={{ display: "inline-block", margin: "0 12px", opacity: a, transform: `translateY(${(1 - a) * 24}px)`, filter: `blur(${(1 - a) * 8}px)`, color: ouro ? "#ffcf6a" : undefined }}>{w}</span>;
    })}
  </div>);
};

// ---------- composição ----------
export const Atalhos: React.FC = () => {
  const f = useCurrentFrame(), t = f / FPS, g = B.grave[f] ?? 0, p = B.pulso[f] ?? 0;
  const borda = CENAS.reduce((m, c) => Math.min(m, Math.abs(t - c)), 9);
  const onda = 70 * Math.exp(-((borda / 0.2) ** 2)) + p * 10;
  const cena = (i: number, el: React.ReactNode) => {
    const a = CENAS[i], b = CENAS[i + 1], zoomIn = i % 3 === 1, zoomOut = (i + 1) % 3 === 1;
    const op = (i === 0 ? 1 : zoomIn ? ir(t, a - 0.12, a + 0.12, 0, 1) : t >= a - 0.2 ? 1 : 0) * (i === N - 1 ? 1 : zoomOut ? ir(t, b - 0.12, b + 0.12, 1, 0) : t <= b + 0.2 ? 1 : 0);
    if (op <= 0) return null;
    const ent = i && t < a + 0.2 ? passagem(i, t - a, true) : "", sai = i < N - 1 && t > b - 0.2 ? passagem(i + 1, t - b, false) : "";
    return <g key={i} opacity={op} transform={`${sai} ${ent}`}>{el}</g>;
  };
  // câmera e borrão de movimento (pela velocidade da câmera e pela passagem)
  const ci = Math.max(0, CENAS.findIndex((c, j) => t >= c && t < CENAS[j + 1]));
  const [fx, fy] = FOCO[Math.min(ci, N - 1)], c0 = camera(t), c1 = camera(t - 1 / FPS);
  const bj = CENAS.reduce((m, c, j) => (Math.abs(t - c) < Math.abs(t - CENAS[m]) ? j : m), 0), pb = Math.exp(-(((t - CENAS[bj]) / 0.09) ** 2)) * (bj > 0 && bj < N ? 1 : 0);
  const bx = Math.min(16, Math.abs(c0.x - c1.x) * 0.35 + Math.abs(c0.r - c1.r) * 6 + (bj % 3 === 0 ? pb * 40 : pb * 6));
  const by = Math.min(16, Math.abs(c0.y - c1.y) * 0.35 + Math.abs(c0.s - c1.s) * 120 + (bj % 3 === 2 ? pb * 40 : pb * 6));
  const camT = `translate(${fx + c0.x} ${fy + c0.y}) rotate(${c0.r}) scale(${1.17 + c0.s}) translate(${-fx} ${-fy})`;
  const camLeve = `translate(540 900) rotate(${c0.r * 0.35}) scale(${1 + c0.s * 0.3}) translate(-540 -900)`;
  const lt = (i: number) => t - CENAS[i];
  return (
    <AbsoluteFill style={{ background: "#1a1210" }}>
      <Audio src={staticFile("agepe/atalhos.wav")} />
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", transform: `scale(${1.02 + g * 0.012})` }}>
        <defs>
          <radialGradient id="halo"><stop offset="0" stopColor="#fff3d0" /><stop offset=".35" stopColor="#ffd9a0" stopOpacity=".7" /><stop offset="1" stopColor="#ffd9a0" stopOpacity="0" /></radialGradient>
          <linearGradient id="reflexo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffd9a0" stopOpacity=".5" /><stop offset=".5" stopColor="#8fa0c0" stopOpacity=".2" /><stop offset="1" stopColor="#000" stopOpacity="0" /></linearGradient>
          <filter id="cascalho"><feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves={2} seed={3} /><feColorMatrix values="0 0 0 0 .3 0 0 0 0 .22 0 0 0 0 .15 0 0 0 .9 0" /></filter>
          <filter id="onda" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency={`${0.002 + 0.0005 * Math.sin(t)} ${0.011 + 0.002 * Math.cos(t * 0.7)}`} numOctaves={2} seed={Math.floor(t * 4)} />
            <feDisplacementMap in="SourceGraphic" scale={onda} xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <filter id="desfoca" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation={50} /></filter>
          <linearGradient id="feixe" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff1c0" stopOpacity=".75" /><stop offset="1" stopColor="#fff1c0" stopOpacity="0" /></linearGradient>
          <linearGradient id="feixeCima" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#fff1c0" stopOpacity=".7" /><stop offset="1" stopColor="#fff1c0" stopOpacity="0" /></linearGradient>
          <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffcf7a" stopOpacity=".5" /><stop offset="1" stopColor="#ffcf7a" stopOpacity=".04" /></linearGradient>
          <filter id="bokeh" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation={18} /></filter>
          <filter id="brilho" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation={10} result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          <filter id="borrao" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation={`${bx.toFixed(1)} ${by.toFixed(1)}`} /></filter>
          <filter id="miragem" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency={`0.004 ${0.03 + 0.01 * Math.sin(t * 3)}`} seed={Math.floor(t * 6)} />
            <feDisplacementMap in="SourceGraphic" scale={3 + p * 6} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <g filter="url(#borrao)"><g transform={camT}><g filter="url(#onda)">
          {cena(0, <V0ParaBrisa t={t} lt={lt(0)} g={g} />)}
          {cena(1, <V1Sozinho t={t} lt={lt(1)} g={g} />)}
          {cena(2, <Interior t={t} g={g} beber={ir(t, 2.35, 2.62, 0, 62) * ir(t, 3.0, 3.35, 1, 0.15)} />)}
          {cena(3, <V3BancoVazio t={t} lt={lt(3)} g={g} />)}
          {cena(4, <V4Arranca t={t} lt={lt(4)} g={g} />)}
          {cena(5, <V5Mapa t={t} lt={lt(5)} g={g} fase={1} />)}
          {cena(6, <V5Mapa t={t} lt={lt(6)} g={g} fase={2} />)}
          {cena(7, <Interior t={t} g={g} cantar />)}
          {cena(8, <V8Caderno t={t} lt={lt(8)} g={g} />)}
          {cena(9, <V9Folhas t={t} lt={lt(9)} g={g} />)}
          {cena(10, <V10Lua t={t} lt={lt(10)} g={g} />)}
          {cena(11, <V11Outdoor t={t} lt={lt(11)} g={g} />)}
          {cena(12, <V12Traseira t={t} lt={lt(12)} g={g} />)}
          {cena(13, <V13Desce t={t} lt={lt(13)} g={g} />)}
          {cena(14, <V14Escada t={t} lt={lt(14)} g={g} />)}
          {cena(15, <V15Ilusao t={t} lt={lt(15)} g={g} />)}
        </g></g></g>
        <g transform={camLeve}>
        {t > 8.2 && t < 10.8 && <Telegrama t={t} />}
        {t > 10.7 && t < 13.3 && <Frase t={t} />}
        {t > 14.1 && t < 16.5 && <LinkNaBio t={t} g={g} />}
        </g>
      </svg>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, transparent 60%, rgba(20,8,4,.55) 70%, rgba(20,8,4,.55) 76%, transparent 84%)" }} />
      <Letra t={t} />
      {/* luz vazando, vinheta, grão e tom de foto antiga */}
      <AbsoluteFill style={{ background: `radial-gradient(circle at 85% 12%, rgba(255,150,70,${0.18 + g * 0.3}), transparent 55%)`, mixBlendMode: "screen" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 50%, rgba(30,14,4,.85) 100%)" }} />
      <AbsoluteFill style={{ background: "#f0a060", opacity: 0.1, mixBlendMode: "overlay" }} />
      <AbsoluteFill style={{ background: "#fff4e0", opacity: p * 0.1 + ir(t, 19.2, 20, 0, 0.9) }} />
      <svg width={W} height={H} style={{ position: "absolute", mixBlendMode: "overlay", opacity: 0.45 }}>
        <filter id="grao"><feTurbulence type="fractalNoise" baseFrequency="0.85" seed={f % 9} /><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .45 0 0 0 0 .4 0 0 0 1 0" /></filter>
        <rect width={W} height={H} filter="url(#grao)" />
        {rng(f) > 0.7 && <path d={`M${rng(f + 1) * W} 0V${H}`} stroke="#fff6e0" strokeOpacity={0.35} strokeWidth={2} />}
      </svg>
    </AbsoluteFill>
  );
};
