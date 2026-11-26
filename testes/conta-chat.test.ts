import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { chatDoApp, contasConectadas, lerSaidaClaude, lerUsos, guardarUsoConta, loginDaConta, loginEm } from "../src/produzir/claude.ts";

const FIX = join(import.meta.dirname, ".fixtures");
const json = (arq: string, dado: unknown) => { mkdirSync(join(arq, ".."), { recursive: true }); writeFileSync(arq, JSON.stringify(dado)); };
const comPasta = (nome: string, fazer: (base: string) => void) => {
  mkdirSync(FIX, { recursive: true });
  const base = mkdtempSync(join(FIX, nome));
  try { fazer(base); } finally { rmSync(base, { recursive: true, force: true }); }
};

describe("contas do Claude na plataforma", () => {
  it("a conversa mais recente do app diz a conta e o modelo do chat", () => comPasta("app-", (base) => {
    const velha = join(base, "claude_x", "claude-code-sessions", "conta-a", "org", "local_1.json");
    json(velha, { model: "claude-sonnet-5-5" });
    json(join(base, "claude_x", "claude-code-sessions", "conta-b", "org", "local_2.json"), { model: "claude-haiku-5-5[1m]" });
    json(join(base, "claude_x", "claude-code-sessions", "conta-b", "org", "outro.json"), { model: "x" });
    utimesSync(velha, new Date(2000, 0, 1), new Date(2000, 0, 1));
    expect(chatDoApp(base)).toEqual({ conta: "conta-b", modelo: "claude-haiku-5-5" });
    expect(chatDoApp(join(base, "nao-existe"))).toBeUndefined();
  }));

  it("várias contas conectadas: a da máquina e as guardadas, sem repetir", () => comPasta("logins-", (base) => {
    json(join(base, "login-1", ".claude.json"), { oauthAccount: { accountUuid: "conta-b", emailAddress: "B@x.com" } });
    json(join(base, "login-2", ".claude.json"), { oauthAccount: { accountUuid: "conta-a", emailAddress: "a@x.com" } });
    json(join(base, "login-3", ".claude.json"), {});
    const maquina = { conta: "conta-a", email: "a@x.com" };
    const contas = contasConectadas(maquina, base);
    expect(contas.map((c) => [c.conta, c.dir])).toEqual([["conta-a", ""], ["conta-b", join(base, "login-1")]]);
    expect(loginEm(join(base, "login-1"))).toEqual({ conta: "conta-b", email: "b@x.com" });
    expect(loginDaConta(undefined, contas)).toBe("");
    expect(loginDaConta("conta-a", contas)).toBe("");
    expect(loginDaConta("conta-b", contas)).toBe(join(base, "login-1"));
    expect(loginDaConta("conta-c", contas)).toBeUndefined();
  }));

  it("uso do plano vem junto da resposta (semana e 5 horas) e fica guardado por conta", () => comPasta("uso-", (base) => {
    const saida = [
      '{"type":"system","subtype":"init"}',
      '{"type":"rate_limit_event","rate_limit_info":{"status":"rejected","resetsAt":1793822400,"rateLimitType":"seven_day","unifiedWindows":{"five_hour":{"utilization":0.02,"resetsAt":1793633400},"seven_day":{"utilization":1,"resetsAt":1793822400}}}}',
      '{"type":"result","is_error":true,"result":"You have hit your limit"}',
    ].join("\n");
    const r = lerSaidaClaude(saida);
    expect(r.resultado.is_error).toBe(true);
    expect(r.limite).toMatchObject({ status: "rejected", tipo: "seven_day", semana: { pct: 100, volta: 1793822400 }, cinco_horas: { pct: 2, volta: 1793633400 } });
    const arq = join(base, "uso.json");
    guardarUsoConta("conta-a", r.limite!, arq);
    expect(lerUsos(arq)["conta-a"].semana?.pct).toBe(100);
    expect(lerSaidaClaude("nada").resultado).toBeUndefined();
  }));
});
