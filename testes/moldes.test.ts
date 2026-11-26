import { describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { instalarProntos } from "../src/plataforma/servidor.ts";

const pronto = (raiz: string, n: string, regras = "r") => {
  mkdirSync(join(raiz, n), { recursive: true });
  writeFileSync(join(raiz, n, "molde.json"), JSON.stringify({ nome: n, regras, origem: "pronto" }));
};

describe("moldes prontos (plataforma)", () => {
  it("instala os novos sem sobrescrever o editado e sem trazer de volta o excluído", () => {
    const t = mkdtempSync(join(tmpdir(), "prontos-"));
    const prontos = join(t, "prontos"), moldes = join(t, "moldes");
    pronto(prontos, "a");
    pronto(prontos, "b");
    instalarProntos(prontos, moldes);
    expect(existsSync(join(moldes, "a", "molde.json"))).toBe(true);
    // a pessoa edita "a" e exclui "b"; a versão nova traz "c" e a prévia de "a"
    writeFileSync(join(moldes, "a", "molde.json"), JSON.stringify({ nome: "a", regras: "minha" }));
    rmSync(join(moldes, "b"), { recursive: true });
    pronto(prontos, "c");
    writeFileSync(join(prontos, "a", "previa.mp4"), "x");
    instalarProntos(prontos, moldes);
    expect(JSON.parse(readFileSync(join(moldes, "a", "molde.json"), "utf8")).regras).toBe("minha");
    expect(existsSync(join(moldes, "a", "previa.mp4"))).toBe(true);
    expect(existsSync(join(moldes, "b"))).toBe(false);
    expect(existsSync(join(moldes, "c", "molde.json"))).toBe(true);
    rmSync(t, { recursive: true, force: true });
  });

  it("pasta antiga sem registro: o que já está lá conta como instalado, e o pronto novo entra", () => {
    const t = mkdtempSync(join(tmpdir(), "prontos-"));
    const prontos = join(t, "prontos"), moldes = join(t, "moldes");
    pronto(prontos, "a");
    pronto(prontos, "novo");
    pronto(moldes, "a", "minha");
    instalarProntos(prontos, moldes);
    expect(JSON.parse(readFileSync(join(moldes, "a", "molde.json"), "utf8")).regras).toBe("minha");
    expect(existsSync(join(moldes, "novo", "molde.json"))).toBe(true);
    rmSync(t, { recursive: true, force: true });
  });
});

describe("biblioteca de fichas", () => {
  const estilo = (cortes: number, brilho: number) => ({ ritmo: { cortes_por_min: cortes, plano_mediana_s: 60 / Math.max(1, cortes) }, imagem: { brilho_medio: brilho, saturacao_media: 0.3, vinheta_razao: 0.5, matizes: [] } });
  const fichado = (b: string, n: string, e: unknown, tema: unknown) => {
    mkdirSync(join(b, n, "medida"), { recursive: true });
    writeFileSync(join(b, n, "molde.json"), JSON.stringify({ nome: n, regras: `regras de ${n}` }));
    writeFileSync(join(b, n, "medida", "estilo.json"), JSON.stringify(e));
    if (tema) writeFileSync(join(b, n, "tema.json"), JSON.stringify(tema));
  };
  const TEMA = { descricao: "x", fundo: "escuro", cor_fundo: "#000000", cor_texto: "#ffffff", cor_destaque: "#ff0000", cor_legenda: "#ffff00", fonte: "Anton", fonte_destaque: "Anton", destaque_italico: false, legenda: true, vinheta: 0.5, grao: 0.2, animacao_texto: "escala", zoom_pessoa: 1.1 };

  it("molde novo com a medida quase igual a um fichado reaproveita o tema, sem chamar o Claude", async () => {
    const { fichaDoMolde, fichasParecidas } = await import("../src/plataforma/ficha.ts");
    const t = mkdtempSync(join(tmpdir(), "fichas-"));
    fichado(t, "rapido", estilo(40, 120), TEMA);
    fichado(t, "lento", estilo(4, 40), { ...TEMA, fonte: "Georgia" });
    fichado(t, "novo", estilo(41, 118), null);
    expect(fichasParecidas(estilo(41, 118), [t], join(t, "novo")).map((m) => m.nome)).toEqual(["rapido", "lento"]);
    let chamou = false;
    const tema = await fichaDoMolde(join(t, "novo"), async () => ((chamou = true), { texto: "{}" }) as never, [t]);
    expect(chamou).toBe(false);
    expect(tema.fonte).toBe("Anton");
    const m = JSON.parse(readFileSync(join(t, "novo", "molde.json"), "utf8"));
    expect([m.modo, m.base, m.regras]).toEqual(["livre", "rapido", "regras de novo"]);
    rmSync(t, { recursive: true, force: true });
  });
});
