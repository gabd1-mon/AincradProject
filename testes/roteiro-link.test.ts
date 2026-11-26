import { describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pedido } from "../src/produzir/claude.ts";
import { conferirLink, erroDoLink, estruturaDoLink, palavrasDaLegenda, type Rodar } from "../src/roteiro/link.ts";
import { montarRoteiro, pedidoRoteiro } from "../src/roteiro/roteiro.ts";

const LEGENDA = { events: [
  { tStartMs: 0, dDurationMs: 2500, segs: [{ utf8: "Ninguém te conta isso." }] },
  { tStartMs: 3000, dDurationMs: 3000, segs: [{ utf8: "O camelo não " }, { utf8: "guarda água." }] },
  { tStartMs: 6500, dDurationMs: 3000, segs: [{ utf8: "Mas o sangue dele aguenta." }] },
  { tStartMs: 10000, dDurationMs: 2000, segs: [{ utf8: "Segue para mais." }] },
] };
const RESP = JSON.stringify({ blocos: [{ nome: "Gancho", funcao: "segredo", de: 1 }, { nome: "Virada", funcao: "revela", de: 3 }], virada: 3, chamada: 4, tipo_chamada: "seguir", tom: "provocador", formula: "segredo → mito → virada → chamada" });
const falso = (pedidos: Pedido[] = []) => async (p: Pedido) => (pedidos.push(p), { texto: RESP, uso: {} as never });

/** yt-dlp falso: grava a legenda (ou o áudio) na pasta do -o e conta as chamadas. */
const ytFalso = (op: { legenda?: boolean; erro?: string }, chamadas: string[][] = []): Rodar => async (args) => {
  chamadas.push(args);
  if (op.erro) return { codigo: 1, saida: op.erro };
  const saida = args[args.indexOf("-o") + 1];
  if (args.includes("--skip-download") && op.legenda) writeFileSync(saida.replace("%(ext)s", "pt.json3"), JSON.stringify(LEGENDA));
  if (!args.includes("--skip-download")) writeFileSync(saida.replace("%(ext)s", "m4a"), "x");
  return { codigo: 0, saida: "" };
};

describe("roteiro inspirado num link", () => {
  it("aceita só http(s) e explica os erros do yt-dlp", () => {
    expect(() => conferirLink("meu video")).toThrow(/http/);
    expect(conferirLink(" https://youtu.be/x ")).toBe("https://youtu.be/x");
    expect(erroDoLink("ERROR: [Instagram] This content is private")).toMatch(/privado/);
    expect(erroDoLink("ERROR: Sign in to confirm your age")).toMatch(/login/);
    expect(erroDoLink("ERROR: Video unavailable")).toMatch(/disponível/);
  });

  it("legenda json3 vira palavras com tempo", () => {
    const p = palavrasDaLegenda(LEGENDA);
    expect(p[0]).toMatchObject({ palavra: "Ninguém", inicio: 0 });
    expect(p.find((x) => x.palavra === "guarda")?.inicio).toBeGreaterThan(3);
  });

  it("com legenda: não baixa o áudio, grava só a estrutura no cache e apaga a pasta temporária", async () => {
    const cache = mkdtempSync(join(tmpdir(), "link-"));
    const chamadas: string[][] = [], pedidos: Pedido[] = [];
    const r = await estruturaDoLink("https://youtu.be/abc", falso(pedidos), { rodar: ytFalso({ legenda: true }, chamadas), cache });
    expect(r.blocos.map((b) => b.nome)).toEqual(["Gancho", "Virada"]);
    expect(chamadas).toHaveLength(1);
    expect(readdirSync(cache)).toHaveLength(1); // só o .json da estrutura
    // mesmo link de novo: vem do cache, sem yt-dlp nem Claude
    await estruturaDoLink("https://youtu.be/abc", falso(pedidos), { rodar: ytFalso({ legenda: true }, chamadas), cache });
    expect(chamadas).toHaveLength(1);
    expect(pedidos).toHaveLength(1);
    rmSync(cache, { recursive: true, force: true });
  });

  it("sem legenda: baixa só o áudio e transcreve; a mídia é apagada", async () => {
    const cache = mkdtempSync(join(tmpdir(), "link-"));
    const chamadas: string[][] = [];
    const segmentos = [{ inicio: 0, fim: 12, texto: "", palavras: palavrasDaLegenda(LEGENDA) }];
    let audio = "";
    await estruturaDoLink("https://tiktok.com/@a/video/1", falso(), { rodar: ytFalso({}, chamadas), cache, transcrever: async (a) => ((audio = a), { modelo: "x", dispositivo: "cpu", idioma: "pt", duracao_s: 12, segundos_gastos: 0, segmentos }) });
    expect(chamadas[1]).toContain("bestaudio/best");
    expect(audio).toMatch(/audio\.m4a$/);
    expect(existsSync(audio)).toBe(false);
    rmSync(cache, { recursive: true, force: true });
  });

  it("link privado: erro claro e nada fica na pasta", async () => {
    const cache = mkdtempSync(join(tmpdir(), "link-"));
    await expect(estruturaDoLink("https://instagram.com/p/x", falso(), { rodar: ytFalso({ erro: "ERROR: login required" }), cache })).rejects.toThrow(/login/);
    expect(readdirSync(cache)).toHaveLength(0);
    rmSync(cache, { recursive: true, force: true });
  });

  it("o pedido usa a estrutura do link no lugar da do molde e proíbe copiar frases", () => {
    const fr = (de: number, ate: number, texto: string) => ({ id: "F", de_s: de, ate_s: ate, texto, primeira: 0, ultima: 0 });
    const referencia = montarRoteiro("link", "https://youtu.be/abc", [fr(0, 2, "Ninguém te conta isso."), fr(3, 6, "O camelo não guarda água."), fr(6.5, 9, "Mas o sangue aguenta."), fr(10, 12, "Segue para mais.")], JSON.parse(RESP));
    const p = pedidoRoteiro({ acao: "escrever", molde: { nome: "3d" }, estrutura: null, tema: "jumento", referencia });
    expect(p.tarefa).toContain("ESTRUTURA DO VÍDEO DE REFERÊNCIA");
    expect(p.tarefa).toContain("Nunca copie frases");
    expect(p.tarefa).not.toContain("ESTRUTURA DO MOLDE");
  });
});
