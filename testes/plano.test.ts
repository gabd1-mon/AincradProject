import { describe, expect, it } from "vitest";
import type { Catalogo } from "../src/catalogo/catalogar.ts";
import { dividirEmFrases, falaEmTexto } from "../src/fala/frases.ts";
import { juntarNumeros, normalizar, taxaDeErro, type Palavra } from "../src/fala/transcrever.ts";
import { briefing } from "../src/plano/briefing.ts";
import { EsquemaPlano, type Plano } from "../src/plano/esquema.ts";
import { numeroDaFala, pontosDeTroca, rascunhoDePlano } from "../src/plano/rascunho.ts";
import { jogadorErrado, obrigatoriosFaltando, palavraCortada, validarPlano } from "../src/plano/validar.ts";
import { carregarModo } from "../src/modos.ts";
import type { Perfil } from "../src/perfil.ts";

const fut = carregarModo("fut");

/** Fala de mentira: cada palavra dura 0,3 s, com 0,05 s entre elas e 0,5 s depois de ponto. */
function fala(texto: string): Palavra[] {
  let t = 0;
  return texto.split(" ").map((palavra) => {
    const p = { palavra, inicio: Math.round(t * 1000) / 1000, fim: Math.round((t + 0.3) * 1000) / 1000, confianca: 0.9 };
    t += 0.35 + (/[.!?]$/.test(palavra) ? 0.45 : 0);
    return p;
  });
}

const TEXTO =
  "Em 2022, o Japão chocou o mundo. Venceu a Alemanha e a Espanha na mesma Copa do Mundo do Catar. Mas ninguém viu o plano que estava por trás disso tudo. Um plano de 50 anos.";
const palavras = fala(TEXTO);
const duracao = palavras[palavras.length - 1].fim + 0.3;

const clipe = (arquivo: string, duracao_s: number, etiquetas: string[], descricao = "") => ({
  arquivo, bytes: 1, duracao_s, largura: 1920, altura: 1080, em_pe: false, tem_audio: true, folha: "", descricao, etiquetas,
  planos: [{ de_s: 0, ate_s: duracao_s / 2, destaque: "pessoa" as const, rostos: 0, pessoas: 3, bola: true }, { de_s: duracao_s / 2, ate_s: duracao_s, destaque: "rosto" as const, rostos: 1, pessoas: 1, bola: false }],
});
const catalogo: Catalogo = {
  versao: 1,
  pasta: ".",
  clipes: [clipe("japao_alemanha.mp4", 30, ["japão", "alemanha", "copa", "comemoração"], "Japão vence a Alemanha"), clipe("espanha.mp4", 30, ["espanha"]), clipe("torcida.mp4", 60, ["torcida"])],
};
const perfil = { versao: 1, nome: "teste", criado_em: "", videos: [], metricas: { "ritmo.plano_mediana_s": { min: 1.8, max: 2.3, mediana: 2.1, valores: [] } } } as Perfil;

describe("fala", () => {
  it("divide em frases no ponto e na pausa", () => {
    const f = dividirEmFrases(palavras);
    expect(f.map((x) => x.texto)).toEqual([
      "Em 2022, o Japão chocou o mundo.",
      "Venceu a Alemanha e a Espanha na mesma Copa do Mundo do Catar.",
      "Mas ninguém viu o plano que estava por trás disso tudo.",
      "Um plano de 50 anos.",
    ]);
    expect(falaEmTexto(f)).toContain("Japão chocou");
  });
  it("frase longa demais é quebrada", () => {
    const longa = fala(Array.from({ length: 50 }, (_, i) => (i === 25 ? "meio," : "palavra")).join(" "));
    const f = dividirEmFrases(longa);
    expect(f.length).toBeGreaterThan(1);
    for (const x of f) expect(x.ate_s - x.de_s).toBeLessThanOrEqual(12);
  });
  it('junta número partido pela transcrição ("2" + ".900" vira "2.900")', () => {
    const j = juntarNumeros([
      { palavra: "anos,", inicio: 0, fim: 0.3, confianca: 1 },
      { palavra: "2", inicio: 0.4, fim: 0.5, confianca: 1 },
      { palavra: ".900", inicio: 0.5, fim: 1.2, confianca: 1 },
      { palavra: "e", inicio: 1.3, fim: 1.4, confianca: 1 },
    ]);
    expect(j.map((x) => x.palavra)).toEqual(["anos,", "2.900", "e"]);
    expect(j[1]).toMatchObject({ inicio: 0.4, fim: 1.2 });
  });

  it("taxa de erro de palavras ignora acento, maiúscula e pontuação", () => {
    expect(taxaDeErro("O Japão chocou o mundo.", "o japao chocou o mundo")).toBe(0);
    expect(taxaDeErro("um dois três quatro", "um dois quatro")).toBe(0.25);
    expect(normalizar("Copa-2050!")).toEqual(["copa", "2050"]);
  });
});

describe("rascunho automático", () => {
  const frases = dividirEmFrases(palavras);
  const plano = rascunhoDePlano({ arquivo: "narracao.wav", duracao_s: duracao }, palavras, frases, catalogo, fut, perfil);

  it("é um plano válido: do zero ao fim, sem buraco e sem cortar palavra", () => {
    EsquemaPlano.parse(plano);
    const v = validarPlano(plano, palavras, catalogo, fut, perfil);
    expect(v.erros).toEqual([]);
    expect(plano.cenas[0].de_s).toBe(0);
    expect(plano.cenas[plano.cenas.length - 1].ate_s).toBeCloseTo(duracao, 2);
  });

  it("toda troca de imagem cai no começo de uma palavra", () => {
    const inicios = new Set(palavras.map((p) => p.inicio));
    for (const c of plano.cenas.slice(1)) expect(inicios.has(c.de_s)).toBe(true);
  });

  it("segue o ritmo do perfil (troca perto de 2 s, nenhuma cena acima de 8 s)", () => {
    const d = plano.cenas.map((c) => c.ate_s - c.de_s);
    for (const x of d) expect(x).toBeLessThan(8);
    const ordenadas = [...d].sort((a, b) => a - b);
    expect(ordenadas[ordenadas.length >> 1]).toBeGreaterThan(1.2);
    expect(ordenadas[ordenadas.length >> 1]).toBeLessThan(3.2);
  });

  it("abre com máquina de escrever, número vira número grande e etiqueta escolhe o clipe", () => {
    expect(plano.cenas[0].visual).toMatchObject({ tipo: "grafico", modelo: "maquina_de_escrever" });
    const comNumero = plano.cenas.find((c) => /\b50\b/.test(c.fala))!;
    expect(comNumero.visual).toMatchObject({ tipo: "grafico", modelo: "numero_grande", dados: { numero: "50" } });
    const alemanha = plano.cenas.find((c) => /Alemanha/.test(c.fala))!;
    expect(alemanha.visual).toMatchObject({ tipo: "clipe", clipe: "japao_alemanha.mp4" });
  });

  it("pontos de troca começam em 0 e cada frase começa num ponto", () => {
    const p = pontosDeTroca(frases, palavras, 2.1);
    expect(p[0]).toBe(0);
    for (const f of frases.slice(1)) expect(p).toContain(f.de_s);
  });

  it("acha número na fala", () => {
    expect(numeroDaFala("em 2022, o Japão")).toBe("2022");
    expect(numeroDaFala("um plano de 50 anos")).toBe("50");
    expect(numeroDaFala("sem número aqui 7")).toBeNull();
  });
});

describe("validador", () => {
  const base = (): Plano => ({
    versao: 1, modo: "fut", narracao: { arquivo: "n.wav", duracao_s: 4 }, notas: [],
    cenas: [
      { id: "C01", de_s: 0, ate_s: 2, fala: "", visual: { tipo: "clipe", clipe: "torcida.mp4", inicio_s: 0 }, transicao: "corte", sons: [], motivo: "" },
      { id: "C02", de_s: 2, ate_s: 4, fala: "", visual: { tipo: "clipe", clipe: "espanha.mp4", inicio_s: 0 }, transicao: "corte", sons: [], motivo: "" },
    ],
  });
  const fala4: Palavra[] = [{ palavra: "golaço", inicio: 1.5, fim: 2.5, confianca: 1 }];

  it("plano certo passa", () => {
    expect(validarPlano(base(), [], catalogo, fut).erros).toEqual([]);
  });
  it("acha buraco, encavalado e fim errado", () => {
    const p = base();
    p.cenas[1].de_s = 2.5;
    expect(validarPlano(p, [], catalogo, fut).erros.join()).toMatch(/buraco/);
    p.cenas[1].de_s = 1.5;
    expect(validarPlano(p, [], catalogo, fut).erros.join()).toMatch(/encavaladas/);
    p.cenas[1].de_s = 2;
    p.cenas[1].ate_s = 3;
    expect(validarPlano(p, [], catalogo, fut).erros.join()).toMatch(/narração tem 4/);
  });
  it("acha troca no meio da palavra", () => {
    expect(palavraCortada(2, fala4)?.palavra).toBe("golaço");
    expect(validarPlano(base(), fala4, catalogo, fut).erros.join()).toMatch(/corta a palavra "golaço"/);
  });
  it("acha clipe que não existe, clipe curto e gráfico fora do modo", () => {
    const p = base();
    p.cenas[0].visual = { tipo: "clipe", clipe: "nao_existe.mp4", inicio_s: 0 };
    p.cenas[1].visual = { tipo: "clipe", clipe: "espanha.mp4", inicio_s: 29 };
    const e = validarPlano(p, [], catalogo, fut).erros.join("\n");
    expect(e).toMatch(/não está no catálogo/);
    expect(e).toMatch(/tem 30,0 s/);
    p.cenas[0].visual = { tipo: "grafico", modelo: "explosao_3d", dados: {} };
    expect(validarPlano(p, [], catalogo, fut).erros.join()).toMatch(/não existe no modo fut/);
  });
  it("avisa gráfico com texto que não cabe na tela", () => {
    const p = base();
    p.cenas[0].visual = { tipo: "grafico", modelo: "ranking", dados: { titulo: "Doze", itens: Array.from({ length: 12 }, (_, i) => ({ nome: `Time ${i}`, valor: i })) } };
    expect(validarPlano(p, [], catalogo, fut).avisos.join()).toMatch(/só cabem 8/);
    p.cenas[0].visual = { tipo: "grafico", modelo: "placar", dados: {} };
    expect(validarPlano(p, [], catalogo, fut).erros.join()).toMatch(/precisa de: time_a, gols_a, time_b, gols_b/);
  });

  it("regra dos 3 s: imagem de clipe contínua mais longa é erro; picotada passa", () => {
    expect(fut.avaliacao.max_plano_clipe_s).toBe(3);
    // espanha.mp4 tem 30 s com um corte em 15 s
    const p = base();
    p.cenas[1].visual = { tipo: "clipe", clipe: "espanha.mp4", inicio_s: 2 };
    p.cenas[1].ate_s = 6;
    p.narracao.duracao_s = 6;
    expect(validarPlano(p, [], catalogo, fut).erros.join()).toMatch(/C02: 4,0 s seguidos da mesma imagem/);
    // a mesma cena atravessando o corte do clipe em 15 s: 2 s + 2 s, passa
    p.cenas[1].visual = { tipo: "clipe", clipe: "espanha.mp4", inicio_s: 13 };
    expect(validarPlano(p, [], catalogo, fut).erros).toEqual([]);
    // duas cenas que continuam o mesmo trecho sem pulo contam juntas (2 + 2 = 4 s)
    const q = base();
    q.cenas[0].visual = { tipo: "clipe", clipe: "espanha.mp4", inicio_s: 0 };
    q.cenas[1].visual = { tipo: "clipe", clipe: "espanha.mp4", inicio_s: 2 };
    expect(validarPlano(q, [], catalogo, fut).erros.join()).toMatch(/C01\+C02: 4,0 s seguidos/);
    // picotando para outro trecho do mesmo clipe, passa
    q.cenas[1].visual = { tipo: "clipe", clipe: "espanha.mp4", inicio_s: 20 };
    const v = validarPlano(q, [], catalogo, fut);
    expect(v.erros).toEqual([]);
    expect(briefing(q, v, catalogo)).toMatch(/Regra dos 3,0 s aplicada/);
  });

  it("avisa imagem repetida, cena parada demais e ritmo fora do perfil", () => {
    const p = base();
    p.cenas[1].visual = { tipo: "clipe", clipe: "torcida.mp4", inicio_s: 1 };
    expect(validarPlano(p, [], catalogo, fut).avisos.join()).toMatch(/repete a mesma imagem/);
    const longo = base();
    longo.narracao.duracao_s = 20;
    longo.cenas[1].ate_s = 20;
    const v = validarPlano(longo, [], catalogo, fut, perfil);
    expect(v.avisos.join("\n")).toMatch(/na mesma imagem/);
    expect(v.avisos.join("\n")).toMatch(/Ritmo/);
  });
});

describe("briefing", () => {
  it("tem uma linha por cena, o resumo e o próximo passo", () => {
    const frases = dividirEmFrases(palavras);
    const plano = rascunhoDePlano({ arquivo: "narracao.wav", duracao_s: duracao }, palavras, frases, catalogo, fut, perfil);
    const b = briefing(plano, validarPlano(plano, palavras, catalogo, fut, perfil), catalogo);
    for (const c of plano.cenas) expect(b).toContain(`| ${c.id} |`);
    expect(b).toContain("## Resumo");
    expect(b).toContain("texto vermelho sendo digitado");
    expect(b).toContain("Próximo passo");
  });
});

describe("jogador citado = clipe dele", () => {
  const plano = (de: number) => ({ de_s: de, ate_s: de + 5, destaque: "pessoa" as const, rostos: 0, pessoas: 1, bola: false });
  const catalogo = {
    versao: 1 as const, pasta: "x",
    clipes: [
      { arquivo: "neymar.mp4", bytes: 1, duracao_s: 10, largura: 1920, altura: 1080, em_pe: false, tem_audio: true, planos: [plano(0)], folha: "", descricao: "pênalti", etiquetas: ["Neymar", "paradinha"] },
      { arquivo: "jorginho.mp4", bytes: 1, duracao_s: 10, largura: 1920, altura: 1080, em_pe: false, tem_audio: true, planos: [plano(0)], folha: "", descricao: "pênalti", etiquetas: ["Jorginho", "paradinha"] },
    ],
  };
  const cena = (clipe: string) => ({ id: "C01", de_s: 0, ate_s: 2, fala: "a paradinha do Neymar", visual: { tipo: "clipe" as const, clipe, inicio_s: 1 }, transicao: "corte" as const, sons: [], motivo: "" });
  it("acusa outro jogador e aceita o certo", () => {
    expect(jogadorErrado([cena("jorginho.mp4")] as never, catalogo)).toHaveLength(1);
    expect(jogadorErrado([cena("neymar.mp4")] as never, catalogo)).toHaveLength(0);
  });
});

describe("clipe obrigatório (plataforma)", () => {
  const cena = (id: string, de_s: number, ate_s: number, visual: Plano["cenas"][number]["visual"]) => ({ id, de_s, ate_s, fala: "", visual, transicao: "corte" as const, sons: [], motivo: "" });
  const cenas = [cena("c1", 0, 2, { tipo: "clipe", clipe: "a.mp4", inicio_s: 0 }), cena("c2", 2, 4, { tipo: "grafico", modelo: "foto", dados: {}, fundo: { clipe: "b.mp4", inicio_s: 1 } })];
  it("aceita o clipe na frase, como clipe ou como fundo", () => {
    expect(obrigatoriosFaltando(cenas, [{ clipe: "a.mp4", de_s: 0.5, ate_s: 1.5, frase: "x" }, { clipe: "b.mp4", de_s: 2.5, ate_s: 3, frase: "y" }])).toEqual([]);
  });
  it("reclama quando o clipe está fora da frase", () => {
    expect(obrigatoriosFaltando(cenas, [{ clipe: "a.mp4", de_s: 2.5, ate_s: 3.5, frase: "y" }])).toHaveLength(1);
  });
});
