import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MODELOS_IA, etapaDo, modeloDaEtapa, modeloDoChat, modeloNaConversa } from "../src/produzir/claude.ts";

const FIX = join(import.meta.dirname, ".fixtures");

describe("modelo do Claude por etapa (aba IA)", () => {
  it("o que faz o vídeo cai em fazer; o resto é planejar", () => {
    expect(etapaDo("plano")).toBe("planejar");
    expect(etapaDo("briefing")).toBe("planejar");
    expect(etapaDo("pedidos")).toBe("planejar");
    expect(etapaDo("roteiro")).toBe("planejar");
    expect(etapaDo("estilo")).toBe("fazer");
    expect(etapaDo("revisao")).toBe("fazer");
    expect(etapaDo("elenco")).toBe("fazer");
    expect(etapaDo("elenco_cervo-preto")).toBe("fazer");
  });

  it("o modelo escolhido vale; vazio ou inexistente é automático", () => {
    expect(modeloDaEtapa("planejar", { modelos: { planejar: "claude-sonnet-5-5" } })).toBe("claude-sonnet-5-5");
    expect(modeloDaEtapa("fazer", { modelos: { fazer: "claude-haiku-5-5" } })).toBe("claude-haiku-5-5");
    expect(modeloDaEtapa("fazer", {})).toBeUndefined();
    expect(modeloDaEtapa("fazer", { modelos: { fazer: "gpt-9" } })).toBeUndefined();
    expect(Object.keys(MODELOS_IA)).toEqual(["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]);
  });

  it("automático: o modelo da última resposta do chat (subagente e texto não contam)", () => {
    const conversa = [
      '{"type":"assistant","message":{"model":"claude-sonnet-5-5"}}',
      '{"type":"user","message":{"content":"\\"model\\":\\"claude-fable-5-1\\" \\"assistant\\""}}',
      '{"type":"assistant","isSidechain":true,"message":{"model":"claude-haiku-5-5"}}',
      '{"type":"assistant","message":{"model":"<synthetic>"}}',
    ].join("\n");
    expect(modeloNaConversa(conversa)).toBe("claude-sonnet-5-5");
    expect(modeloNaConversa("nada")).toBeUndefined();
  });

  it("automático: a conversa mais recente de todos os projetos", () => {
    mkdirSync(FIX, { recursive: true });
    const base = mkdtempSync(join(FIX, "chat-"));
    try {
      mkdirSync(join(base, "proj-a"));
      mkdirSync(join(base, "proj-b"));
      writeFileSync(join(base, "proj-a", "velha.jsonl"), '{"type":"assistant","message":{"model":"claude-opus-5-5"}}\n');
      writeFileSync(join(base, "proj-b", "nova.jsonl"), '{"type":"assistant","message":{"model":"claude-haiku-5-5"}}\n');
      utimesSync(join(base, "proj-a", "velha.jsonl"), new Date(2000, 0, 1), new Date(2000, 0, 1));
      expect(modeloDoChat(base)).toBe("claude-haiku-5-5");
      expect(modeloDoChat(join(base, "nao-existe"))).toBeUndefined();
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});
