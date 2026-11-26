import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Palavra } from "../src/fala/transcrever.ts";
import type { Chamador } from "../src/produzir/claude.ts";
import { expandir } from "../src/produzir/compacto.ts";
import { aplicarRemendo, aplicarVariante, comTrava, consertar, guardado, mapaPalavras, pedirVariantes, preverCusto, reaproveitar } from "../src/produzir/economia.ts";

const uso = (usd: number) => ({ entrada: 1, saida: 10, cache_lido: 0, cache_criado: 0, custo_usd: usd, segundos: 1 });
const contando = (texto = "ok", usd = 0.01) => {
  const c: { vezes: number; chamar: Chamador } = { vezes: 0, chamar: async () => (c.vezes++, { texto, uso: uso(usd) }) };
  return c;
};
const palavras: Palavra[] = Array.from({ length: 12 }, (_, i) => ({ palavra: `p${i}`, inicio: i * 0.5, fim: i * 0.5 + 0.4, confianca: 0.9 }));

describe("resposta guardada", () => {
  it("pergunta igual não chama o Claude de novo (0 token); pergunta diferente chama", async () => {
    const dir = mkdtempSync(join(tmpdir(), "eco-"));
    const c = contando("resposta");
    const g = guardado(dir, c.chamar);
    const p = { ponto: "plano", regras: "R", tarefa: "T" };
    expect((await g(p)).uso.custo_usd).toBe(0.01);
    const de_novo = await g(p);
    expect(de_novo).toMatchObject({ texto: "resposta", uso: { custo_usd: 0, saida: 0 } });
    await g({ ...p, tarefa: "T2" });
    expect(c.vezes).toBe(2);
  });
  it("imagem trocada na pasta lida muda a chave", async () => {
    const dir = mkdtempSync(join(tmpdir(), "eco-"));
    const fotos = mkdtempSync(join(tmpdir(), "fotos-"));
    writeFileSync(join(fotos, "a.jpg"), "1");
    const c = contando();
    const g = guardado(dir, c.chamar);
    const p = { ponto: "clipes", regras: "R", tarefa: "T", ler: [fotos] };
    await g(p);
    writeFileSync(join(fotos, "a.jpg"), "22");
    await g(p);
    expect(c.vezes).toBe(2);
  });
});

describe("remendo da lista", () => {
  it("troca a linha do mesmo número, apaga com -N, insere nova e mantém a ordem", () => {
    const lista = "0 | c 0 1 | | a\n4 | c 1 1 | | b\nT 4 epico\n8 | g numero_grande {} | | c";
    const r = aplicarRemendo(lista, "4 | g placar {} | | b2\n-8\n6 | c 0 3 | | nova");
    expect(r.split("\n")).toEqual(["0 | c 0 1 | | a", "4 | g placar {} | | b2", "T 4 epico", "6 | c 0 3 | | nova"]);
  });
  it("aceita [n] na 1ª coluna e ignora cerca de código", () => {
    expect(aplicarRemendo("0 | c 0 1 | | a", "```\n[0] | c 1 2 | | x\n```")).toBe("[0] | c 1 2 | | x");
  });
});

describe("consertos no código", () => {
  const p = expandir("0 | g numero_grnde {} | | a\n4 | c 0 9 | | b", palavras, ["a.mp4"], 6, "n.wav");
  it("peça com nome quase certo vira a do kit; nome longe fica (o validador avisa)", () => {
    const r = consertar(p, ["numero_grande", "placar"], () => undefined);
    expect(r.cenas[0].visual).toMatchObject({ modelo: "numero_grande" });
    const longe = consertar(expandir("0 | g xyz {} | | a", palavras, ["a.mp4"], 6, "n.wav"), ["numero_grande", "placar"], () => undefined);
    expect(longe.cenas[0].visual).toMatchObject({ modelo: "xyz" });
  });
  it("clipe que acaba antes da cena volta o início para caber", () => {
    const r = consertar(p, ["numero_grande"], () => 10, 3);
    expect(r.cenas[1].visual).toMatchObject({ tipo: "clipe", inicio_s: 6.95 });
    // clipe mais curto que a cena: não tem conserto, fica para o Claude
    expect(consertar(p, ["numero_grande"], () => 2, 3).cenas[1].visual).toMatchObject({ inicio_s: 9 });
  });
});

describe("reaproveitar o plano", () => {
  const velhas = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const lista = "0 | c 0 1 | | A\n3 | c 1 1 | | B\nT 3 epico\n6 | c 2 1 | | C";
  it("mapa de palavras acha o que ficou", () => {
    expect(mapaPalavras(["a", "b", "c"], ["a", "x", "c"])).toEqual([0, -1, 2]);
  });
  it("fala igual: tudo fica, nenhum trecho para o Claude", () => {
    expect(reaproveitar(lista, velhas, velhas)).toEqual({ manter: lista, faixas: [] });
  });
  it("troca de palavra no meio: só a cena dela volta para o Claude; as outras mudam de número", () => {
    // x y entram depois de c: A e C ficam, B anda 2 palavras, só x y vão para o Claude
    const r = reaproveitar(lista, velhas, ["a", "b", "c", "x", "y", "d", "e", "f", "g", "h"]);
    expect(r.manter.split("\n")).toEqual(["0 | c 0 1 | | A", "5 | c 1 1 | | B", "T 5 epico", "8 | c 2 1 | | C"]);
    expect(r.faixas).toEqual([[3, 4]]);
  });
  it("palavra trocada dentro da cena: a cena sai e o trecho dela vira faixa", () => {
    const r = reaproveitar(lista, velhas, ["a", "b", "c", "d", "Z", "f", "g", "h"]);
    expect(r.manter.split("\n")).toEqual(["0 | c 0 1 | | A", "T 3 epico", "6 | c 2 1 | | C"]);
    expect(r.faixas).toEqual([[3, 5]]);
  });
});

describe("custo previsto e trava", () => {
  it("média por ponto, sem contar resposta guardada", () => {
    const f = join(mkdtempSync(join(tmpdir(), "eco-")), "custo.jsonl");
    writeFileSync(f, [{ ponto: "plano", ...uso(0.04) }, { ponto: "plano", ...uso(0.06) }, { ponto: "plano", ...uso(0) }].map((x) => JSON.stringify(x)).join("\n"));
    expect(preverCusto([f]).plano).toMatchObject({ usd: 0.05, vezes: 2 });
  });
  it("chamada pelo Hermes (sem US$) entra na média pelos tokens", () => {
    const f = join(mkdtempSync(join(tmpdir(), "eco-")), "custo.jsonl");
    writeFileSync(f, [{ ponto: "plano", ...uso(0), entrada: 1000, saida: 200, ia: "hermes" }, { ponto: "plano", ...uso(0) }].map((x) => JSON.stringify(x)).join("\n"));
    expect(preverCusto([f]).plano).toMatchObject({ usd: 0, tokens: 1200, vezes: 1 });
  });
  it("para antes da chamada que passaria do limite", async () => {
    const c = contando("x", 0.05);
    const t = comTrava(0.08, { plano: { usd: 0.05 } }, c.chamar);
    await t({ ponto: "plano", regras: "", tarefa: "" });
    await expect(t({ ponto: "plano", regras: "", tarefa: "" })).rejects.toThrow(/trava de gasto/);
    expect(c.vezes).toBe(1);
  });
});

describe("variantes em lote", () => {
  const plano = expandir("0 | c 0 1 | texto=GANCHO | a\n4 | c 0 1 | texto=MEIO | b\n10 | c 0 1 | | c", palavras, ["a.mp4"], 6, "n.wav");
  it("uma chamada só gera N variantes e muda só a abertura", async () => {
    const c = contando(`[{"C01":"UM","C03":"fora"},{"C01":"DOIS","C02":"MEIO2"}]`);
    const vs = await pedirVariantes(plano, 2, c.chamar, "R", 1);
    expect(c.vezes).toBe(1);
    expect(vs.map((v) => v.cenas.map((x) => x.texto_na_tela))).toEqual([["UM", "MEIO", undefined], ["DOIS", "MEIO", undefined]]);
  });
  it("aplicarVariante não mexe nas outras cenas", () => {
    expect(aplicarVariante(plano, { C02: "X" }).cenas[0]).toBe(plano.cenas[0]);
  });
});

describe("linha de produção com plano guardado", () => {
  it("2ª rodada com a mesma fala não pede o plano de novo; fala mudada pede só o trecho", async () => {
    const { produzir } = await import("../src/produzir/produzir.ts");
    const projeto = mkdtempSync(join(tmpdir(), "prod-"));
    const fala = (ws: string[]) => ({ modelo: "t", dispositivo: "cpu", segundos_gastos: 0, idioma: "pt", duracao_s: ws.length * 0.5, segmentos: [{ inicio: 0, fim: ws.length * 0.5, texto: ws.join(" "), palavras: ws.map((w, i) => ({ palavra: w, inicio: i * 0.5, fim: i * 0.5 + 0.4, confianca: 0.9 })) }] });
    const gravar = (ws: string[]) => writeFileSync(join(projeto, "transcricao_decupada.json"), JSON.stringify(fala(ws)));
    for (const f of ["narracao.wav", "narracao_decupada.wav", "transcricao.json"]) writeFileSync(join(projeto, f), "x");
    const pontos: string[] = [];
    const chamar: Chamador = async (p) => {
      pontos.push(p.ponto);
      const texto = p.ponto === "plano" ? "0 | g numero_grande {\"numero\":\"10\"} | | a\n6 | g numero_grande {\"numero\":\"20\"} | | b" : p.ponto === "plano_trecho" ? "3 | g numero_grande {\"numero\":\"30\"} | | novo" : "";
      return { texto, uso: uso(0.01) };
    };
    const ws = Array.from({ length: 12 }, (_, i) => `w${i}`);
    gravar(ws);
    await produzir({ projeto, chamar, rodar: () => {} }).catch(() => {});
    await produzir({ projeto, chamar, rodar: () => {} }).catch(() => {});
    expect(pontos.filter((p) => p.startsWith("plano"))).toEqual(["plano"]);
    gravar(ws.map((w, i) => (i === 3 ? "trocada" : w)));
    await produzir({ projeto, chamar, rodar: () => {} }).catch(() => {});
    expect(pontos.filter((p) => p.startsWith("plano"))).toEqual(["plano", "plano_trecho"]);
  });
});

describe("lista em número de palavra", () => {
  it("numerarLista troca a palavra pelo número e conserta a peça de kit de uma peça só", async () => {
    const { numerarLista, consertarLista } = await import("../src/produzir/economia.ts");
    const ws = ["Você", "sabia", "que", "o", "jumento", "anda"];
    expect(numerarLista("T Você informativo\nVocê | g x {} | | a\njumento | c 0 1 | | b", ws)).toBe("T 0 informativo\n0 | g x {} | | a\n4 | c 0 1 | | b");
    expect(consertarLista("0 | g burro {\"a\":1} | | x\n4 | g {\"b\":2} | | y", ["lv_animal3d"])).toBe("0 | g lv_animal3d {\"a\":1} | | x\n4 | g lv_animal3d {\"b\":2} | | y");
    expect(aplicarRemendo("palavra | c 0 1 | | a\noutra | c 0 1 | | b", "")).toContain("outra");
  });
  it("comentário da IA no meio da lista sai e a cena repetida vale a última (cervo: era a lista inteira reescrita)", async () => {
    const { consertarLista } = await import("../src/produzir/economia.ts");
    const lista = "0 | g lv_animal3d {\"a\":1} | | x\nCorrigindo um erro de digitação: na cena \"Em\", o campo modelo3d\nCorrigindo de novo: x | y\n4 | g lv_animal3d {\"b\":2} | | y";
    expect(consertarLista(lista, ["lv_animal3d"])).toBe("0 | g lv_animal3d {\"a\":1} | | x\n4 | g lv_animal3d {\"b\":2} | | y");
    const p = expandir("0 | c 0 0 | | a\n3 | c 0 1 | | velha\n3 | c 0 2 | | nova", palavras, ["a.mp4"], 6, "n.wav");
    expect(p.cenas.map((c) => c.motivo)).toEqual(["a", "nova"]);
  });
});

describe("variantes: texto dentro da peça", () => {
  it("troca dados.texto quando a cena não tem texto na tela", () => {
    const p = expandir("0 | g lv_animal3d {\"texto\":\"JUMENTO\"} | | a", palavras, ["a.mp4"], 6, "n.wav");
    expect(aplicarVariante(p, { C01: "BURRO" }).cenas[0].visual).toMatchObject({ dados: { texto: "BURRO" } });
  });
});

describe("pedido novo", () => {
  it("novo: true chama o Claude mesmo com a resposta guardada", async () => {
    const dir = mkdtempSync(join(tmpdir(), "eco-"));
    const c = contando();
    const g = guardado(dir, c.chamar);
    await g({ ponto: "plano", regras: "R", tarefa: "T" });
    await g({ ponto: "plano", regras: "R", tarefa: "T", novo: true });
    expect(c.vezes).toBe(2);
  });
});
