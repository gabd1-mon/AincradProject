import { describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Frase } from "../src/fala/frases.ts";
import type { Pedido } from "../src/produzir/claude.ts";
import { EsquemaRoteiro, falaLimpa, faixaDoMolde, frasesNumeradas, lerResposta, medirFala, montarRoteiro, notasEmTexto, pedidoRoteiro, regrasRoteirista, resumoEstrutura, roteiroDoMolde, roteirista } from "../src/roteiro/roteiro.ts";

const fr = (de: number, ate: number, texto: string, k = 0): Frase => ({ id: `F${k}`, de_s: de, ate_s: ate, texto, primeira: 0, ultima: 0 });
const FALA = [
  fr(0, 2.5, "Você é um jumento preto e isso não é xingamento."),
  fr(3, 6, "Te chamam assim pela cor do pelo."),
  fr(6.5, 10, "Suas orelhas dissipam o calor do sertão."),
  fr(10.5, 14, "Mas o segredo mesmo está nos seus cascos."),
  fr(14.5, 18, "Eles aguentam pedra, terra e calor."),
  fr(18.5, 21, "Segue para ver o próximo bicho."),
];
const falso = (texto: string, pedidos: Pedido[] = []) => async (p: Pedido) => (pedidos.push(p), { texto, uso: {} as never });
const RESP_ESTRUTURA = JSON.stringify({ blocos: [{ nome: "Gancho", funcao: "choque", de: 1 }, { nome: "Corpo", funcao: "explica", de: 3 }, { nome: "Chamada", funcao: "pede", de: 6 }], virada: 4, chamada: 6, tipo_chamada: "seguir", tom: "íntimo, 2ª pessoa", formula: "choque → explica → virada → chamada" });

describe("estrutura de roteiro do molde", () => {
  it("mede gancho, frases e chamada só no código", () => {
    const m = medirFala(FALA);
    expect(m.gancho.texto).toMatch(/^Você é um jumento/);
    expect(m.gancho.ate_s).toBe(2.5);
    expect(m.frases.total).toBe(6);
    expect(m.chamada?.texto).toMatch(/Segue/);
    expect(m.palavras_por_s).toBeGreaterThan(1);
  });

  it("junta a resposta do Claude: blocos em tempos, virada em parte do vídeo", () => {
    const r = montarRoteiro("3d", "ref.mp4", FALA, JSON.parse(RESP_ESTRUTURA));
    expect(EsquemaRoteiro.parse(r)).toBeTruthy();
    expect(r.blocos.map((b) => [b.nome, b.de_s, b.ate_s, b.frases])).toEqual([["Gancho", 0, 6, 2], ["Corpo", 6.5, 18, 3], ["Chamada", 18.5, 21, 1]]);
    expect(r.virada).toMatchObject({ em_s: 10.5, parte: 0.5 });
    expect(r.chamada?.tipo).toBe("seguir");
  });

  it("ignora número de frase inválido", () => {
    const r = montarRoteiro("x", "r", FALA, { blocos: [{ nome: "A", de: 1 }, { nome: "B", de: 99 }], virada: 0 });
    expect(r.blocos).toHaveLength(1);
    expect(r.virada).toBeNull();
    expect(r.chamada?.tipo).toBe("pedido"); // a do código
  });

  it("referência longa vai só com o começo e o fim", () => {
    const muitas = Array.from({ length: 200 }, (_, i) => fr(i, i + 0.9, `frase ${i + 1}`));
    const t = frasesNumeradas(muitas, 80);
    expect(t.split("\n")).toHaveLength(81);
    expect(t).toContain("200. [");
    expect(t).not.toContain("100. [");
  });

  it("grava roteiro.json do molde com transcrição falsa (sem Whisper)", async () => {
    const d = mkdtempSync(join(tmpdir(), "rot-"));
    writeFileSync(join(d, "molde.json"), JSON.stringify({ nome: "teste" }));
    writeFileSync(join(d, "ref.mp4"), "x");
    const palavras = FALA.flatMap((f) => f.texto.split(" ").map((p, i, a) => ({ palavra: p, inicio: f.de_s + ((f.ate_s - f.de_s) * i) / a.length, fim: f.de_s + ((f.ate_s - f.de_s) * (i + 1)) / a.length, confianca: 1 })));
    const t = { modelo: "x", dispositivo: "cpu", idioma: "pt", duracao_s: 21, segundos_gastos: 0, segmentos: [{ inicio: 0, fim: 21, texto: "", palavras }] };
    const pedidos: Pedido[] = [];
    const r = await roteiroDoMolde(d, falso(RESP_ESTRUTURA, pedidos), { transcrever: async () => t });
    expect(r?.blocos).toHaveLength(3);
    expect(existsSync(join(d, "roteiro.json"))).toBe(true);
    expect(pedidos[0].modelo).toBe("sonnet");
    expect(pedidos[0].tarefa).toContain("1. [0:00.0] Você é um jumento");
    rmSync(d, { recursive: true, force: true });
  });

  it("referência sem fala: não grava nada", async () => {
    const d = mkdtempSync(join(tmpdir(), "rot-"));
    writeFileSync(join(d, "molde.json"), JSON.stringify({ nome: "musica" }));
    mkdirSync(join(d, "medida"));
    const t = { modelo: "x", dispositivo: "cpu", idioma: "pt", duracao_s: 5, segundos_gastos: 0, segmentos: [] };
    expect(await roteiroDoMolde(d, falso("{}"), { video: join(d, "v.mp4"), transcrever: async () => t })).toBeNull();
    expect(existsSync(join(d, "roteiro.json"))).toBe(false);
    rmSync(d, { recursive: true, force: true });
  });
});

describe("agente roteirista viral", () => {
  const estrutura = montarRoteiro("3d-explicativo", "ref.mp4", FALA, JSON.parse(RESP_ESTRUTURA));

  it("regras fixas vêm da skill, sem o 'como usar'", () => {
    const r = regrasRoteirista();
    expect(r).toContain("Gancho em até 3 s");
    expect(r).not.toContain("## Como usar");
    expect(regrasRoteirista()).toBe(r); // igual toda vez: entra em cache
  });

  it("faixa de segundos por frase vem do ritmo do molde", () => {
    expect(faixaDoMolde({ cena_min_s: 3, cena_max_s: 8, alvo: "3 a 5 s" })).toEqual([3, 5]);
    expect(faixaDoMolde({ cena_min_s: 2, cena_max_s: 8 })).toEqual([2, 5]);
    expect(faixaDoMolde()).toEqual([2, 5]);
  });

  it("pedido curto: só o resumo da estrutura, com o modelo barato", () => {
    const p = pedidoRoteiro({ acao: "remodelar", molde: { nome: "3d-explicativo", ritmo: { alvo: "3 a 5 s" } }, estrutura, texto: "O camelo guarda gordura na corcova." });
    expect(p.modelo).toBe("sonnet");
    expect(p.ponto).toBe("roteiro-remodelar");
    expect(p.tarefa).toContain("REMODELAR");
    expect(p.tarefa).toContain("Virada em 50%");
    expect(p.tarefa).toContain("3 a 5 s");
    expect(p.tarefa).toContain("O camelo guarda gordura");
    expect(p.tarefa.length).toBeLessThan(2500);
  });

  it("escrever pede tema; remodelar pede texto", () => {
    expect(() => pedidoRoteiro({ acao: "escrever", molde: { nome: "a" }, estrutura: null })).toThrow(/tema/);
    expect(() => pedidoRoteiro({ acao: "melhorar", molde: { nome: "a" }, estrutura: null, texto: "  " })).toThrow(/roteiro/);
    expect(pedidoRoteiro({ acao: "escrever", molde: { nome: "a" }, estrutura: null, tema: "capivara" }).tarefa).toContain("TEMA: capivara");
    expect(resumoEstrutura(null)).toMatch(/padrão/);
  });

  it("lê a resposta e marca frase fora do ritmo", () => {
    const longa = Array(30).fill("palavra").join(" ");
    const r = lerResposta("aqui: " + JSON.stringify({ frases: ["Você sabia que o camelo não guarda água?", longa, "Oi."], notas: { gancho: "frase 1", virada: "2", chamada: "nenhuma", mudancas: "cortei a introdução" } }) + " fim", 2.6, [3, 5]);
    expect(r.frases.map((f) => f.fora)).toEqual([null, "longa", "curta"]);
    expect(r.notas.mudancas).toEqual(["cortei a introdução"]);
    expect(r.texto.split("\n")).toHaveLength(3);
    expect(() => lerResposta('{"frases": []}')).toThrow(/frases/);
  });

  it("texto limpo para o ElevenLabs: sem marcador, markdown, emoji nem aspas; símbolos por extenso", () => {
    expect(falaLimpa("[GANCHO] **Você** sabia disso? 🔥")).toBe("Você sabia disso?");
    expect(falaLimpa("Virada: mas o segredo está nos cascos.")).toBe("mas o segredo está nos cascos.");
    expect(falaLimpa("1. Ele anda “3.000” km [CONFERIR: distância].")).toBe("Ele anda 3 mil quilômetros.");
    expect(falaLimpa("Cresceu 40% e custou R$ 50, 1.000.000 de vezes & mais")).toBe("Cresceu 40 por cento e custou 50 reais, 1 milhão de vezes e mais");
    expect(falaLimpa("Então, jumento preto... você aguenta.")).toBe("Então, jumento preto... você aguenta.");
    const r = lerResposta(JSON.stringify({ frases: ["# [BLOCO 1] Oi, tudo bem com você hoje aqui?", "🔥"], notas: { conferir: ["dado X"] } }));
    expect(r.texto).toBe("Oi, tudo bem com você hoje aqui?");
    expect(r.texto).not.toMatch(/notas|conferir/i);
    expect(notasEmTexto(r)).toContain("dado X");
  });

  it("roteirista: uma chamada por pedido", async () => {
    const pedidos: Pedido[] = [];
    const r = await roteirista({ acao: "melhorar", molde: { nome: "a" }, estrutura, texto: "texto" }, falso('{"frases":["Uma frase com umas oito palavras aqui dentro."],"notas":{}}', pedidos));
    expect(pedidos).toHaveLength(1);
    expect(r.frases[0].fora).toBeNull();
  });
});
