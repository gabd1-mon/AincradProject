// Etapa 6: o avaliador. Dá uma nota de 0 a 10 a cada parte da edição e uma nota geral, com um portão técnico
// (vídeo que reprova no portão não é entregue). As notas saem de medidas (Etapa 1 no vídeo final, plano de
// cenas, transcrição, conferência do enquadramento), nunca de opinião. Assim dá para dizer, com número, se um
// vídeo novo ficou melhor ou pior que o anterior.
//
// Tudo aqui é conta pura sobre as "evidências" (fácil de testar); quem junta as evidências do projeto é
// juntarEvidencias(), mais embaixo.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { EsquemaCatalogo, type Catalogo } from "../catalogo/catalogar.ts";
import { EsquemaTranscricao, palavrasDe, type Palavra } from "../fala/transcrever.ts";
import { rodar } from "../ferramentas.ts";
import { EsquemaEstilo, type Estilo } from "../medir/esquema.ts";
import type { Modo } from "../modos.ts";
import { comparar, METRICAS, type Perfil } from "../perfil.ts";
import { EsquemaPlano, type Plano } from "../plano/esquema.ts";
import { palavrasChave } from "../plano/rascunho.ts";
import { palavraCortada } from "../plano/validar.ts";

export interface Evidencias {
  plano: Plano | null;
  /** palavras da narração usada no vídeo */
  palavras: Palavra[];
  /** quantas palavras a transcrição original tinha (antes da decupagem) */
  palavrasOriginais: number | null;
  catalogo: Catalogo | null;
  /** o vídeo final medido pela Etapa 1 (null = não há vídeo) */
  estilo: Estilo | null;
  /** conferência de cada trecho enquadrado (Etapa 2) */
  segmentos: { rostos_conferidos: number; rostos_ok: number; bordas_criadas: number; ampliacao_max: number }[];
  /** duração de cada silêncio de 0,25 s ou mais na narração usada */
  silenciosNarracao: number[];
  /** perfis para comparar; o primeiro é o alvo */
  perfis: Perfil[];
}

export interface Parte {
  chave: string;
  nome: string;
  nota: number;
  peso: number;
  medidas: Record<string, number | string | null>;
  achados: string[];
}

export interface Avaliacao {
  versao: 1;
  data: string;
  modo: string;
  portao: { passou: boolean; falhas: string[] };
  partes: Parte[];
  nota_geral: number;
  perfis: { nome: string; videos: number; distancia: number; dentro_da_faixa: number }[];
  sugestoes: string[];
}

const limitar = (x: number) => Math.round(Math.min(10, Math.max(0, x)) * 10) / 10;
const s1 = (x: number) => x.toFixed(1).replace(".", ",");
/** Número para a pessoa ler: fração vira porcentagem (0,05 → 5%), o resto com uma casa. */
const legivel = (x: number) => (Math.abs(x) < 1 && x !== 0 ? `${Math.round(x * 100)}%` : s1(x));
const porMin = (n: number, dur: number) => (dur > 0 ? (n * 60) / dur : 0);

/** Distância só com algumas métricas do perfil (ritmo ou visual). */
function distanciaParcial(e: Estilo, p: Perfil, chaves: string[]) {
  const c = comparar(e, p);
  const itens = c.itens.filter((i) => chaves.includes(i.chave));
  const d = itens.length ? itens.reduce((s, i) => s + i.distancia, 0) / itens.length : 0;
  return { distancia: Math.round(d * 100) / 100, itens };
}

const RITMO = ["ritmo.plano_mediana_s", "ritmo.cortes_por_min", "ritmo.trocas_por_min", "ritmo.faixas.ate_1s", "ritmo.faixas.acima_8s"];
const VISUAL = METRICAS.map((m) => m.chave).filter((k) => !RITMO.includes(k));

/** Faixa [min, max]: 10 dentro; fora, cai 10 pontos a cada 100% de distância relativa. */
function notaFaixa(x: number, [a, b]: [number, number]): number {
  if (x >= a && x <= b) return 10;
  const ref = x < a ? a : b;
  return limitar(10 - (10 * Math.abs(x - ref)) / Math.max(1e-6, ref));
}

export function avaliar(ev: Evidencias, modo: Modo): Avaliacao {
  const meta = modo.avaliacao;
  const falhas: string[] = [];
  const partes: Parte[] = [];
  const e = ev.estilo;
  const plano = ev.plano;
  const dur = plano?.narracao.duracao_s ?? e?.ficha.duracao_s ?? 0;
  const alvo = ev.perfis[0] ?? null;

  // 1. técnica (portão)
  {
    const achados: string[] = [];
    if (!e) falhas.push("não há vídeo final medido");
    else {
      if (plano && Math.abs(e.ficha.duracao_s - plano.narracao.duracao_s) > 0.2) falhas.push(`duração ${s1(e.ficha.duracao_s)} s, a narração tem ${s1(plano.narracao.duracao_s)} s`);
      if (e.ficha.largura !== modo.formato.largura || e.ficha.altura !== modo.formato.altura) falhas.push(`formato ${e.ficha.largura}x${e.ficha.altura}, o modo pede ${modo.formato.largura}x${modo.formato.altura}`);
      if (!e.audio) falhas.push("vídeo sem áudio");
      else {
        if (Math.abs(e.audio.lufs_integrado - meta.lufs) > meta.lufs_tolerancia) falhas.push(`volume ${s1(e.audio.lufs_integrado)} LUFS (alvo ${meta.lufs} ± ${meta.lufs_tolerancia})`);
        if (e.audio.pico_real_dbtp > meta.pico_max_dbtp) falhas.push(`pico ${s1(e.audio.pico_real_dbtp)} dBTP (máximo ${meta.pico_max_dbtp})`);
      }
      // borda de verdade dura: trecho isolado de até 1 s somando menos de 0,5% do vídeo é piscada de peça escura
      // (aviso para conferir no olho), não reprova o portão
      const trechosBorda = e.imagem.trechos_com_borda ?? [];
      const piscada = e.imagem.com_borda_preta < 0.005 && trechosBorda.every((t) => t.ate_s - t.de_s <= 1);
      if (!modo.enquadramento.permitir_borda && e.imagem.com_borda_preta > 0) {
        const onde = trechosBorda.map((t) => `${s1(t.de_s)} s`).join(", ");
        if (piscada) achados.push(`borda preta só por instantes (${onde}): conferir no olho`);
        else falhas.push(`borda preta em ${(e.imagem.com_borda_preta * 100).toFixed(1).replace(".", ",")}% dos quadros${onde ? ` (${onde})` : ""}`);
      }
      if (e.imagem.bordas.preto > 0.03) achados.push(`tela toda preta em ${Math.round(e.imagem.bordas.preto * 100)}% dos quadros`);
    }
    partes.push({
      chave: "tecnica", nome: "Técnica", peso: meta.pesos.tecnica ?? 1,
      nota: limitar(10 - 3 * falhas.length - achados.length),
      medidas: { duracao_s: e?.ficha.duracao_s ?? null, lufs: e?.audio?.lufs_integrado ?? null, pico_dbtp: e?.audio?.pico_real_dbtp ?? null, borda_preta: e?.imagem.com_borda_preta ?? null },
      achados: [...falhas, ...achados],
    });
  }

  // 2. ritmo e 3. visual (vídeo final contra o perfil alvo)
  for (const [chave, nome, chaves] of [["ritmo", "Ritmo", RITMO], ["visual", "Visual", VISUAL]] as const) {
    const achados: string[] = [];
    let nota = 0, medidas: Parte["medidas"] = {};
    if (e && alvo) {
      const d = distanciaParcial(e, alvo, chaves);
      nota = limitar(10 - 3 * d.distancia);
      medidas = { perfil: alvo.nome, distancia: d.distancia };
      for (const i of d.itens.filter((x) => !x.dentro).sort((a, b) => b.distancia - a.distancia).slice(0, 3)) {
        achados.push(`${i.nome}: ${legivel(i.valor)} (perfil ${legivel(i.min)} a ${legivel(i.max)})`);
      }
    } else achados.push(e ? "sem perfil para comparar" : "sem vídeo medido");
    if (chave === "ritmo" && plano) {
      const longas = plano.cenas.filter((c) => c.ate_s - c.de_s > 8).length;
      const curtas = plano.cenas.filter((c) => c.ate_s - c.de_s < 0.4).length;
      if (longas) { achados.push(`${longas} cena(s) com mais de 8 s`); nota = limitar(nota - longas); }
      if (curtas) { achados.push(`${curtas} cena(s) com menos de 0,4 s`); nota = limitar(nota - curtas); }
    }
    partes.push({ chave, nome, peso: meta.pesos[chave] ?? 1, nota, medidas, achados });
  }

  // 4. narração e corte
  {
    const achados: string[] = [];
    let nota = 10;
    const cortadas = plano ? plano.cenas.slice(1).filter((c) => palavraCortada(c.de_s, ev.palavras)).length : 0;
    if (cortadas) { achados.push(`${cortadas} troca(s) de cena no meio de uma palavra`); nota -= 2 * cortadas; }
    const sil = ev.silenciosNarracao.length;
    if (sil) { achados.push(`${sil} silêncio(s) de 0,25 s ou mais na narração (maior: ${s1(Math.max(...ev.silenciosNarracao))} s)`); nota -= Math.min(4, sil); }
    const mantidas = ev.palavrasOriginais ? ev.palavras.length / ev.palavrasOriginais : 1;
    if (mantidas < 0.98) { achados.push(`só ${Math.round(mantidas * 100)}% das palavras ficaram depois da decupagem`); nota -= 3; }
    partes.push({ chave: "narracao", nome: "Narração e corte", peso: meta.pesos.narracao ?? 1, nota: limitar(nota), medidas: { trocas_no_meio_de_palavra: cortadas, silencios: sil, palavras_mantidas: Math.round(mantidas * 1000) / 1000 }, achados });
  }

  // 5. imagem × fala (aproximado pelas etiquetas do catálogo)
  {
    const achados: string[] = [];
    let nota = 0;
    const medidas: Parte["medidas"] = {};
    if (plano && ev.catalogo) {
      const tema = new Set(palavrasChave(plano.cenas.map((c) => c.fala).join(" ")));
      const comClipe = plano.cenas.filter((c) => c.visual.tipo === "clipe");
      let bate = 0, doTema = 0;
      for (const c of comClipe) {
        if (c.visual.tipo !== "clipe") continue;
        const clip = ev.catalogo.clipes.find((x) => x.arquivo === (c.visual as { clipe: string }).clipe);
        const termos = new Set(palavrasChave(`${clip?.descricao ?? ""} ${(clip?.etiquetas ?? []).join(" ")}`));
        if (palavrasChave(c.fala).some((p) => termos.has(p))) bate++;
        else if ([...tema].some((p) => termos.has(p))) doTema++;
      }
      const taxa = comClipe.length ? (bate + 0.5 * doTema) / comClipe.length : 1;
      const faltas = plano.cenas.filter((c) => /FALTA|PROVIS/i.test(c.motivo)).length;
      const usos = new Map<string, [number, number][]>();
      let repetidas = 0;
      for (const c of plano.cenas) {
        const v = c.visual.tipo === "clipe" ? { clipe: c.visual.clipe, inicio_s: c.visual.inicio_s } : c.visual.fundo;
        if (!v) continue;
        const ini = v.inicio_s, fim = v.inicio_s + (c.ate_s - c.de_s);
        const lista = usos.get(v.clipe) ?? [];
        if (lista.some(([a, b]) => ini < b && fim > a)) repetidas++;
        lista.push([ini, fim]);
        usos.set(v.clipe, lista);
      }
      const distintos = new Set(comClipe.map((c) => (c.visual as { clipe: string }).clipe)).size;
      // repetição e falta pesam pela proporção do vídeo (antes, cada repetida tirava 1 ponto: vídeo de 12 min
      // com 365 cenas zerava a parte por causa de repetições comuns num documentário longo)
      const comImagem = Math.max(1, plano.cenas.filter((c) => c.visual.tipo === "clipe" || c.visual.fundo).length);
      nota = limitar(10 * taxa - Math.min(3, 1.5 * faltas) - 10 * Math.min(0.5, repetidas / comImagem));
      Object.assign(medidas, { cenas_com_clipe: comClipe.length, batem_com_a_fala: bate, so_do_assunto: doTema, faltas_de_material: faltas, imagens_repetidas: repetidas, clipes_distintos: distintos });
      if (comClipe.length - bate - doTema > 0) achados.push(`${comClipe.length - bate - doTema} cena(s) de clipe sem relação pelas etiquetas (conferir no olho)`);
      if (faltas) achados.push(`${faltas} cena(s) marcadas como falta de material`);
      if (repetidas) achados.push(`${repetidas} imagem(ns) repetida(s)`);
      medidas.metodo = "aproximado: fala × etiquetas do catálogo";
    } else achados.push("sem plano ou catálogo");
    partes.push({ chave: "coerencia", nome: "Imagem × fala", peso: meta.pesos.coerencia ?? 1, nota, medidas, achados });
  }

  // 6. enquadramento (conferência de cada trecho da Etapa 2)
  {
    const achados: string[] = [];
    const conf = ev.segmentos.reduce((s, x) => s + x.rostos_conferidos, 0);
    const ok = ev.segmentos.reduce((s, x) => s + x.rostos_ok, 0);
    const bordas = ev.segmentos.reduce((s, x) => s + x.bordas_criadas, 0);
    const amp = Math.max(0, ...ev.segmentos.map((x) => x.ampliacao_max));
    const taxa = conf ? ok / conf : 1;
    let nota = 10 * taxa;
    if (bordas) { achados.push(`${bordas} amostra(s) com borda criada pelo enquadramento`); nota -= 3; }
    if (amp > meta.ampliacao_max) { achados.push(`imagem ampliada ${s1(amp)}x (máximo ${meta.ampliacao_max}x): pode ficar mole`); nota -= 1; }
    if (conf && taxa < 0.95) achados.push(`${conf - ok} de ${conf} rostos fora do centro`);
    partes.push({ chave: "enquadramento", nome: "Enquadramento", peso: meta.pesos.enquadramento ?? 1, nota: limitar(nota), medidas: { trechos: ev.segmentos.length, rostos_no_centro: conf ? Math.round(taxa * 1000) / 1000 : null, ampliacao_max: amp }, achados });
  }

  // 7. dinâmica (motions, transições, efeitos), contra as faixas do modo
  {
    const achados: string[] = [];
    let nota = 0;
    const medidas: Parte["medidas"] = {};
    if (plano) {
      const g = porMin(plano.cenas.filter((c) => c.visual.tipo === "grafico").length, dur);
      const t = porMin(plano.cenas.filter((c) => c.transicao !== "corte").length, dur);
      const s = porMin(plano.cenas.reduce((n, c) => n + c.sons.length, 0), dur);
      nota = limitar((notaFaixa(g, meta.graficos_por_min) + notaFaixa(t, meta.transicoes_por_min) + notaFaixa(s, meta.efeitos_por_min)) / 3);
      Object.assign(medidas, { graficos_por_min: Math.round(g * 10) / 10, transicoes_por_min: Math.round(t * 10) / 10, efeitos_por_min: Math.round(s * 10) / 10 });
      const fora = (nome: string, x: number, [a, b]: [number, number]) => { if (x < a || x > b) achados.push(`${nome}: ${s1(x)} por minuto (meta ${a} a ${b})`); };
      fora("gráficos", g, meta.graficos_por_min);
      fora("transições", t, meta.transicoes_por_min);
      fora("efeitos sonoros", s, meta.efeitos_por_min);
    } else achados.push("sem plano");
    partes.push({ chave: "dinamica", nome: "Dinâmica", peso: meta.pesos.dinamica ?? 1, nota, medidas, achados });
  }

  const pesoTotal = partes.reduce((s, p) => s + p.peso, 0);
  const geral = limitar(partes.reduce((s, p) => s + p.nota * p.peso, 0) / pesoTotal);
  const sugestoes = [...partes]
    .filter((p) => p.nota < 8 && p.achados.length)
    .sort((a, b) => a.nota * a.peso - b.nota * b.peso)
    .map((p) => `${p.nome} (${s1(p.nota)}): ${p.achados[0]}`);
  return {
    versao: 1,
    data: new Date().toISOString(),
    modo: modo.nome,
    portao: { passou: falhas.length === 0, falhas },
    partes,
    nota_geral: geral,
    perfis: e ? ev.perfis.map((p) => ({ nome: p.nome, videos: p.videos.length, ...(({ distancia_media, dentro_da_faixa }) => ({ distancia: distancia_media, dentro_da_faixa: Math.round(dentro_da_faixa * 100) / 100 }))(comparar(e, p)) })) : [],
    sugestoes,
  };
}

export function relatorio(a: Avaliacao, titulo: string): string {
  const l: string[] = [`# Avaliação: ${titulo}`, ""];
  l.push(`**Nota geral: ${s1(a.nota_geral)} / 10** · portão técnico: ${a.portao.passou ? "PASSOU" : "REPROVOU"} · modo \`${a.modo}\` · ${a.data.slice(0, 16).replace("T", " ")}`, "");
  if (!a.portao.passou) l.push("## Portão técnico (impede a entrega)", "", ...a.portao.falhas.map((f) => `- ${f}`), "");
  l.push("## Notas por parte", "", "| Parte | Nota | Peso | O que pesou |", "|---|---|---|---|");
  for (const p of a.partes) l.push(`| ${p.nome} | ${s1(p.nota)} | ${p.peso} | ${p.achados.slice(0, 2).join("; ") || "nada a apontar"} |`);
  l.push("");
  if (a.perfis.length) {
    l.push("## Distância aos perfis (0 = igual; abaixo de 1 = perto)", "", "| Perfil | Vídeos | Distância | Dentro da faixa |", "|---|---|---|---|");
    for (const p of a.perfis) l.push(`| ${p.nome} | ${p.videos} | ${s1(p.distancia)} | ${Math.round(p.dentro_da_faixa * 100)}% |`);
    l.push("");
  }
  if (a.sugestoes.length) l.push("## Para o próximo vídeo", "", ...a.sugestoes.map((s) => `- ${s}`), "");
  return l.join("\n");
}

// ---------- juntar as evidências de um projeto ----------

const lerSe = <T>(arq: string, ler: (x: unknown) => T): T | null => (existsSync(arq) ? ler(JSON.parse(readFileSync(arq, "utf8"))) : null);

/** Silêncios de 0,25 s ou mais num áudio (silencedetect do ffmpeg). */
export async function silenciosDoAudio(audio: string): Promise<number[]> {
  const { stderr } = await rodar("ffmpeg", ["-hide_banner", "-nostdin", "-i", audio, "-af", "silencedetect=n=-42dB:d=0.25", "-f", "null", "-"]);
  return [...stderr.matchAll(/silence_duration: ([\d.]+)/g)].map((m) => Number(m[1]));
}

export async function juntarEvidencias(projeto: string, perfis: Perfil[]): Promise<Evidencias> {
  const P = (n: string) => join(projeto, n);
  const plano = lerSe(P("cenas.json"), (x) => EsquemaPlano.parse(x));
  const usada = existsSync(P("transcricao_decupada.json")) ? "transcricao_decupada.json" : "transcricao.json";
  const t = lerSe(P(usada), (x) => EsquemaTranscricao.parse(x));
  const original = usada !== "transcricao.json" ? lerSe(P("transcricao.json"), (x) => EsquemaTranscricao.parse(x)) : null;
  const pastaSeg = P("montagem/segmentos");
  const segmentos = existsSync(pastaSeg)
    ? readdirSync(pastaSeg).filter((a) => a.endsWith(".json")).map((a) => {
        const j = JSON.parse(readFileSync(join(pastaSeg, a), "utf8"));
        const c = j.conferencia ?? {};
        return {
          rostos_conferidos: c.rostos_conferidos ?? 0,
          rostos_ok: (c.rostos_no_centro ?? 0) + (c.rostos_fora_por_limite ?? 0),
          bordas_criadas: (c.bordas_em ?? []).length,
          ampliacao_max: Math.max(0, ...(j.planos ?? []).map((p: { ampliacao: number }) => p.ampliacao ?? 0)),
        };
      })
    : [];
  const voz = [P("montagem/narracao_nivelada.wav"), P("narracao_decupada.wav")].find(existsSync);
  return {
    plano,
    palavras: t ? palavrasDe(t) : [],
    palavrasOriginais: original ? palavrasDe(original).length : null,
    catalogo: lerSe(P("catalogo.json"), (x) => EsquemaCatalogo.parse(x)),
    estilo: lerSe(P("montagem/medida/estilo.json"), (x) => EsquemaEstilo.parse(x)),
    segmentos,
    silenciosNarracao: voz ? await silenciosDoAudio(voz) : [],
    perfis,
  };
}
