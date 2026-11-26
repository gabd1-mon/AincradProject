import { describe, expect, it } from "vitest";
import { argsHermes, lerResultadoHermes, textoHermes } from "../src/produzir/claude.ts";

const pedido = { ponto: "plano", regras: "REGRAS", tarefa: "TAREFA" };

describe("IA pelo Hermes", () => {
  it("chamada isolada, sem regras do Hermes e fora da lista de conversas", () => {
    // sem modelo fixo (passar undefined cai no padrão, que lê o sharingan.json da máquina)
    const a = argsHermes(pedido, "hermes" as Parameters<typeof argsHermes>[1], {});
    expect(a).toEqual(expect.arrayContaining(["chat", "--query-file", "-", "--format", "stream-json", "--ignore-rules", "--source", "tool"]));
    expect(a[a.indexOf("-t") + 1]).toBe("todo");
    expect(a).not.toContain("-m");
  });

  it("ferramentas conforme o pedido e modelo fixo pelo sharingan.json", () => {
    expect(argsHermes({ ...pedido, ler: ["D:/x"] }, undefined, {})).toContain("file");
    const ag = argsHermes({ ...pedido, agente: { pasta: "D:/estilo", comandos: ["node scripts/a.ts"] } }, undefined, {});
    expect(ag[ag.indexOf("-t") + 1]).toBe("file,terminal");
    expect(ag.slice(ag.indexOf("--in"), ag.indexOf("--in") + 2)).toEqual(["--in", "D:/estilo"]);
    const m = argsHermes(pedido, { modelo: "claude-opus-5-5", provedor: "anthropic" }, {});
    expect(m.slice(m.indexOf("-m"), m.indexOf("-m") + 2)).toEqual(["-m", "claude-opus-5-5"]);
    expect(m).toContain("anthropic");
    // modelo fixado na aba IA vence o do sharingan.json
    const f = argsHermes(pedido, { modelo: "claude-opus-5-5" }, { modelos: { planejar: "claude-sonnet-5-5" } });
    expect(f.slice(f.indexOf("-m"), f.indexOf("-m") + 2)).toEqual(["-m", "claude-sonnet-5-5"]);
    expect(f).not.toContain("claude-opus-5-5");
  });

  it("texto leva regras, pastas para ler e a tarefa", () => {
    const t = textoHermes({ ...pedido, ler: ["D:/proj"] });
    expect(t.indexOf("REGRAS")).toBeLessThan(t.indexOf("TAREFA"));
    expect(t).toContain("- D:/proj");
  });

  it("lê o resultado do stream-json e os tokens; erro vira exceção", () => {
    const ok = ['{"type": "system"}', '{"type": "text", "text": "{"}', '{"type": "result", "exit_code": 0, "text": "{\\"a\\":1}", "tokens": {"input": 10, "output": 2, "cache_read": 5, "cache_write": 0}, "duration_ms": 1500}', "session_id: x"].join("\r\n");
    expect(lerResultadoHermes(ok)).toEqual({ texto: '{"a":1}', uso: { entrada: 10, saida: 2, cache_lido: 5, cache_criado: 0, custo_usd: 0, segundos: 1.5, ia: "hermes" } });
    expect(() => lerResultadoHermes('{"type": "result", "exit_code": 1, "error": "invalid_params", "text": ""}')).toThrow("invalid_params");
    expect(() => lerResultadoHermes("nada")).toThrow("não devolveu");
  });
});
