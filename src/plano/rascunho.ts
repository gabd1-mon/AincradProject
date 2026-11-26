// Rascunho automático do plano de cenas: um ponto de partida para o Claude melhorar, não a edição final.
// - Corta a narração no ritmo do perfil do modo (plano típico de documentário de futebol: ~2 s), sempre no começo de palavra
//   e de preferência no fim de frase.
// - Escolhe a imagem de cada cena pelas etiquetas do catálogo que batem com as palavras da fala.
// - Número na fala vira número grande; a primeira frase vira texto de máquina de escrever (gancho).
import type { Catalogo, Clipe } from "../catalogo/catalogar.ts";
import type { Frase } from "../fala/frases.ts";
import { normalizar, type Palavra } from "../fala/transcrever.ts";
import type { Modo } from "../modos.ts";
import type { Perfil } from "../perfil.ts";
import type { Cena, Plano, Visual } from "./esquema.ts";

const PALAVRAS_VAZIAS = new Set(
  "a o as os um uma uns umas de do da dos das em no na nos nas por para pra com sem que e ou mas se ao aos à às é foi ser era são isso esse essa este esta ele ela eles elas seu sua mais muito já não sim como quando onde porque também só".split(" "),
);

export const palavrasChave = (texto: string) => normalizar(texto).filter((p) => p.length > 2 && !PALAVRAS_VAZIAS.has(p));

/**
 * Onde trocar de imagem: começa em cada frase e, dentro de frase longa, a cada ~`alvo` segundos, sempre no
 * começo de uma palavra. Nenhuma cena com menos de 60% do alvo (exceto se a frase inteira for curta).
 */
export function pontosDeTroca(frases: Frase[], palavras: Palavra[], alvo: number): number[] {
  const pontos: number[] = [0];
  frases.forEach((f, k) => {
    if (k > 0) pontos.push(palavras[f.primeira].inicio);
    let ultimo = k === 0 ? 0 : palavras[f.primeira].inicio;
    const fimFrase = k + 1 < frases.length ? palavras[frases[k + 1].primeira].inicio : f.ate_s;
    for (let i = f.primeira + 1; i <= f.ultima; i++) {
      const t = palavras[i].inicio;
      if (t - ultimo >= alvo && fimFrase - t >= 0.6 * alvo) {
        pontos.push(t);
        ultimo = t;
      }
    }
  });
  return [...new Set(pontos.map((p) => Math.round(p * 1000) / 1000))].sort((a, b) => a - b);
}

/** Número que vale destacar na tela (ano, placar, quantidade): só algarismos, 2 ou mais dígitos. */
export function numeroDaFala(fala: string): string | null {
  const m = fala.match(/\b\d[\d.,]*\d\b|\b\d{2,}\b/);
  return m ? m[0] : null;
}

interface Escolhedor {
  escolher(fala: string, duracao: number): { clipe: Clipe; inicio: number; motivo: string } | null;
}

/** Assunto do vídeo: palavras-chave que aparecem 2 vezes ou mais na narração inteira. */
export function temaDaNarracao(palavras: Palavra[]): Set<string> {
  const conta = new Map<string, number>();
  for (const p of palavrasChave(palavras.map((x) => x.palavra).join(" "))) conta.set(p, (conta.get(p) ?? 0) + 1);
  return new Set([...conta].filter(([, n]) => n >= 2).map(([p]) => p));
}

/**
 * Escolhe clipe pelas etiquetas: palavra da própria cena vale 3, palavra do assunto do vídeo vale 1 (para a
 * imagem de apoio ser do tema, e não qualquer uma). Não repete trecho; empate vai para o clipe menos usado.
 */
export function escolhedorDeClipes(catalogo: Catalogo, tema: Set<string> = new Set()): Escolhedor {
  const usado = new Map<string, number>(); // clipe → até onde já foi usado (segundos)
  const vezes = new Map<string, number>();
  return {
    escolher(fala, duracao) {
      const chave = new Set(palavrasChave(fala));
      const candidatos = catalogo.clipes
        .map((c) => {
          const termos = new Set(palavrasChave(`${c.descricao} ${c.etiquetas.join(" ")}`));
          const bate = [...chave].filter((p) => termos.has(p));
          const doTema = [...tema].filter((p) => termos.has(p) && !bate.includes(p));
          return { c, bate, doTema, nota: 3 * bate.length + doTema.length, sobra: c.duracao_s - (usado.get(c.arquivo) ?? 0) };
        })
        .filter((x) => x.sobra >= duracao)
        .sort((a, b) => b.nota - a.nota || (vezes.get(a.c.arquivo) ?? 0) - (vezes.get(b.c.arquivo) ?? 0));
      const melhor = candidatos[0];
      if (!melhor) return null;
      const c = melhor.c;
      // próximo plano do clipe ainda não usado que caiba a cena inteira (uma imagem só, sem corte no meio)
      const desde = usado.get(c.arquivo) ?? 0;
      const plano =
        c.planos.find((p) => p.de_s >= desde - 1e-6 && p.ate_s - p.de_s >= duracao) ??
        c.planos.find((p) => p.ate_s - Math.max(p.de_s, desde) >= duracao) ??
        c.planos.find((p) => p.ate_s > desde) ??
        c.planos[0];
      const inicio = Math.min(Math.max(desde, plano.de_s), Math.max(0, c.duracao_s - duracao));
      usado.set(c.arquivo, inicio + duracao);
      vezes.set(c.arquivo, (vezes.get(c.arquivo) ?? 0) + 1);
      const motivo = melhor.bate.length
        ? `a fala fala de "${melhor.bate.join(", ")}" e o clipe mostra isso`
        : melhor.doTema.length
          ? `imagem de apoio do assunto do vídeo (${melhor.doTema.join(", ")})`
          : `nenhuma etiqueta bateu; imagem de apoio (clipe menos usado)`;
      return { clipe: c, inicio: Math.round(inicio * 1000) / 1000, motivo };
    },
  };
}

export function rascunhoDePlano(
  narracao: { arquivo: string; duracao_s: number },
  palavras: Palavra[],
  frases: Frase[],
  catalogo: Catalogo,
  modo: Modo,
  perfil?: Perfil | null,
): Plano {
  const alvo = perfil?.metricas["ritmo.plano_mediana_s"]?.mediana ?? 2.5;
  const modelos = modo.graficos.modelos;
  const pontos = pontosDeTroca(frases, palavras, alvo);
  const bordas = [...pontos, narracao.duracao_s];
  const escolhedor = escolhedorDeClipes(catalogo, temaDaNarracao(palavras));
  const notas: string[] = [`Rascunho automático: troca de imagem a cada ~${alvo.toFixed(1).replace(".", ",")} s (plano típico do perfil), sempre no começo de palavra.`];
  const cenas: Cena[] = [];
  for (let i = 0; i < bordas.length - 1; i++) {
    const de = bordas[i], ate = bordas[i + 1];
    const fala = palavras.filter((p) => p.inicio >= de - 1e-6 && p.inicio < ate - 1e-6).map((p) => p.palavra).join(" ");
    const id = `C${String(i + 1).padStart(2, "0")}`;
    let visual: Visual | null = null;
    let motivo = "";
    let transicao: Cena["transicao"] = "corte";
    const numero = numeroDaFala(fala);
    if (i === 0 && modelos.includes("maquina_de_escrever")) {
      visual = { tipo: "grafico", modelo: "maquina_de_escrever", dados: { texto: fala.toUpperCase() } };
      motivo = "gancho: a primeira frase digitada na tela, como os documentários de futebol abrem";
    } else if (numero && modelos.includes("numero_grande")) {
      const fundo = escolhedor.escolher(fala, ate - de);
      visual = { tipo: "grafico", modelo: "numero_grande", dados: { numero: numero }, ...(fundo ? { fundo: { clipe: fundo.clipe.arquivo, inicio_s: fundo.inicio } } : {}) };
      motivo = `a fala tem o número ${numero}: número grande na tela`;
      transicao = "zoom";
    } else {
      const e = escolhedor.escolher(fala, ate - de);
      if (e) {
        visual = { tipo: "clipe", clipe: e.clipe.arquivo, inicio_s: e.inicio };
        motivo = e.motivo;
      }
    }
    if (!visual) {
      visual = { tipo: "grafico", modelo: modelos.includes("maquina_de_escrever") ? "maquina_de_escrever" : modelos[0] ?? "texto", dados: { texto: fala.toUpperCase() } };
      motivo = "acabou o clipe livre: texto na tela";
    }
    cenas.push({ id, de_s: Math.round(de * 1000) / 1000, ate_s: Math.round(ate * 1000) / 1000, fala, visual, transicao, sons: [], motivo });
  }
  return { versao: 1, modo: modo.nome, narracao, cenas, notas };
}
