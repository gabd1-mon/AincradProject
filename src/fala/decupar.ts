// Decupagem da narração: tira as pausas e os silêncios, mantendo cada trecho falado com uma margem pequena.
// As bordas são acertadas pela onda do áudio (energia), para nunca comer o fim nem o começo de uma palavra.
// Também aplica as correções de nome (o que a transcrição ouviu errado), só no texto, e os cortes do editor
// (edl.json: tomada repetida, frase errada, teste de microfone), que saem antes de achar os trechos.
import { writeFileSync } from "node:fs";
import { rodar } from "../ferramentas.ts";
import type { Palavra, Transcricao } from "./transcrever.ts";
import { palavrasDe } from "./transcrever.ts";

export interface Trecho {
  de: number;
  ate: number;
}

export interface OpcoesDecupar {
  /** margem antes da primeira palavra de cada trecho, em segundos */
  antes: number;
  /** margem depois da última palavra */
  depois: number;
  /** pausa entre palavras (sem contar as margens) menor que isso fica; maior é cortada */
  manterPausaAte: number;
  /** quanto a borda pode andar procurando silêncio na onda */
  procurar: number;
  /** abaixo disso (dB) conta como silêncio */
  silencio_db: number;
}

export const PADRAO_DECUPAR: OpcoesDecupar = { antes: 0.08, depois: 0.12, manterPausaAte: 0.25, procurar: 0.25, silencio_db: -42 };

/**
 * Trechos falados: palavras com pausa curta entre elas ficam juntas; pausa maior que `manterPausaAte` é
 * cortada, e cada lado ganha a sua margem (a emenda fica com antes + depois, ~0,2 s, que soa natural).
 */
export function trechosDeFala(palavras: Palavra[], op: OpcoesDecupar = PADRAO_DECUPAR, duracao = Infinity): Trecho[] {
  const r: Trecho[] = [];
  let anterior: Palavra | null = null;
  for (const p of palavras) {
    const de = Math.max(0, p.inicio - op.antes), ate = Math.min(duracao, p.fim + op.depois);
    const ult = r[r.length - 1];
    if (ult && anterior && p.inicio - anterior.fim <= op.manterPausaAte) ult.ate = Math.max(ult.ate, ate);
    else if (ult && de < ult.ate) ult.ate = Math.max(ult.ate, ate); // margens se cruzariam: junta
    else r.push({ de, ate });
    anterior = p;
  }
  return r;
}

/** Energia (dB) em janelas de 10 ms. */
export function energiaEmDb(amostras: Float32Array, taxa: number, janela = 0.01): Float32Array {
  const n = Math.max(1, Math.round(taxa * janela));
  const out = new Float32Array(Math.ceil(amostras.length / n));
  for (let i = 0; i < out.length; i++) {
    let s = 0, c = 0;
    for (let k = i * n; k < Math.min(amostras.length, (i + 1) * n); k++) {
      s += amostras[k] * amostras[k];
      c++;
    }
    out[i] = 10 * Math.log10(s / Math.max(1, c) + 1e-12);
  }
  return out;
}

/**
 * Acerta as bordas pela onda: o fim do trecho anda para frente enquanto ainda tem som (rabo da palavra), e o
 * começo anda para trás enquanto tem som (ataque da palavra), até `procurar` segundos.
 */
export function acertarPelaOnda(trechos: Trecho[], db: Float32Array, op: OpcoesDecupar = PADRAO_DECUPAR, janela = 0.01): Trecho[] {
  const idx = (t: number) => Math.min(db.length - 1, Math.max(0, Math.round(t / janela)));
  return trechos.map((t, k) => {
    let ate = t.ate;
    const limiteAte = Math.min(t.ate + op.procurar, trechos[k + 1]?.de ?? Infinity, db.length * janela);
    while (ate + janela <= limiteAte && db[idx(ate)] > op.silencio_db) ate += janela;
    let de = t.de;
    const limiteDe = Math.max(t.de - op.procurar * 0.6, trechos[k - 1]?.ate ?? 0, 0);
    while (de - janela >= limiteDe && db[idx(de - janela)] > op.silencio_db) de -= janela;
    return { de: Math.round(de * 1000) / 1000, ate: Math.round(ate * 1000) / 1000 };
  });
}

/**
 * Silêncio dentro de um trecho que a onda mostra e a transcrição esconde (o Whisper estica a palavra por cima
 * da pausa): corta também, deixando `margem` de cada lado.
 */
export function cortarSilenciosInternos(trechos: Trecho[], db: Float32Array, op: OpcoesDecupar = PADRAO_DECUPAR, janela = 0.01, margem = 0.06): Trecho[] {
  const r: Trecho[] = [];
  const quietoEm = (t: number) => db[Math.min(db.length - 1, Math.round(t / janela))] <= op.silencio_db;
  for (const original of trechos) {
    // silêncio colado no começo ou no fim do trecho (palavra esticada pelo Whisper): apara, deixando a margem
    let primeiro = original.de, ultimo = original.ate;
    while (primeiro < original.ate && quietoEm(primeiro)) primeiro += janela;
    while (ultimo > primeiro && quietoEm(ultimo - janela)) ultimo -= janela;
    if (primeiro >= ultimo) continue; // trecho todo em silêncio
    const tr = { de: Math.max(original.de, primeiro - op.antes), ate: Math.min(original.ate, ultimo + op.depois) };
    let inicio = tr.de;
    let silencioDesde: number | null = null;
    for (let t = tr.de; t < tr.ate; t += janela) {
      const quieto = db[Math.min(db.length - 1, Math.round(t / janela))] <= op.silencio_db;
      if (quieto && silencioDesde === null) silencioDesde = t;
      if (!quieto && silencioDesde !== null) {
        if (t - silencioDesde > op.manterPausaAte && silencioDesde > inicio) {
          r.push({ de: inicio, ate: Math.min(t, silencioDesde + margem) });
          inicio = Math.max(silencioDesde + margem, t - margem);
        }
        silencioDesde = null;
      }
    }
    r.push({ de: inicio, ate: tr.ate });
  }
  return r.map((t) => ({ de: Math.round(t.de * 1000) / 1000, ate: Math.round(t.ate * 1000) / 1000 })).filter((t) => t.ate - t.de > 0.02);
}

/** Tira dos trechos os pedaços que o editor mandou cortar (tempo do áudio original); o que sobra fica separado. */
export function tirarCortes(trechos: Trecho[], cortes: Trecho[]): Trecho[] {
  const ordem = [...cortes].sort((a, b) => a.de - b.de);
  const r: Trecho[] = [];
  for (const t of trechos) {
    let de = t.de;
    for (const c of ordem) {
      if (c.ate <= de || c.de >= t.ate) continue;
      if (c.de > de) r.push({ de, ate: c.de });
      de = Math.max(de, c.ate);
    }
    if (t.ate > de) r.push({ de, ate: t.ate });
  }
  return r.filter((t) => t.ate - t.de > 0.02);
}

/** A palavra cai num corte do editor (pelo meio dela)? */
export const dentroDeCorte = (p: Palavra, cortes: Trecho[]) =>
  cortes.some((c) => (p.inicio + p.fim) / 2 >= c.de && (p.inicio + p.fim) / 2 < c.ate);

/** Leva um tempo do áudio original para o áudio decupado (null se caiu num pedaço cortado). */
export function paraODecupado(t: number, trechos: Trecho[]): number | null {
  let acumulado = 0;
  for (const tr of trechos) {
    if (t >= tr.de - 1e-6 && t <= tr.ate + 1e-6) return Math.round((acumulado + (t - tr.de)) * 1000) / 1000;
    acumulado += tr.ate - tr.de;
  }
  return null;
}

/** O tempo mais perto que ficou dentro de algum trecho (para frente ou, se `paraTras`, para trás). */
function proximoDentro(t: number, trechos: Trecho[], paraTras = false): number {
  if (paraTras) {
    const antes = trechos.filter((tr) => tr.de <= t).pop();
    return antes ? Math.min(t, antes.ate) : trechos[0].de;
  }
  const depois = trechos.find((tr) => tr.ate >= t);
  return depois ? Math.max(t, depois.de) : trechos[trechos.length - 1].ate;
}

/** Troca palavra ouvida errada pela certa, mantendo a pontuação ("Amal." → "Yamal."). */
export function corrigirPalavras(palavras: Palavra[], correcoes: Record<string, string>): Palavra[] {
  return palavras.map((p) => {
    const m = p.palavra.match(/^(.*?)([.,!?;:…]*)$/)!;
    const certo = correcoes[m[1]];
    return certo ? { ...p, palavra: certo + m[2] } : p;
  });
}

export interface ResultadoDecupagem {
  trechos: Trecho[];
  duracao_original_s: number;
  duracao_s: number;
  transcricao: Transcricao;
}

/** Lê o áudio (mono 16 kHz), acha os trechos, grava o áudio decupado e a transcrição com os tempos novos. */
export async function decupar(
  audio: string,
  t: Transcricao,
  saidaAudio: string,
  correcoes: Record<string, string> = {},
  op: OpcoesDecupar = PADRAO_DECUPAR,
  cortes: Trecho[] = [],
): Promise<ResultadoDecupagem> {
  const { stdout } = await rodar("ffmpeg", ["-v", "error", "-nostdin", "-i", audio, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"]);
  const amostras = new Float32Array(stdout.buffer, stdout.byteOffset, Math.floor(stdout.byteLength / 4));
  const duracao = amostras.length / 16000;
  const palavras = corrigirPalavras(palavrasDe(t), correcoes).filter((p) => !dentroDeCorte(p, cortes));
  const db = energiaEmDb(amostras, 16000);
  // os cortes do editor saem depois da onda (ela não pode puxar a borda para dentro da tomada cortada)
  const trechos = cortarSilenciosInternos(tirarCortes(acertarPelaOnda(trechosDeFala(palavras, op, duracao), db, op), cortes), db, op);

  // corta e emenda com 5 ms de fade em cada ponta (sem estalo)
  const filtros = trechos.map((tr, i) => {
    const d = tr.ate - tr.de;
    return `[0:a]atrim=start=${tr.de.toFixed(3)}:end=${tr.ate.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.005,afade=t=out:st=${Math.max(0, d - 0.005).toFixed(3)}:d=0.005[t${i}]`;
  });
  filtros.push(`${trechos.map((_, i) => `[t${i}]`).join("")}concat=n=${trechos.length}:v=0:a=1[a]`);
  const roteiro = `${saidaAudio}.filtro.txt`;
  writeFileSync(roteiro, filtros.join(";\n"));
  await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", audio, "-/filter_complex", roteiro, "-map", "[a]", "-c:a", "pcm_s16le", saidaAudio]);
  const { rmSync } = await import("node:fs");
  rmSync(roteiro, { force: true });

  // transcrição nos tempos novos (uma palavra por segmento, com a correção aplicada)
  const novas = palavras
    .map((p) => {
      const i = paraODecupado(p.inicio, trechos) ?? paraODecupado(proximoDentro(p.inicio, trechos), trechos);
      const f = paraODecupado(p.fim, trechos) ?? paraODecupado(proximoDentro(p.fim, trechos, true), trechos);
      return i === null || f === null ? null : { ...p, inicio: i, fim: Math.max(i, f) };
    })
    .filter((p): p is Palavra => p !== null);
  const total = trechos.reduce((s, tr) => s + tr.ate - tr.de, 0);
  const transcricao: Transcricao = {
    ...t,
    duracao_s: Math.round(total * 1000) / 1000,
    segmentos: [{ inicio: 0, fim: total, texto: novas.map((p) => p.palavra).join(" "), palavras: novas }],
    arquivo: saidaAudio.split(/[\\/]/).pop(),
  };
  return { trechos, duracao_original_s: duracao, duracao_s: total, transcricao };
}
