import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Chamador } from "../src/produzir/claude.ts";
import { buscarPolyPizza, elencoNoPedido, idsDoElenco, lerPersonagens, resolverElenco } from "../src/modelos3d/elenco.ts";
import { acoesDe, animacoesDoGlb, prepararModelos3D } from "../src/modelos3d/modelos.ts";
import { validarPlano } from "../src/plano/validar.ts";
import { carregarModo } from "../src/modos.ts";

/** .glb mínimo (cabeçalho + JSON) com as animações dadas. */
function glb(animacoes: string[] = []): Buffer {
  let j = JSON.stringify({ asset: { version: "2.0" }, animations: animacoes.map((name) => ({ name, channels: [], samplers: [] })) });
  while (j.length % 4) j += " ";
  const corpo = Buffer.from(j, "utf8");
  const cab = Buffer.alloc(20);
  cab.write("glTF", 0, "ascii");
  cab.writeUInt32LE(2, 4);
  cab.writeUInt32LE(20 + corpo.length, 8);
  cab.writeUInt32LE(corpo.length, 12);
  cab.write("JSON", 16, "ascii");
  return Buffer.concat([cab, corpo]);
}
const resposta = (corpo: string | Buffer, ok = true) => {
  const b = Buffer.isBuffer(corpo) ? corpo : Buffer.from(corpo);
  return { ok, status: ok ? 200 : 404, text: async () => String(corpo), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) } as unknown as Response;
};
const nadaChama: Chamador = async () => { throw new Error("não devia chamar a IA"); };

describe("elenco 3D", () => {
  it("limpa a resposta da IA: id em slug, nomes sem acento, um principal", () => {
    const ps = lerPersonagens({ personagens: [{ id: "Macaco Prego", tipo: "animal", nomes: ["Macaco", "macaco-prego"], busca: ["capuchin monkey"], habitat: "Sertão" }, { id: "pedra", tipo: "objeto", nomes: ["pedras"] }] });
    expect(ps[0]).toMatchObject({ id: "macaco-prego", principal: true, habitat: "sertao", busca: ["capuchin monkey"] });
    expect(ps[0].nomes).toEqual(expect.arrayContaining(["macaco", "macaco-prego", "macaco prego"]));
    expect(ps[1]).toMatchObject({ id: "pedra", tipo: "objeto", principal: false });
  });

  it("lê a busca do Poly Pizza (página, título, autor, miniatura)", async () => {
    const html = `<div><a href="/m/0yRz2AkLuuo"><div class="MuiCardMedia-root" title="monkey"><div><img src="https://static.poly.pizza/69e0460d.webp" class="w-full" alt="monkey"/></div></div></a><span><a class="x" href="/m/0yRz2AkLuuo">monkey</a></span><span class="sub"><a class="y" href="/u/Poly by Google">Poly by Google</a></span></div>`;
    const r = await buscarPolyPizza("monkey", (async () => resposta(html)) as unknown as typeof fetch);
    expect(r).toEqual([{ pagina: "0yRz2AkLuuo", titulo: "monkey", autor: "Poly by Google", miniatura: "https://static.poly.pizza/69e0460d.webp" }]);
  });

  it("ações do modelo pelos nomes das animações; estátua só fica parada", () => {
    expect(acoesDe(["Armature|Walk", "Idle", "Hammer", "Sit"])).toEqual(["andar", "parado", "bater", "sentar"]);
    expect(acoesDe([])).toEqual(["parado"]);
  });

  it("usa o modelo que já está na pasta do vídeo, desenha a pedra em código e pega o cavalo do catálogo, sem buscar nada", async () => {
    const proj = mkdtempSync(join(tmpdir(), "elenco-"));
    mkdirSync(join(proj, "modelos3d"));
    writeFileSync(join(proj, "modelos3d", "macaco.glb"), glb(["Idle", "Walk", "Hammer"]));
    writeFileSync(join(proj, "modelos3d", "macaco.json"), JSON.stringify({ id: "macaco", tipo: "animal", nomes: ["macaco", "macaco-prego"], licenca: "CC-BY 3.0", titulo: "monkey", autor: "Poly by Google", pagina: "https://poly.pizza/m/0yRz2AkLuuo" }));
    const baixados: string[] = [];
    const baixar = (async (url: string) => (baixados.push(url), resposta(glb(["Walk", "Idle", "Eating"])))) as unknown as typeof fetch;
    const el = await resolverElenco(proj, lerPersonagens({ personagens: [
      { id: "macaco-prego", tipo: "animal", principal: true, nomes: ["macaco", "macaco prego"], busca: ["capuchin"], habitat: "sertao" },
      { id: "pedra", tipo: "objeto", nomes: ["pedra"] },
      { id: "cavalo", tipo: "animal", nomes: ["cavalo"] },
    ] }), nadaChama, "R", {}, () => {}, baixar);
    expect(el.personagens.map((e) => [e.id, e.fonte])).toEqual([["macaco", "projeto"], ["pedra", "desenhado"], ["cavalo", "catalogo"]]);
    expect(el.personagens[0]).toMatchObject({ principal: true, habitat: "sertao", animado: true, acoes: ["andar", "parado", "bater"] });
    expect(baixados).toHaveLength(1);
    expect(readFileSync(join(proj, "creditos.txt"), "utf8")).toMatch(/monkey.*Poly by Google.*CC-BY 3\.0/);
    expect(idsDoElenco(el)).toMatchObject({ animais: ["macaco", "cavalo"], principal: "macaco" });
    expect(idsDoElenco(el).objetos).toContain("pedra");
    expect(elencoNoPedido(el)).toMatch(/"macaco" = BICHO DO VÍDEO.*ações: andar\|parado\|bater/);
    // a montagem acha o arquivo na pasta do vídeo e põe o caminho publicado nas cenas
    const cenas = [{ dados: { modelo3d: "macaco" } }, { dados: { modelo3d: "cavalo", objeto3d: "pedra" } }];
    const publicados: string[] = [];
    await prepararModelos3D(cenas, proj, () => {}, (a) => (publicados.push(a), `tmp/${publicados.length}.glb`), baixar);
    expect(cenas[0].dados).toMatchObject({ arquivo3d: "tmp/1.glb" });
    expect(cenas[1].dados).toMatchObject({ arquivo3d: "tmp/2.glb" });
    expect(cenas[1].dados).not.toHaveProperty("arquivo_objeto3d");
    expect(existsSync(join(proj, "modelos3d", "cavalo.glb"))).toBe(true);
    expect(animacoesDoGlb(join(proj, "modelos3d", "cavalo.glb"))).toEqual(["Walk", "Idle", "Eating"]);
  });

  it("dois personagens do mesmo bicho: cada um com a sua cor, o mesmo modelo baixado uma vez só", async () => {
    const proj = mkdtempSync(join(tmpdir(), "elenco-"));
    const baixados: string[] = [];
    const baixar = (async (url: string) => (baixados.push(url), resposta(glb(["Walk", "Idle"])))) as unknown as typeof fetch;
    const el = await resolverElenco(proj, lerPersonagens({ personagens: [
      { id: "cervo-preto", tipo: "animal", principal: true, nomes: ["cervo", "cervo preto"], busca: ["deer"], cor: "#000000" },
      { id: "cervo-amigo", tipo: "animal", modelo_de: "cervo-preto", nomes: ["amigo", "seu amigo"], busca: [] },
    ] }), nadaChama, "R", {}, () => {}, baixar);
    // preto puro some no vídeo: vira um tom escuro que ainda se vê
    expect(el.personagens[0]).toMatchObject({ id: "cervo", principal: true, cor: "#3A322E" });
    expect(el.personagens[1]).toMatchObject({ id: "cervo-amigo", modelo: "cervo", principal: false, nomes: ["cervo-amigo", "amigo", "seu amigo"] });
    expect(el.personagens[1].cor).toBeUndefined();
    expect(idsDoElenco(el).animais).toEqual(["cervo", "cervo-amigo"]);
    expect(elencoNoPedido(el)).toMatch(/"cervo" = BICHO DO VÍDEO.*COR #3A322E/);
    expect(elencoNoPedido(el)).toMatch(/companheiro/);
    const cenas: { dados: Record<string, unknown> }[] = [{ dados: { modelo3d: "cervo", companheiro: "cervo-amigo" } }, { dados: { modelo3d: "cervo-amigo" } }];
    await prepararModelos3D(cenas, proj, () => {}, (a) => a, baixar);
    expect(cenas[0].dados).toMatchObject({ cor_animal: "#3A322E", arquivo3d: join(proj, "modelos3d", "cervo.glb"), arquivo_companheiro: join(proj, "modelos3d", "cervo.glb") });
    expect(cenas[0].dados).not.toHaveProperty("cor_companheiro");
    expect(cenas[1].dados).toMatchObject({ arquivo3d: join(proj, "modelos3d", "cervo.glb") });
    expect(cenas[1].dados).not.toHaveProperty("cor_animal");
    expect(baixados).toHaveLength(1);
  });

  it("modelo que não é do elenco do vídeo não é baixado de lugar nenhum", async () => {
    const proj = mkdtempSync(join(tmpdir(), "elenco-"));
    await expect(prepararModelos3D([{ dados: { modelo3d: "unicornio" } }], proj, () => {}, (a) => a, nadaChama as unknown as typeof fetch)).rejects.toThrow(/não está no elenco/);
  });
});

describe("validador com elenco", () => {
  const modo = carregarModo("livre");
  const fala = (t: string, de: number) => t.split(" ").map((palavra, i) => ({ palavra, inicio: de + i * 0.3, fim: de + i * 0.3 + 0.25, confianca: 0.9 }));
  const plano = (cenas: { fala: string; modelo3d?: string; motivo?: string }[]) => ({
    versao: 1 as const, modo: "livre", narracao: { arquivo: "n.wav", duracao_s: cenas.length * 3 },
    cenas: cenas.map((c, i) => ({ id: `C0${i + 1}`, de_s: i * 3, ate_s: (i + 1) * 3, fala: c.fala, motivo: c.motivo ?? "ok", transicao: "corte" as const, texto_na_tela: null, visual: { tipo: "grafico" as const, modelo: "lv_animal3d", dados: { modelo3d: c.modelo3d, camera: "lateral_seguindo" } } })),
  });
  const elenco = { animais: ["macaco", "cavalo"], objetos: ["pedra"], principal: "macaco", nomes: { macaco: ["macaco"], cavalo: ["cavalo"] } };

  it("recusa bicho fora do elenco, bicho que a fala da cena não cita e bicho provisório", () => {
    const p = plano([
      { fala: "Você é um macaco", modelo3d: "gato" },
      { fala: "e não para por aí", modelo3d: "cavalo" },
      { fala: "o cavalo assustaria", modelo3d: "cavalo" },
      { fala: "Isso mesmo", modelo3d: "macaco", motivo: "FALTA: modelo do macaco (gato provisório)" },
    ]);
    const erros = validarPlano(p as never, [...fala("Você é um macaco", 0), ...fala("e não para por aí", 3), ...fala("o cavalo assustaria", 6), ...fala("Isso mesmo", 9)], null, modo, null, elenco).erros.join("\n");
    expect(erros).toMatch(/C01: o animal 3D "gato" não é do elenco/);
    expect(erros).toMatch(/C02: mostra "cavalo", mas a fala desta cena não cita/);
    expect(erros).not.toMatch(/C03/);
    expect(erros).toMatch(/C04: nada de bicho provisório/);
  });
});
