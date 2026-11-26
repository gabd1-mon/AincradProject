import { describe, expect, it } from "vitest";
import { decidir } from "../scripts/atualizar.ts";

describe("atualizador", () => {
  const novo = { versao: "2", arquivos: { "src/a.ts": "A2", "src/b.ts": "B2", "src/c.ts": "C2", "src/d.ts": "D1", "projetos/x/cenas.json": "P2" } };
  const atual = { versao: "1", arquivos: { "src/a.ts": "A1", "src/b.ts": "B1", "src/d.ts": "D1" } };
  const local: Record<string, string> = { "src/a.ts": "A1", "src/b.ts": "B-do-cliente", "src/d.ts": "D1", "projetos/x/cenas.json": "meu" };
  const r = decidir(novo, atual, (f) => local[f] ?? null);
  it("troca o que o cliente não mexeu e põe o que é novo", () => expect(r.copiar.sort()).toEqual(["src/a.ts", "src/c.ts"]));
  it("arquivo mudado pelo cliente vai para a mesclagem", () => expect(r.mesclar).toEqual(["src/b.ts"]));
  it("projetos do cliente nunca entram", () => expect([...r.copiar, ...r.mesclar].some((f) => f.startsWith("projetos/"))).toBe(false));
  it("igual ao novo fica como está", () => expect(r.iguais).toBe(1));
});
