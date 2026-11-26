import { afterAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { juntarMedidas, lerLinks } from "../src/plataforma/referencias.ts";
import { ACABAMENTOS, analisarPedidos, filtroDoAcabamento, lerAnalise, lerPedidos, pedidosNoBriefing, pedidosNoPedido } from "../src/produzir/pedidos.ts";
import type { Pedido } from "../src/produzir/claude.ts";

const pasta = mkdtempSync(join(tmpdir(), "uploads-"));
process.env.SHARINGAN_CONTAS = join(pasta, ".contas");
const { enderecoDeVolta, gravarApp, guardarConta, lerContas, linkDeLogin, contaPublica } = await import("../src/uploads/contas.ts");
const { pedacosTiktok } = await import("../src/uploads/redes.ts");
const { quebrarCapa, srtDaFala } = await import("../src/uploads/textos.ts");
const { pronto, rodarAgenda, lerAgenda } = await import("../src/uploads/rotas.ts");
afterAll(() => rmSync(pasta, { recursive: true, force: true }));

describe("referências por link", () => {
  it("aceita até 5 links, sem repetir", () => {
    expect(lerLinks("https://a.com/1\nhttps://a.com/1 https://b.com/2")).toEqual(["https://a.com/1", "https://b.com/2"]);
    expect(() => lerLinks(Array.from({ length: 6 }, (_, i) => `https://x.com/${i}`))).toThrow(/5 links/);
    expect(() => lerLinks(["youtube.com/x"])).toThrow(/http/);
  });
  it("junta as medidas na média e mantém o resto da 1ª", () => {
    const j = juntarMedidas([{ ritmo: { plano_mediana_s: 1, cortes_por_min: 30 }, imagem: { paleta: ["a"] } }, { ritmo: { plano_mediana_s: 2, cortes_por_min: 20 }, imagem: { paleta: ["b"] } }]);
    expect(j).toEqual({ ritmo: { plano_mediana_s: 1.5, cortes_por_min: 25 }, imagem: { paleta: ["a"] } });
  });
});

describe("pedidos da pessoa", () => {
  it("junta o do molde com o do vídeo e ignora conselho que não existe", () => {
    const p = join(pasta, "v1");
    rmSync(p, { recursive: true, force: true });
    mkdirSync(p);
    writeFileSync(join(p, "pedidos.json"), JSON.stringify({ conselhos: ["humor", "xyz"], texto: "tudo em preto e branco" }));
    const r = lerPedidos(p, { conselhos: ["gancho"], pedidos: "sempre um mapa" });
    expect(r).toEqual({ conselhos: ["gancho", "humor"], texto: "sempre um mapa\ntudo em preto e branco" });
    expect(pedidosNoPedido(r, null)).toMatch(/PEDIDOS DA PESSOA[\s\S]*Gancho forte[\s\S]*preto e branco/);
  });
  it("a análise vira acabamento só dos que existem, guardada (2ª vez 0 token)", async () => {
    const p = join(pasta, "v2");
    mkdirSync(p, { recursive: true });
    const pedidos: Pedido[] = [];
    const chamar = async (x: Pedido) => (pedidos.push(x), { texto: JSON.stringify({ no_plano: "", acabamento: ["pb", "laser"], jeito: [{ pedido: "preto e branco", como: "o vídeo inteiro sai em preto e branco" }] }), uso: {} as never });
    const pd = { conselhos: [], texto: "quero tudo em preto e branco" };
    const a = await analisarPedidos(p, pd, "- lv_texto", chamar);
    await analisarPedidos(p, pd, "- lv_texto", chamar);
    expect(pedidos.length).toBe(1);
    expect(a?.acabamento).toEqual(["pb"]);
    expect(filtroDoAcabamento(p)).toBe(ACABAMENTOS.pb.filtro);
    expect(pedidosNoBriefing(pd, a)).toMatch(/## Seus pedidos[\s\S]*preto e branco: o vídeo inteiro/);
    expect(lerAnalise({ acabamento: "pb" }, "k").acabamento).toEqual([]);
  });
});

describe("números das contas", async () => {
  const { numero, depoisDe } = await import("../src/uploads/numeros.ts");
  it("lê os números como a rede escreve", () => {
    expect([numero("7.300"), numero("86.037"), numero("5,2 mil"), numero("178 mil"), numero("1,4 mi"), numero("0")]).toEqual([7300, 86037, 5200, 178000, 1400000, 0]);
    expect(numero("--")).toBeNaN();
    expect(numero("0,5%")).toBeNaN();
  });
  it("pega o número logo depois do rótulo", () => {
    const l = ["Visualizações", "Visualizações", "86.037", "Interações", "7.300", "Perfil", "270"];
    expect(depoisDe(l, "Visualizações")).toBe(86037);
    expect(depoisDe(l, "Perfil")).toBe(270);
    expect(depoisDe(l, "Curtidas")).toBeUndefined();
  });
});

describe("uploads", () => {
  it("link de login com PKCE e o endereço de volta certo", () => {
    gravarApp("youtube", { client_id: "id-yt", client_secret: "s" });
    gravarApp("tiktok", { client_id: "chave-tt", client_secret: "s" });
    const yt = new URL(linkDeLogin("youtube", 4781));
    expect(yt.searchParams.get("client_id")).toBe("id-yt");
    expect(yt.searchParams.get("redirect_uri")).toBe("http://127.0.0.1:4781/uploads/volta/youtube");
    expect(yt.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    const tt = new URL(linkDeLogin("tiktok", 4781));
    expect(tt.searchParams.get("client_key")).toBe("chave-tt");
    expect(tt.searchParams.get("code_challenge")).toMatch(/^[0-9a-f]{64}$/);
    expect(enderecoDeVolta("instagram", 4781)).toBe("http://localhost:4781/uploads/volta/instagram");
    expect(() => linkDeLogin("instagram", 4781)).toThrow(/cadastre/);
  });
  it("mesma conta conectada de novo troca o token; a página nunca vê o token", () => {
    const a = guardarConta({ rede: "youtube", nome: "Canal", usuario: "UC1", token: "t1", expira: 0 });
    const b = guardarConta({ rede: "youtube", nome: "Canal", usuario: "UC1", token: "t2", expira: 0 });
    expect(b.id).toBe(a.id);
    expect(lerContas().filter((c) => c.usuario === "UC1").map((c) => c.token)).toEqual(["t2"]);
    expect(contaPublica(b)).not.toHaveProperty("token");
  });
  it("pedaços do TikTok entre 5 e 64 MB (o último absorve o resto)", () => {
    expect(pedacosTiktok(10e6)).toEqual({ chunk_size: 10e6, total_chunk_count: 1 });
    const MB = 1024 * 1024, t = 200 * MB + 123;
    const p = pedacosTiktok(t);
    const ultimo = t - (p.total_chunk_count - 1) * p.chunk_size;
    expect(ultimo).toBeGreaterThanOrEqual(p.chunk_size);
    expect(ultimo).toBeLessThan(128 * MB);
  });
  it("capa em 2 linhas equilibradas e legenda .srt da fala", () => {
    expect(quebrarCapa("o cervo mais raro do mundo")).toBe("O CERVO MAIS\nRARO DO MUNDO");
    const p = join(pasta, "v3");
    mkdirSync(p, { recursive: true });
    const pal = (palavra: string, inicio: number) => ({ palavra, inicio, fim: inicio + 0.4, confianca: 1 });
    writeFileSync(join(p, "transcricao_decupada.json"), JSON.stringify({ modelo: "x", dispositivo: "cpu", idioma: "pt", duracao_s: 5, segundos_gastos: 1, segmentos: [{ inicio: 0, fim: 5, texto: "", palavras: [pal("O", 0), pal("cervo", 0.5), pal("preto.", 1), pal("Raro!", 3.5)] }] }));
    writeFileSync(join(p, "legenda.json"), JSON.stringify({ trocar: { cervo: "VEADO" } }));
    expect(srtDaFala(p)).toBe("1\n00:00:00,000 --> 00:00:01,400\nO VEADO preto.\n\n2\n00:00:03,500 --> 00:00:03,900\nRaro!\n");
  });
  it("fila: espera a hora (menos no YouTube, que agenda lá) e anota o erro", async () => {
    const base = { id: "", criado: "", video: "v", arquivo: "x", conta: "c", nome_conta: "n", dados: {}, estado: "esperando" as const };
    const futuro = new Date(Date.now() + 3600e3).toISOString();
    expect(pronto({ ...base, rede: "instagram", quando: futuro })).toBe(false);
    expect(pronto({ ...base, rede: "youtube", quando: futuro })).toBe(false);
    expect(pronto({ ...base, rede: "youtube", quando: futuro, naRede: true })).toBe(true);
    writeFileSync(join(process.env.SHARINGAN_CONTAS!, "agenda.json"), JSON.stringify([{ ...base, id: "a", rede: "tiktok", quando: null }, { ...base, id: "b", rede: "tiktok", quando: futuro }]));
    await rodarAgenda(async () => { throw new Error("sem rede"); });
    const ag = lerAgenda();
    expect(ag.find((i) => i.id === "a")).toMatchObject({ estado: "erro", erro: "sem rede" });
    expect(ag.find((i) => i.id === "b")?.estado).toBe("esperando");
  });
});
