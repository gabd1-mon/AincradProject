import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let pasta = "";
let cb: typeof import("../src/cerebro/cerebro.ts");
beforeAll(async () => {
  pasta = mkdtempSync(join(tmpdir(), "cerebro-"));
  process.env.SHARINGAN_PROJETOS = pasta;
  cb = await import("../src/cerebro/cerebro.ts");
});
afterAll(() => { delete process.env.SHARINGAN_PROJETOS; rmSync(pasta, { recursive: true, force: true }); });

describe("cérebro do SHARINGAN", () => {
  it("cada agente lê só a fatia dele da base", () => {
    expect(cb.cerebroPara("diretor")).toContain("EDIÇÃO:");
    expect(cb.cerebroPara("diretor")).not.toContain("POSTAGEM:");
    expect(cb.cerebroPara("postagem")).toContain("POSTAGEM:");
    expect(cb.cerebroPara("roteirista")).toContain("Gancho absurdamente forte");
  });

  it("ensina na seção certa, não repete e esquece", () => {
    expect(cb.ensinar("Sempre deixe a música bem baixinha nos cortes", "pedido")).toBe(true);
    expect(cb.ensinar("sempre deixe a musica bem baixinha nos cortes!", "pedido")).toBe(false);
    expect(cb.regrasAprendidas()["Edição"].some((r) => r.startsWith("Sempre deixe a música"))).toBe(true);
    // a regra aprendida aparece para o diretor marcada como [aprendido], antes da base
    expect(cb.cerebroPara("diretor").indexOf("[aprendido]")).toBeLessThan(cb.cerebroPara("diretor").indexOf("O streamer nunca some"));
    expect(cb.secaoDe("termine o corte logo depois da reação, sem enrolar no fim")).toBe("Roteiro");
    expect(cb.secaoDe("título com 3 emojis")).toBe("Postagem");
    expect(cb.esquecer("Sempre deixe a música bem baixinha nos cortes")).toBe(true);
    expect(cb.regrasAprendidas()["Edição"] ?? []).toHaveLength(0);
  });

  it("pedido que vale para sempre vira regra; pedido de um vídeo só, não", () => {
    expect(cb.pedidoQueEnsina("daqui pra frente começa sempre no grito")).toBe(true);
    expect(cb.pedidoQueEnsina("nunca use música nos cortes")).toBe(true);
    expect(cb.pedidoQueEnsina("começa 5 s antes nesse corte")).toBe(false);
  });

  it("3 correções iguais no editor viram regra e mudam o padrão (com desfazer)", () => {
    const antes = { trechos: [{ de: 100, ate: 140 }], musicaVolume: 0.1 };
    const depois = { clipes: [{ de: 103, ate: 140 }], audios: [{ arquivo: "yt:epico/x.mp3", volume: 0.04, fundo: true }] };
    for (let i = 0; i < 3; i++) cb.aprenderDaEdicao(antes, depois);
    expect(cb.lerAjustes().musica_volume).toBe(0.04);
    expect(cb.regrasAprendidas()["Roteiro"].some((r) => r.includes("corta em média 3.0 s do começo"))).toBe(true);
    expect(cb.desfazerAjuste("musica_volume")).toBe(true);
    expect(cb.lerAjustes().musica_volume).toBeUndefined();
    expect(cb.lerHistorico().some((h) => h.tipo === "desfez")).toBe(true);
  });
});
