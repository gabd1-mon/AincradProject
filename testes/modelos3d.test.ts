import { describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CATALOGO, acharModelo, garantirModelo, garantirModelosDe } from "../src/modelos3d/modelos.ts";

const glb = () => new Response(Buffer.concat([Buffer.from("glTF"), Buffer.alloc(16)]));

describe("modelos 3D sob demanda", () => {
  it("o catálogo só tem CC0", () => {
    expect(CATALOGO.length).toBeGreaterThan(5);
    expect(CATALOGO.every((m) => m.licenca === "CC0 1.0" && m.url.startsWith("https://"))).toBe(true);
  });
  it("acha o animal citado na fala, com acento e plural", () => {
    expect(acharModelo("um burro no sertão")?.id).toBe("burro");
    expect(acharModelo("Os CAVALOS correndo")?.id).toBe("cavalo");
    expect(acharModelo("um cavalo branco")?.id).toBe("cavalo-branco");
    expect(acharModelo("o cão da vizinha")?.id).toBe("husky");
    expect(acharModelo("um carro azul")).toBeNull();
  });
  it("baixa só o que o vídeo pede, uma vez, e recusa arquivo que não é glb", async () => {
    const t = mkdtempSync(join(tmpdir(), "modelos-"));
    let baixou = 0;
    const falso = (async () => (baixou++, glb())) as unknown as typeof fetch;
    expect(await garantirModelosDe({ cenas: [{ dados: { modelo3d: "lobo" } }] }, () => {}, t, falso)).toEqual(["lobo"]);
    await garantirModelo("lobo", t, falso);
    expect([baixou, existsSync(join(t, "lobo.glb")), existsSync(join(t, "vaca.glb"))]).toEqual([1, true, false]);
    await expect(garantirModelo("vaca", t, (async () => new Response("<html>")) as unknown as typeof fetch)).rejects.toThrow(/glb/);
    await expect(garantirModelo("dragao", t, falso)).rejects.toThrow(/catálogo/);
    rmSync(t, { recursive: true, force: true });
  });
});
