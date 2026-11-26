// Editor estilo Premiere: a edição de um corte (clipes, textos, legenda, áudios) nasce do que a IA escolheu e do molde,
// e a pessoa mexe em cada pedaço. Aqui: a edição inicial e a biblioteca de sons (efeitos e músicas do AINCRAD + os da
// pessoa, em audios/).
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { acharMoldeCorte, LAYOUTS, type MoldeCorte } from "./moldes.ts";
import { EsquemaEdicao, type Corte, type Edicao } from "./projeto.ts";
import { CLIMAS, caminhoDaBiblioteca, listarBiblioteca } from "./biblioteca.ts";
import { lerConfig } from "../config.ts";
import { caminhoDoMeme } from "./memes.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
export const PASTA_SONS = join(RAIZ, "graficos", "public", "sons");
export const PASTA_TRILHAS = join(RAIZ, "graficos", "public", "trilhas");
export const PASTA_AUDIOS = join(RAIZ, "audios");
/** músicas de fundo da pessoa (enviadas ou baixadas da playlist dela) */
/** A pasta das músicas da pessoa: a que ela escolheu (sharingan.json "musicas") ou musicas/ dentro do programa. */
export const pastaMusicas = () => { const p = lerConfig().musicas; return typeof p === "string" && p.trim() && existsSync(p) ? p : join(RAIZ, "musicas"); };
export const AUDIO = /\.(wav|mp3|m4a|aac|ogg|flac)$/i;

const lista = (d: string) => (existsSync(d) ? readdirSync(d).filter((f) => AUDIO.test(f) && !f.endsWith(".parcial")).sort() : []);
export const listarMeusAudios = () => lista(PASTA_AUDIOS);
export const listarMusicas = () => lista(pastaMusicas());

/** Efeitos e músicas do AINCRAD (sintetizados, sem direito autoral) + os áudios que a pessoa enviou. */
export function listarSons() {
  const nome = (f: string) => f.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
  return [
    ...lista(PASTA_SONS).map((f) => ({ id: `som:${f}`, nome: nome(f), tipo: "efeito" })),
    // (as trilhas feitas por código não aparecem mais na biblioteca; edições antigas que usam ainda tocam)
    ...listarMeusAudios().map((f) => ({ id: `meu:${f}`, nome: nome(f), tipo: "meu" })),
    ...listarMusicas().map((f) => ({ id: `musica:${f}`, nome: nome(f), tipo: "minha música" })),
    ...listarBiblioteca().map((m) => ({ id: m.id, nome: m.nome, tipo: `biblioteca YouTube · ${CLIMAS[m.clima].nome}` })),
  ];
}

/** Caminho do arquivo de um som da edição ("som:whoosh.wav"); só dentro das pastas de som. */
export function caminhoDoSom(id: string): string | null {
  if (id.startsWith("yt:")) return caminhoDaBiblioteca(id);
  if (id.startsWith("meme:")) return caminhoDoMeme(id);
  const m = /^(som|trilha|meu|musica):([^\\/]+)$/.exec(id);
  if (!m) return null;
  const f = join(m[1] === "som" ? PASTA_SONS : m[1] === "trilha" ? PASTA_TRILHAS : m[1] === "musica" ? pastaMusicas() : PASTA_AUDIOS, m[2]);
  return existsSync(f) && AUDIO.test(f) ? f : null;
}

let seq = 0;
export const novoId = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Onde a headline do molde fica, como centro (x, y de 0 a 1), para virar um texto editável. */
export function posicaoHeadline(mo: MoldeCorte, an: number, x: number, y: number, largura: number, altura: number, tam: number) {
  const meio = an === 8 ? y + tam * 0.7 : an === 2 ? y - tam * 0.7 : y;
  return { x: x / largura, y: Math.min(0.95, Math.max(0.05, meio / altura)) };
}

/** A edição que o editor abre quando o corte ainda não foi editado: igual ao vídeo que a montagem automática faz. */
export function edicaoInicial(c: Corte, headline: { an: number; x: number; y: number; largura: number; altura: number }, mo: MoldeCorte = acharMoldeCorte(c.molde), sons: Edicao["audios"] = []): Edicao {
  if (c.edicao) return c.edicao;
  const aj = c.ajustes ?? {};
  const vel = aj.velocidade ?? 1;
  const clipes = c.trechos.map((t) => ({ id: novoId("c"), de: t.de, ate: t.ate, velocidade: vel, volume: 1 }));
  const vertical = LAYOUTS[mo.layout].formato === "9:16";
  const tam = (mo.headline.fonte === "Barlow" ? 78 : 96) * (vertical ? 1 : 0.8);
  const total = clipes.reduce((s, x) => s + (x.ate - x.de) / x.velocidade, 0);
  const seg = aj.headline_segundos ?? mo.headline.segundos;
  const mostrar = aj.headline ?? mo.headline.mostrar;
  const base = { tam, cor: mo.headline.cor, fundo: mo.headline.fundo, fonte: mo.headline.fonte, caixa_alta: true };
  const textos: Edicao["textos"] = [];
  if (c.tipo === "longo" && c.trechos.length > 1) {
    // longo: título de cada parte no começo dela
    let t = 0;
    c.trechos.forEach((x, i) => {
      const texto = i === 0 ? c.headline || x.rotulo : x.rotulo;
      const d = (x.ate - x.de) / vel;
      if (mostrar && texto.trim()) textos.push({ id: novoId("t"), texto, ini: t, fim: t + Math.min(seg || 4, d), ...posicaoHeadline(mo, headline.an, headline.x, headline.y, headline.largura, headline.altura, tam), ...base, papel: i === 0 ? "headline" : "titulo" });
      t += d;
    });
  } else if (mostrar && c.headline.trim()) {
    textos.push({ id: novoId("t"), texto: c.headline, ini: 0, fim: seg > 0 ? Math.min(seg, total) : total, ...posicaoHeadline(mo, headline.an, headline.x, headline.y, headline.largura, headline.altura, tam), ...base, papel: "headline" });
  }
  // a música e os efeitos que a montagem automática põe entram na faixa de áudio (a pessoa mexe neles no editor)
  return EsquemaEdicao.parse({ clipes, textos, audios: sons.map((s) => ({ ...s, id: s.id || novoId("a") })), legenda: { mostrar: aj.legenda ?? mo.legenda.mostrar } });
}
