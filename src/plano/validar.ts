// Confere um plano de cenas antes de mostrar o briefing ou renderizar.
// Erro = o vídeo sairia quebrado (buraco, cena cortando palavra, clipe que não existe ou curto demais).
// Aviso = sai, mas foge do estilo medido (ritmo, cena parada demais, imagem repetida).
import type { Catalogo } from "../catalogo/catalogar.ts";
import type { Palavra } from "../fala/transcrever.ts";
import type { Modo } from "../modos.ts";
import type { Perfil } from "../perfil.ts";
import type { Plano } from "./esquema.ts";
import { CAMPOS_OBRIGATORIOS, LAYOUTS } from "../../graficos/layout/pecas.ts";
import { problemasDoLayout } from "../../graficos/layout/conferir.ts";
import { CATALOGO, DESENHADOS } from "../modelos3d/modelos.ts";

export interface Validacao {
  erros: string[];
  avisos: string[];
  ritmo: { cenas: number; mediana_s: number; menor_s: number; maior_s: number; trocas_por_min: number };
  /** limite de imagem de clipe contínua que foi conferido (null = modo sem limite) */
  max_plano_clipe_s?: number | null;
}

const TOL = 0.08;
const s1 = (x: number) => x.toFixed(1).replace(".", ",");

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Nomes próprios das etiquetas do catálogo citados na fala de uma cena cujo clipe não tem esse nome
 *  (nas etiquetas, na descrição do clipe ou na do plano usado). Gráfico sem fundo não conta. */
export function jogadorErrado(cenas: Plano["cenas"], catalogo: Catalogo): string[] {
  const nomes = [...new Set(catalogo.clipes.flatMap((c) => c.etiquetas).filter((t) => /^\p{Lu}/u.test(t)))];
  const erros: string[] = [];
  for (const c of cenas) {
    const v = c.visual.tipo === "clipe" ? c.visual : c.visual.fundo;
    if (!v) continue;
    const clipe = catalogo.clipes.find((k) => k.arquivo === v.clipe);
    if (!clipe) continue;
    const plano = clipe.planos.find((p) => v.inicio_s >= p.de_s && v.inicio_s < p.ate_s);
    const texto = semAcento([...clipe.etiquetas, clipe.descricao, plano?.descricao ?? ""].join(" "));
    const fala = semAcento(c.fala);
    for (const n of nomes) {
      const re = new RegExp(`\\b${semAcento(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
      if (re.test(fala) && !re.test(texto)) erros.push(`${c.id}: a fala cita "${n}", mas o clipe "${v.clipe}" não tem ${n}; use um clipe dele fazendo o que a fala diz (ou nome gigante sem fundo)`);
    }
  }
  return erros;
}

/** Clipe que a pessoa marcou na plataforma para entrar numa frase (obrigatorios.json). */
export interface Obrigatorio { clipe: string; de_s: number; ate_s: number; frase: string }

/** Erro para cada clipe obrigatório que nenhuma cena daquele trecho usa (como clipe ou fundo de gráfico). */
export function obrigatoriosFaltando(cenas: Plano["cenas"], obrigatorios: Obrigatorio[]): string[] {
  return obrigatorios
    .filter((o) => !cenas.some((c) => c.de_s < o.ate_s && c.ate_s > o.de_s && (c.visual.tipo === "clipe" ? c.visual.clipe : c.visual.fundo?.clipe) === o.clipe))
    .map((o) => `a pessoa pediu "${o.clipe}" na frase "${o.frase}" (${s1(o.de_s)}–${s1(o.ate_s)} s), e nenhuma cena desse trecho usa esse clipe`);
}

/** Um corte em `t` cai dentro de uma palavra? Devolve a palavra cortada, ou null. */
export function palavraCortada(t: number, palavras: Palavra[]): Palavra | null {
  for (const p of palavras) if (t > p.inicio + TOL && t < p.fim - TOL) return p;
  return null;
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Pedaços de imagem contínua na tela: cada cena de clipe (gráfico com clipe atrás não conta, a peça muda a tela)
 * vira o trecho de origem, partido nos cortes que o catálogo achou dentro do clipe; cenas vizinhas que continuam
 * o mesmo trecho do mesmo clipe (sem pulo) se juntam, porque na tela é a mesma imagem.
 */
export function trechosContinuos(cenas: Plano["cenas"], catalogo: Catalogo | null): { clipe: string; de: number; ate: number; ids: string[] }[] {
  const r: { clipe: string; de: number; ate: number; ids: string[] }[] = [];
  let anterior: (typeof r)[number] | null = null;
  for (const c of cenas) {
    if (c.visual.tipo !== "clipe") {
      anterior = null;
      continue;
    }
    const { clipe, inicio_s } = c.visual;
    const fim = inicio_s + (c.ate_s - c.de_s);
    const cortes = (catalogo?.clipes.find((x) => x.arquivo === clipe)?.planos ?? []).map((p) => p.de_s).filter((t) => t > inicio_s + 0.1 && t < fim - 0.1);
    const pontas = [inicio_s, ...cortes, fim];
    for (let k = 0; k < pontas.length - 1; k++) {
      const emenda: boolean = !!(k === 0 && anterior && anterior.clipe === clipe && Math.abs(anterior.ate - inicio_s) < 0.1);
      if (emenda) {
        anterior!.ate = pontas[1];
        if (!anterior!.ids.includes(c.id)) anterior!.ids.push(c.id);
      } else r.push({ clipe, de: pontas[k], ate: pontas[k + 1], ids: [c.id] });
      anterior = emenda ? anterior : r[r.length - 1];
    }
  }
  return r;
}

/** Elenco 3D do vídeo para o validador: ids aceitos e as palavras da fala de cada bicho. */
export interface ElencoValidar { animais: string[]; objetos: string[]; principal?: string; nomes?: Record<string, string[]> }

export function validarPlano(plano: Plano, palavras: Palavra[], catalogo: Catalogo | null, modo: Modo, perfil?: Perfil | null, elenco?: ElencoValidar): Validacao {
  const erros: string[] = [];
  const avisos: string[] = [];
  const cenas = plano.cenas;
  const dur = plano.narracao.duracao_s;

  // 1. linha do tempo contínua, do zero ao fim da narração
  const ids = new Set<string>();
  cenas.forEach((c, i) => {
    if (ids.has(c.id)) erros.push(`${c.id}: id repetido`);
    ids.add(c.id);
    if (c.ate_s <= c.de_s) erros.push(`${c.id}: termina (${s1(c.ate_s)} s) antes de começar (${s1(c.de_s)} s)`);
    if (i === 0 && Math.abs(c.de_s) > 0.05) erros.push(`${c.id}: a primeira cena tem que começar em 0`);
    if (i > 0) {
      const buraco = c.de_s - cenas[i - 1].ate_s;
      if (buraco > 0.05) erros.push(`${cenas[i - 1].id}→${c.id}: buraco de ${s1(buraco)} s sem imagem`);
      if (buraco < -0.05) erros.push(`${cenas[i - 1].id}→${c.id}: cenas encavaladas por ${s1(-buraco)} s`);
    }
    if (i > 0) {
      const cortada = palavraCortada(c.de_s, palavras);
      if (cortada) erros.push(`${c.id}: a troca em ${s1(c.de_s)} s corta a palavra "${cortada.palavra}" (${s1(cortada.inicio)}–${s1(cortada.fim)} s)`);
    }
  });
  const ultima = cenas[cenas.length - 1];
  if (Math.abs(ultima.ate_s - dur) > 0.1) erros.push(`${ultima.id}: a última cena termina em ${s1(ultima.ate_s)} s, mas a narração tem ${s1(dur)} s`);

  // 2. visual: clipe existe, tem duração, gráfico é do modo
  const modelos = modo.graficos.modelos;
  const usos = new Map<string, { de: number; ate: number; id: string }[]>();
  const usar = (id: string, clipe: string, inicio: number, duracao: number) => {
    if (!catalogo) return;
    const c = catalogo.clipes.find((x) => x.arquivo === clipe);
    if (!c) return void erros.push(`${id}: o clipe "${clipe}" não está no catálogo`);
    if (inicio + duracao > c.duracao_s + 0.05) erros.push(`${id}: precisa de ${s1(duracao)} s a partir de ${s1(inicio)} s, mas "${clipe}" tem ${s1(c.duracao_s)} s`);
    const corte = c.planos.find((p) => p.de_s > inicio + 0.1 && p.de_s < inicio + duracao - 0.1);
    if (corte) avisos.push(`${id}: o trecho de "${clipe}" tem um corte do próprio clipe em ${s1(corte.de_s)} s (a cena vai mostrar duas imagens)`);
    const lista = usos.get(clipe) ?? [];
    const repetido = lista.find((u) => inicio < u.ate && inicio + duracao > u.de);
    if (repetido) avisos.push(`${id}: repete a mesma imagem de ${repetido.id} ("${clipe}")`);
    lista.push({ de: inicio, ate: inicio + duracao, id });
    usos.set(clipe, lista);
  };
  for (const c of cenas) {
    const d = c.ate_s - c.de_s;
    if (c.visual.tipo === "clipe") usar(c.id, c.visual.clipe, c.visual.inicio_s, d);
    else {
      if (modelos.length && !modelos.includes(c.visual.modelo)) erros.push(`${c.id}: o gráfico "${c.visual.modelo}" não existe no modo ${modo.nome} (tem: ${modelos.join(", ")})`);
      // a peça cabe na tela com estes dados? (mesmas contas do render)
      const layout = (LAYOUTS as Record<string, ((d: Record<string, unknown>) => import("../../graficos/layout/pecas.ts").Layout) | undefined>)[c.visual.modelo];
      const faltam = (CAMPOS_OBRIGATORIOS[c.visual.modelo] ?? modo.pecas?.[c.visual.modelo]?.obrigatorios ?? []).filter((k) => (c.visual as { dados?: Record<string, unknown> }).dados?.[k] === undefined);
      if (c.visual.modelo === "foto" && !c.visual.fundo) erros.push(`${c.id}: a foto precisa de um clipe de fundo (o quadro que vira foto)`);
      // animal 3D: só os do elenco do vídeo (sem elenco, os do catálogo); nunca bicho "provisório" no lugar de outro
      const m3d = (c.visual as { dados?: Record<string, unknown> }).dados?.modelo3d;
      const o3d = (c.visual as { dados?: Record<string, unknown> }).dados?.objeto3d;
      const okAnimais = elenco?.animais ?? CATALOGO.map((m) => m.id);
      const okObjetos = elenco?.objetos ?? [...CATALOGO.filter((m) => m.tipo === "objeto").map((m) => m.id), ...DESENHADOS];
      if (o3d !== undefined && !okObjetos.includes(String(o3d))) erros.push(`${c.id}: não tenho o objeto 3D "${o3d}" (tenho: ${okObjetos.join(", ")})`);
      if (m3d !== undefined && !okAnimais.includes(String(m3d))) erros.push(`${c.id}: o animal 3D "${m3d}" não é do elenco deste vídeo (use: ${okAnimais.join(", ")})`);
      if (m3d !== undefined && /provis[óo]ri|no lugar d|substitu/i.test(c.motivo)) erros.push(`${c.id}: nada de bicho provisório ou substituto: use o bicho do elenco ("${elenco?.principal ?? okAnimais[0]}")`);
      // outro bicho que não o do vídeo só aparece na cena em que a fala cita ele
      if (elenco?.principal && m3d !== undefined && m3d !== elenco.principal) {
        const fala = ` ${semAcento(c.fala).replace(/[^a-z0-9]+/g, " ")} `;
        const nomes = elenco.nomes?.[String(m3d)] ?? [String(m3d)];
        if (!nomes.some((n) => fala.includes(` ${semAcento(n).replace(/[^a-z0-9]+/g, " ").trim()}`))) erros.push(`${c.id}: mostra "${m3d}", mas a fala desta cena não cita esse bicho (o bicho do vídeo é "${elenco.principal}")`);
      }
      if (faltam.length) erros.push(`${c.id}: o gráfico "${c.visual.modelo}" precisa de: ${faltam.join(", ")}`);
      else if (layout) {
        try {
          const l = layout(c.visual.dados ?? {});
          for (const a of [...l.avisos, ...problemasDoLayout(l)]) avisos.push(`${c.id}: ${a}`);
        } catch (e) {
          erros.push(`${c.id}: dados do gráfico "${c.visual.modelo}" incompletos (${e instanceof Error ? e.message : e})`);
        }
      }
      if (c.visual.fundo) usar(c.id, c.visual.fundo.clipe, c.visual.fundo.inicio_s, d);
    }
  }

  // 2b. nenhuma imagem de clipe parada mais que o limite do modo (regra da pessoa: picotar antes de 3 s)
  const limite = modo.avaliacao.max_plano_clipe_s;
  if (limite) for (const t of trechosContinuos(cenas, catalogo)) {
    if (t.ate - t.de > limite + 0.05) erros.push(`${t.ids.join("+")}: ${s1(t.ate - t.de)} s seguidos da mesma imagem de "${t.clipe}" (de ${s1(t.de)} s); o limite é ${s1(limite)} s: picote (troque de plano ou de clipe)`);
  }

  // 2c. jogador citado na fala = clipe daquele jogador (regra da pessoa: falou Neymar, aparece o Neymar)
  if (catalogo) for (const e of jogadorErrado(cenas, catalogo)) erros.push(e);

  // 3. ritmo, contra o perfil de estilo do modo
  const duracoes = cenas.map((c) => c.ate_s - c.de_s);
  const ritmo = {
    cenas: cenas.length,
    mediana_s: Math.round(mediana(duracoes) * 100) / 100,
    menor_s: Math.round(Math.min(...duracoes) * 100) / 100,
    maior_s: Math.round(Math.max(...duracoes) * 100) / 100,
    trocas_por_min: Math.round(((cenas.length - 1) / (dur / 60)) * 10) / 10,
  };
  const ref = perfil?.metricas["ritmo.plano_mediana_s"];
  if (ref && (ritmo.mediana_s < ref.min * 0.75 || ritmo.mediana_s > ref.max * 1.25)) {
    avisos.push(`Ritmo: a cena típica tem ${s1(ritmo.mediana_s)} s; no perfil ${perfil!.nome} o plano típico vai de ${s1(ref.min)} a ${s1(ref.max)} s`);
  }
  for (const c of cenas) {
    const d = c.ate_s - c.de_s;
    if (d > 8) avisos.push(`${c.id}: ${s1(d)} s na mesma imagem (no estilo medido, só 3 a 5% dos planos passam de 8 s)`);
    if (d < 0.4) avisos.push(`${c.id}: só ${s1(d)} s, rápido demais para entender a imagem`);
  }
  return { erros, avisos, ritmo, max_plano_clipe_s: limite };
}
