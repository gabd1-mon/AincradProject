import { describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { comTravaDeRender, soltarTrava, tentarTravar } from "../src/trava-render.ts";

const arqTemp = () => join(mkdtempSync(join(tmpdir(), "trava-")), "render.lock");

describe("trava de render (um por vez)", () => {
  it("pega a trava livre e solta no fim", async () => {
    const arq = arqTemp();
    const r = await comTravaDeRender("a", async () => (existsSync(arq) ? JSON.parse(readFileSync(arq, "utf8")).quem : null), () => {}, arq);
    expect(r).toBe("a");
    expect(existsSync(arq)).toBe(false);
  });

  it("outro processo vivo com a trava: espera; quando ele solta, roda", async () => {
    const arq = arqTemp();
    writeFileSync(arq, JSON.stringify({ pid: process.ppid, desde: Date.now(), quem: "outro" }));
    expect(tentarTravar("eu", arq)?.quem).toBe("outro");
    const avisos: string[] = [];
    let rodou = false;
    const espera = comTravaDeRender("eu", async () => { rodou = true; }, (m) => avisos.push(m), arq, 20);
    await new Promise((r) => setTimeout(r, 120));
    expect(rodou).toBe(false);
    expect(avisos[0]).toContain("outro");
    // o outro terminou
    writeFileSync(arq, "");
    soltarTrava(arq);
    const { rmSync } = await import("node:fs");
    rmSync(arq, { force: true });
    await espera;
    expect(rodou).toBe(true);
  });

  it("trava de processo que morreu é descartada", () => {
    const arq = arqTemp();
    writeFileSync(arq, JSON.stringify({ pid: 2_000_000_000, desde: Date.now(), quem: "morto" }));
    expect(tentarTravar("eu", arq)).toBeNull();
    expect(JSON.parse(readFileSync(arq, "utf8")).pid).toBe(process.pid);
    soltarTrava(arq);
    expect(existsSync(arq)).toBe(false);
  });
});
