// A plataforma de verdade (node src/cli.ts plataforma) numa pasta de projetos temporária.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const RAIZ_APP = resolve(import.meta.dirname, "..");
const PORTA = 4900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORTA}`;
const PROJ = mkdtempSync(join(tmpdir(), "sharingan-proj-"));
const MOLDE = `teste-plataforma-${process.pid}`;
let servidor: ChildProcess;

function ligar() {
  servidor = spawn(process.execPath, ["src/cli.ts", "plataforma", String(PORTA)], { cwd: RAIZ_APP, env: { ...process.env, SHARINGAN_PROJETOS: PROJ }, stdio: "pipe" });
  return new Promise<void>((ok, falha) => {
    servidor.stdout!.on("data", (d) => String(d).includes("AINCRAD em") && ok());
    servidor.on("exit", (c) => falha(new Error(`servidor saiu (${c})`)));
  });
}
const desligar = () => new Promise<void>((ok) => { servidor.once("exit", () => ok()); servidor.kill(); });
const pedir = (caminho: string, op: { method?: string; corpo?: unknown; headers?: Record<string, string> } = {}) =>
  fetch(BASE + caminho, { method: op.method ?? "GET", headers: op.headers, body: op.corpo === undefined ? undefined : JSON.stringify(op.corpo) }).then(async (r) => ({ status: r.status, j: await r.json().catch(() => null) }));
const MESMO = { origin: BASE };

beforeAll(async () => {
  // projeto que estava rodando quando a plataforma fechou
  const v = join(PROJ, "interrompido");
  mkdirSync(v, { recursive: true });
  writeFileSync(join(v, ".sharingan"), "x");
  writeFileSync(join(v, ".job.json"), JSON.stringify({ comando: "montar", etapa: "montar", log: "renderizando 40%", rodando: true, codigo: null }));
  // projeto antigo na pasta de vídeos (sem a marca da plataforma)
  mkdirSync(join(PROJ, "antigo-aqui"));
  writeFileSync(join(PROJ, "antigo-aqui", "cenas.json"), "{}");
  await ligar();
}, 60_000);
afterAll(async () => {
  await desligar();
  rmSync(PROJ, { recursive: true, force: true });
  rmSync(join(RAIZ_APP, "moldes", MOLDE), { recursive: true, force: true });
});

describe("plataforma", () => {
  it("recusa pedido de outro site e Host estranho; aceita a própria página", async () => {
    expect((await pedir("/api", { method: "POST", corpo: { nome: "x", formato: "9:16" }, headers: { origin: "https://site-mau.com", "content-type": "text/plain" } })).status).toBe(403);
    expect((await pedir("/api", { headers: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
    const host = await new Promise<number>((ok) => request(`${BASE}/api`, { headers: { host: "mau.com" } }, (r) => { r.resume(); ok(r.statusCode!); }).on("error", () => {}).end());
    expect(host).toBe(403);
    expect((await pedir("/api", { method: "POST", corpo: { nome: "novo", formato: "9:16" }, headers: MESMO })).status).toBe(200);
    expect(existsSync(join(PROJ, "novo", ".sharingan"))).toBe(true);
  });

  it("comando que rodava quando a plataforma fechou volta como interrompido", async () => {
    const { j } = await pedir("/api/interrompido");
    expect(j.job).toMatchObject({ comando: "montar", rodando: false, codigo: -2 });
    expect(j.job.log).toContain("renderizando 40%");
  });

  it("envio que cai no meio não deixa arquivo; envio inteiro entra", async () => {
    await new Promise<void>((ok) => {
      const r = request(`${BASE}/api/novo/upload?tipo=clipe&arquivo=meio.mp4`, { method: "PUT", headers: { origin: BASE, "content-length": "100000" } });
      // o próprio teste derruba a conexão: o erro dela é esperado
      r.on("error", () => ok());
      r.on("socket", (s) => s.on("error", () => {}));
      r.write(Buffer.alloc(1000));
      setTimeout(() => { r.destroy(); ok(); }, 150);
    });
    await new Promise((r) => setTimeout(r, 400));
    expect(readdirSync(join(PROJ, "novo", "clipes"))).toEqual([]);
    const r = await fetch(`${BASE}/api/novo/upload?tipo=clipe&arquivo=inteiro.mp4`, { method: "PUT", headers: MESMO, body: Buffer.alloc(5000) });
    expect(r.status).toBe(200);
    expect(readdirSync(join(PROJ, "novo", "clipes"))).toEqual(["inteiro.mp4"]);
  });

  it("excluir molde em uso avisa; forçado, o vídeo fica sem molde", async () => {
    expect((await pedir("/moldes", { method: "POST", corpo: { nome: MOLDE, regras: "x" }, headers: MESMO })).status).toBe(200);
    expect((await pedir("/api/novo/molde", { method: "PUT", corpo: { molde: MOLDE }, headers: MESMO })).j.molde).toBe(MOLDE);
    const r = await pedir(`/moldes/${MOLDE}`, { method: "DELETE", headers: MESMO });
    expect(r.status).toBe(409);
    expect(r.j.usados).toEqual(["novo"]);
    const f = await pedir(`/moldes/${MOLDE}?forcar=1`, { method: "DELETE", headers: MESMO });
    expect(f.j.semMolde).toEqual(["novo"]);
    expect((await pedir("/api/novo")).j.molde).toBeNull();
  });

  it("importa projeto antigo de fora (cópia) e o que já está na pasta (no lugar)", async () => {
    expect((await pedir("/importar")).j.antigos).toEqual(["antigo-aqui"]);
    const fora = mkdtempSync(join(tmpdir(), "antigo-fora-"));
    writeFileSync(join(fora, "narracao.wav"), "x");
    const r = await pedir("/importar", { method: "POST", corpo: { pasta: fora, nome: "veio-de-fora" }, headers: MESMO });
    expect(r.status).toBe(200);
    expect(existsSync(join(PROJ, "veio-de-fora", "narracao.wav"))).toBe(true);
    expect(existsSync(join(fora, ".sharingan"))).toBe(false);
    expect((await pedir("/importar", { method: "POST", corpo: { pasta: "antigo-aqui" }, headers: MESMO })).status).toBe(200);
    const lista = (await pedir("/api")).j;
    expect(lista).toEqual(expect.arrayContaining(["veio-de-fora", "antigo-aqui"]));
    expect((await pedir("/importar", { method: "POST", corpo: { pasta: join(tmpdir(), "nao-existe-xyz") }, headers: MESMO })).status).toBe(400);
    rmSync(fora, { recursive: true, force: true });
  });

  it("mostra o custo previsto da edição completa", async () => {
    const { j } = await pedir("/api/novo/custo");
    expect(typeof j.usd).toBe("number");
    expect(typeof j.pontos).toBe("number");
  });
});
