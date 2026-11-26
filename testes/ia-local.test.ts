import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { chamarLocal, estadoLocal } from "../src/produzir/claude.ts";

const resposta = (corpo: unknown, ok = true) => (async () => ({ ok, status: ok ? 200 : 404, json: async () => corpo })) as unknown as typeof fetch;

describe("IA local (Ollama)", () => {
  it("manda regras como sistema e a tarefa como pedido; conta os tokens sem custo", async () => {
    let enviado: any;
    const baixar = (async (_u: string, i: RequestInit) => { enviado = JSON.parse(String(i.body)); return { ok: true, json: async () => ({ message: { content: "0 | g x {} | | a" }, prompt_eval_count: 900, eval_count: 40 }) }; }) as unknown as typeof fetch;
    const r = await chamarLocal(baixar)({ ponto: "plano", regras: "REGRAS", tarefa: "Monte o plano" });
    expect(enviado.messages[0]).toEqual({ role: "system", content: "REGRAS" });
    expect(enviado.messages[1].content).toBe("# Tarefa\n\nMonte o plano");
    expect(r.texto).toBe("0 | g x {} | | a");
    expect(r.uso).toMatchObject({ entrada: 900, saida: 40, custo_usd: 0, ia: "local" });
  });
  it("modelo faltando diz o que rodar", async () => {
    await expect(chamarLocal(resposta({ error: "model 'qwen2.5:7b' not found" }, false))({ ponto: "plano", regras: "", tarefa: "" })).rejects.toThrow(/ollama pull/);
  });
  it("imagem vai para o modelo que enxerga, com as imagens em base64 e os textos da pasta no pedido", async () => {
    const d = mkdtempSync(join(tmpdir(), "local-"));
    writeFileSync(join(d, "folha.jpg"), "JPG"); writeFileSync(join(d, "q_000.jpg"), "X"); writeFileSync(join(d, "nota.md"), "anotação");
    let enviado: any;
    const baixar = (async (_u: string, i: RequestInit) => { enviado = JSON.parse(String(i.body)); return { ok: true, json: async () => ({ message: { content: "{}" } }) }; }) as unknown as typeof fetch;
    await chamarLocal(baixar)({ ponto: "elenco_x", regras: "R", tarefa: "Escolha", ler: [d], imagem: join(d, "folha.jpg") });
    expect(enviado.model).toBe("qwen2.5vl:3b");
    expect(enviado.messages[1].images).toEqual([Buffer.from("JPG").toString("base64")]);
    expect(enviado.messages[1].content).toContain("anotação");
  });
  it("agente local: chama ferramentas presas na pasta até responder", async () => {
    const d = mkdtempSync(join(tmpdir(), "agente-"));
    writeFileSync(join(d, "cenas.js"), "velho");
    const respostas = [
      { message: { role: "assistant", content: "", tool_calls: [{ function: { name: "ler", arguments: { caminho: "cenas.js" } } }] } },
      { message: { role: "assistant", content: "", tool_calls: [{ function: { name: "escrever", arguments: { caminho: "cenas.js", conteudo: "novo" } } }, { function: { name: "escrever", arguments: { caminho: "../fora.txt", conteudo: "x" } } }, { function: { name: "rodar", arguments: { comando: "del cenas.js" } } }] } },
      { message: { role: "assistant", content: "OK: pronto" } },
    ];
    const vistos: any[] = [];
    const baixar = (async (_u: string, i: RequestInit) => { vistos.push(JSON.parse(String(i.body))); return { ok: true, json: async () => respostas.shift() }; }) as unknown as typeof fetch;
    const r = await chamarLocal(baixar)({ ponto: "estilo", regras: "R", tarefa: "T", agente: { pasta: d, comandos: ["node"] } });
    expect(r.texto).toBe("OK: pronto");
    expect(readFileSync(join(d, "cenas.js"), "utf8")).toBe("novo");
    const ultimas = vistos[2].messages.filter((m: any) => m.role === "tool").map((m: any) => m.content);
    expect(ultimas).toEqual(["velho", "gravado", "só pode escrever dentro da pasta de trabalho", "comando não liberado: del (liberados: node)"]);
    expect(vistos[0].tools.map((t: any) => t.function.name)).toEqual(["ler", "escrever", "listar", "rodar"]);
  });
  it("aba IA: Ollama fechado, aberto sem o modelo e pronto", async () => {
    expect(await estadoLocal((async () => { throw new Error("recusado"); }) as unknown as typeof fetch)).toMatchObject({ aberto: false });
    expect(await estadoLocal(resposta({ models: [{ name: "llama3:8b" }] }))).toMatchObject({ aberto: true, baixado: false });
    expect(await estadoLocal(resposta({ models: [{ name: "qwen2.5:7b" }] }))).toMatchObject({ aberto: true, baixado: false, faltando: ["qwen2.5-coder:7b", "qwen2.5vl:3b"] });
    expect(await estadoLocal(resposta({ models: [{ name: "qwen2.5:7b" }, { name: "qwen2.5-coder:7b" }, { name: "qwen2.5vl:3b" }] }))).toMatchObject({ baixado: true, faltando: [] });
  });
});
