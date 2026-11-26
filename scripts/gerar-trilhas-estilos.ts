// Trilhas temáticas de cada molde nos 4 climas (informativo, emocional, épico, suspense), escritas como
// partituras e tocadas pelo motor compor-trilha.ts. Grava em graficos/public/trilhas/<molde>/<clima>.wav e a
// partitura ao lado (<clima>.json), que serve de exemplo quando o Claude compõe uma música nova.
// Pixel art já tem as suas (graficos/public/pixel/trilhas).
//
// uso: node scripts/gerar-trilhas-estilos.ts [molde]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compor, type Camada, type Partitura } from "./compor-trilha.ts";

const PASTA = join(import.meta.dirname, "..", "graficos", "public", "trilhas");

const PROG: Record<string, [number, string][]> = {
  informativo: [[0, "M"], [7, "M"], [9, "m"], [5, "M"]],
  emocional: [[0, "m"], [8, "M"], [3, "M"], [10, "M"]],
  epico: [[0, "m"], [5, "m"], [8, "M"], [7, "M"]],
  suspense: [[0, "m"], [0, "m"], [1, "M"], [0, "m"]],
  ragtime: [[0, "M"], [9, "7"], [2, "7"], [7, "7"]],
};
type Clima = "informativo" | "emocional" | "epico" | "suspense";
const P = (bpm: number, camadas: Camada[], extra: Partial<Partitura> = {}): Omit<Partitura, "tom"> => ({ bpm, acordes: [], camadas, ...extra });

const ESTILOS: Record<string, { tom: number; eco: number; filtro?: string; climas: Record<Clima, Omit<Partitura, "tom">> }> = {
  "3d-explicativo": {
    tom: 50, eco: 0.3, // violão e marimba de documentário de natureza
    climas: {
      informativo: P(100, [["violao", "arpejo", "0.1.2.1.3.2.1.2.", 0.3, 12], ["marimba", "melodia", "4..3..2.....1...4..5..4.....3...", 0.22, 12], ["baixo_acustico", "baixo", "R.......5.......", 0.4], ["shaker", "perc", "x.x.x.x.x.x.x.x.", 0.12], ["bloco", "perc", "....x.......x...", 0.12]]),
      emocional: P(72, [["cordas", "pad", "", 0.35], ["violao", "arpejo", "0..1..2..3..2..1", 0.25], ["flauta", "melodia", "4-------3---2---", 0.2, 12], ["baixo_acustico", "baixo", "R-------........", 0.35]]),
      epico: P(90, [["cordas", "pad", "", 0.4], ["taiko", "perc", "x.....x.x...x...", 0.5], ["violao", "arpejo", "0123012301230123", 0.2], ["baixo_acustico", "baixo", "R.R.R.R.R.R.R.R.", 0.3], ["flauta", "melodia", "4---5---6---4---", 0.2, 12]]),
      suspense: P(70, [["cordas", "drone", "", 0.4], ["marimba", "melodia", "........4.......", 0.15, 12], ["tambor", "perc", "x..x............", 0.3]]),
    },
  },
  "apple-glass": {
    tom: 52, eco: 0.45, // eletrônico limpo, sinos de vidro
    climas: {
      informativo: P(96, [["pad", "pad", "", 0.35], ["vidro", "arpejo", "0..2..1..3..2...", 0.18, 24], ["sub", "baixo", "R.......R...5...", 0.35], ["bumbo", "perc", "x.......x.......", 0.25], ["tique", "perc", "....x.......x...", 0.1]]),
      emocional: P(70, [["pad", "pad", "", 0.45], ["eletrico", "melodia", "2---1---0-------", 0.25, 12], ["sub", "baixo", "R---------------", 0.3]]),
      epico: P(100, [["pad", "pad", "", 0.4], ["vidro", "arpejo", "0213021302130213", 0.15, 24], ["bumbo", "perc", "x...x...x...x...", 0.35], ["palma", "perc", "....x.......x...", 0.2], ["sub", "baixo", "R.R.R.R.R.R.R.R.", 0.3]]),
      suspense: P(70, [["pad", "drone", "", 0.4], ["vidro", "melodia", "..........4.....", 0.12, 24], ["bumbo", "perc", "x..x............", 0.3]]),
    },
  },
  "backroom-3d": {
    tom: 45, eco: 0.65, filtro: "lowpass=f=3500", // caixinha de música longe, drone de sala vazia
    climas: {
      informativo: P(80, [["caixinha", "arpejo", "0...2...1...3...", 0.2, 24], ["pad", "pad", "", 0.25], ["cordas", "drone", "", 0.2]]),
      emocional: P(66, [["caixinha", "melodia", "4---3---2---1---", 0.2, 24], ["cordas", "pad", "", 0.35]]),
      epico: P(84, [["metais", "drone", "", 0.35], ["taiko", "perc", "x.......x...x...", 0.45], ["cordas", "pad", "", 0.3], ["caixinha", "arpejo", "0.1.2.3.4.3.2.1.", 0.12, 24]]),
      suspense: P(60, [["metais", "drone", "", 0.4], ["caixinha", "melodia", "......4.........", 0.12, 25], ["tambor", "perc", "x..x............", 0.3]]),
    },
  },
  "cartoon-anos-30": {
    tom: 48, eco: 0.2, filtro: "highpass=f=200,lowpass=f=4500,acompressor=threshold=-18dB:ratio=3", // ragtime de rádio velho
    climas: {
      informativo: P(160, [["tuba", "baixo", "R.......5.......", 0.45], ["piano_velho", "acorde", "....x.......x...", 0.3], ["clarinete", "melodia", "4.5.6.4.3...2.3.", 0.22, 12], ["bloco", "perc", "x...x...x...x...", 0.1]], { acordes: PROG.ragtime, swing: 0.3 }),
      emocional: P(90, [["piano_velho", "arpejo", "0...1...2...1...", 0.3], ["clarinete", "melodia", "4-------3-------", 0.25, 12], ["tuba", "baixo", "R.......5.......", 0.3]], { swing: 0.25 }),
      epico: P(180, [["tuba", "baixo", "R...5...R...5...", 0.45], ["piano_velho", "acorde", "..x...x...x...x.", 0.3], ["clarinete", "melodia", "6.5.4.5.6...8...", 0.25, 12], ["caixa", "perc", "....x.......x...", 0.2], ["bumbo", "perc", "x.......x.......", 0.3]], { acordes: PROG.ragtime, swing: 0.3 }),
      suspense: P(100, [["tuba", "baixo", "R.....R.........", 0.35], ["piano_velho", "melodia", "........0.......", 0.2, 12], ["clarinete", "melodia", "........1--.....", 0.15, 12], ["bloco", "perc", "x...x...x...x...", 0.1]], { acordes: [[0, "dim"], [0, "dim"], [1, "M"], [0, "m"]] }),
    },
  },
  "documentario-dossie": {
    tom: 50, eco: 0.45, // noir: piano, contrabaixo, relógio
    climas: {
      informativo: P(92, [["piano", "arpejo", "0..2..1..2..3...", 0.25], ["baixo_acustico", "baixo", "R...5...R...5...", 0.35], ["vassoura", "perc", "x.x.x.x.x.x.x.x.", 0.08], ["tique", "perc", "x...x...x...x...", 0.08], ["cordas", "pad", "", 0.2]], { acordes: [[0, "m7"], [5, "m7"], [10, "M7"], [7, "7"]] }),
      emocional: P(70, [["piano", "melodia", "4---3---2-----1-", 0.3, 12], ["cordas", "pad", "", 0.35], ["baixo_acustico", "baixo", "R---------------", 0.3]]),
      epico: P(96, [["cordas", "pad", "", 0.4], ["tambor", "perc", "x.......x...x...", 0.4], ["piano", "arpejo", "0.1.2.0.1.2.0.1.", 0.2, 12], ["baixo_acustico", "baixo", "R.R.R.R.R.R.R.R.", 0.3]]),
      suspense: P(72, [["cordas", "drone", "", 0.35], ["tique", "perc", "x...x...x...x...", 0.15], ["piano", "melodia", "..........4.....", 0.15, 12], ["baixo_acustico", "baixo", "R...............", 0.25]]),
    },
  },
  "documentario-mapa-antigo": {
    tom: 50, eco: 0.5, // aventura: harpa, flauta, cordas, tambores de guerra
    climas: {
      informativo: P(96, [["harpa", "arpejo", "0.1.2.3.4.3.2.1.", 0.25], ["flauta", "melodia", "4...5...6---4---", 0.22, 12], ["cordas", "pad", "", 0.25], ["baixo_acustico", "baixo", "R.......5.......", 0.3], ["tambor", "perc", "x...............", 0.15]]),
      emocional: P(66, [["cordas", "pad", "", 0.45], ["flauta", "melodia", "4-------3---2---", 0.25, 12], ["harpa", "arpejo", "0...1...2...3...", 0.2]]),
      epico: P(92, [["cordas", "pad", "", 0.4], ["metais", "acorde", "x.......x...x...", 0.2], ["taiko", "perc", "x...x.x.x...x.x.", 0.45], ["baixo_acustico", "baixo", "R.R.R.R.R.R.R.R.", 0.3], ["flauta", "melodia", "4---5---6-5-4---", 0.2, 12]]),
      suspense: P(64, [["cordas", "drone", "", 0.4], ["harpa", "melodia", "........0.......", 0.12], ["taiko", "perc", "x..x............", 0.3]]),
    },
  },
  "intro-animada": {
    tom: 50, eco: 0.45, // trailer: metais graves, ostinato de cordas, taikos
    climas: {
      informativo: P(110, [["serra_arp", "arpejo", "0123012301230123", 0.15, 12], ["pad", "pad", "", 0.3], ["bumbo", "perc", "x.......x.x.....", 0.3], ["palma", "perc", "....x.......x...", 0.2], ["baixo_synth", "baixo", "R.R.R.R.R.R.R.R.", 0.3]]),
      emocional: P(70, [["cordas", "pad", "", 0.4], ["piano", "melodia", "4---3---2---0---", 0.25, 12], ["sub", "baixo", "R---------------", 0.3]]),
      epico: P(100, [["metais", "acorde", "x...............", 0.35], ["taiko", "perc", "x..x..x.x...x.x.", 0.5], ["cordas", "arpejo", "0101010101010101", 0.2, 12], ["baixo_synth", "baixo", "R.R.R.R.R.R.R.R.", 0.35]]),
      suspense: P(70, [["metais", "drone", "", 0.35], ["tambor", "perc", "x..x............", 0.35], ["serra_arp", "melodia", "............4...", 0.1, 24]]),
    },
  },
  "reels-dinamico": {
    tom: 49, eco: 0.25, // batida de trap/pop, 808
    climas: {
      informativo: P(140, [["808", "baixo", "R.....R...R.....", 0.5], ["chimbal", "perc", "x.x.x.x.x.x.x.x.", 0.12], ["palma", "perc", "........x.......", 0.3], ["bumbo", "perc", "x.........x.....", 0.35], ["eletrico", "melodia", "0.2.4.2.0...4.2.", 0.15, 12]], { acordes: PROG.emocional }),
      emocional: P(80, [["piano", "melodia", "4---3---2---1---", 0.3, 12], ["pad", "pad", "", 0.3], ["808", "baixo", "R---------------", 0.4], ["chimbal", "perc", "x...x...x...x...", 0.08]]),
      epico: P(150, [["808", "baixo", "R..R..R...R..R..", 0.5], ["chimbal", "perc", "xxxxx.x.xxxxx.x.", 0.12], ["palma", "perc", "....x.......x...", 0.35], ["bumbo", "perc", "x..x......x..x..", 0.4], ["serra_arp", "arpejo", "0.2.4.2.0.2.4.2.", 0.15, 12]]),
      suspense: P(70, [["pad", "drone", "", 0.35], ["808", "baixo", "R...............", 0.4], ["chimbal", "perc", "x.......x.......", 0.06], ["caixinha", "melodia", "......4.........", 0.1, 24]]),
    },
  },
  "saas-motion": {
    tom: 55, eco: 0.3, // corporativo animado
    climas: {
      informativo: P(112, [["marimba", "arpejo", "0.1.2.0.1.2.0.1.", 0.2, 12], ["bumbo", "perc", "x...x...x...x...", 0.3], ["palma", "perc", "....x.......x...", 0.2], ["chimbal", "perc", "..x...x...x...x.", 0.1], ["baixo_synth", "baixo", "R.R.R.R.R.R.R.R.", 0.3], ["pad", "pad", "", 0.2]]),
      emocional: P(76, [["eletrico", "arpejo", "0...1...2...1...", 0.25], ["pad", "pad", "", 0.35], ["sub", "baixo", "R-------R-------", 0.3], ["eletrico", "melodia", "4---3---2-------", 0.2, 12]]),
      epico: P(120, [["serra_arp", "arpejo", "0213021302130213", 0.15, 12], ["bumbo", "perc", "x...x...x...x...", 0.4], ["palma", "perc", "....x.......x...", 0.3], ["chimbal", "perc", "x.x.x.x.x.x.x.x.", 0.1], ["baixo_synth", "baixo", "R.R.R.R.R.R.R.R.", 0.35], ["vidro", "melodia", "4...5...6...4...", 0.15, 12], ["pad", "pad", "", 0.25]], { acordes: PROG.informativo }),
      suspense: P(70, [["pad", "drone", "", 0.35], ["tique", "perc", "x...x...x...x...", 0.12], ["eletrico", "melodia", "..........1.....", 0.15, 12], ["sub", "baixo", "R...............", 0.3]]),
    },
  },
  "terminal-ascii": {
    tom: 45, eco: 0.35, // synthwave escuro
    climas: {
      informativo: P(100, [["baixo_synth", "baixo", "R.R.8.R.R.R.8.R.", 0.35], ["serra_arp", "arpejo", "0.1.2.1.0.1.2.1.", 0.14, 12], ["bumbo", "perc", "x.......x.......", 0.3], ["caixa", "perc", "....x.......x...", 0.2], ["chimbal", "perc", "..x...x...x...x.", 0.08], ["pad", "pad", "", 0.2]], { acordes: PROG.emocional }),
      emocional: P(72, [["pad", "pad", "", 0.4], ["lead_quad", "melodia", "4---3---2---1---", 0.15, 12], ["sub", "baixo", "R---------------", 0.3]]),
      epico: P(120, [["baixo_synth", "baixo", "R8R8R8R8R8R8R8R8", 0.35], ["bumbo", "perc", "x...x...x...x...", 0.4], ["caixa", "perc", "....x.......x...", 0.3], ["chimbal", "perc", "x.x.x.x.x.x.x.x.", 0.1], ["lead_quad", "melodia", "4.5.6.4.3.4.5---", 0.15, 12], ["pad", "pad", "", 0.25]]),
      suspense: P(66, [["metais", "drone", "", 0.3], ["lead_quad", "melodia", "........1.......", 0.08, 24], ["bumbo", "perc", "x..x............", 0.3], ["tique", "perc", "x.......x.......", 0.06]]),
    },
  },
};

if (import.meta.main) {
  const so = process.argv[2];
  for (const [molde, e] of Object.entries(ESTILOS)) {
    if (so && so !== molde) continue;
    mkdirSync(join(PASTA, molde), { recursive: true });
    for (const [clima, c] of Object.entries(e.climas)) {
      const p: Partitura = { ...c, tom: e.tom, eco: e.eco, filtro: e.filtro, acordes: c.acordes.length ? c.acordes : PROG[clima] };
      writeFileSync(join(PASTA, molde, `${clima}.json`), JSON.stringify(p, null, 1));
      const dur = await compor(p, join(PASTA, molde, `${clima}.wav`));
      console.log(`${molde}/${clima}.wav ${dur.toFixed(1)} s`);
    }
  }
}
