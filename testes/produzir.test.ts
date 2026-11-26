import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Catalogo } from "../src/catalogo/catalogar.ts";
import type { Palavra } from "../src/fala/transcrever.ts";
import { ajustarClipes, ajustarRitmo, expandir, ritmoPorFrase } from "../src/produzir/compacto.ts";
import { lerUso } from "../src/produzir/claude.ts";
import { extrairJson, falaNumerada, juntarAudio, produzir } from "../src/produzir/produzir.ts";
import { blocoFixo } from "../src/produzir/regras.ts";

/** 12 palavras, 0,5 s cada, w0 começa em 0. */
const palavras: Palavra[] = Array.from({ length: 12 }, (_, i) => ({ palavra: `p${i}`, inicio: i * 0.5, fim: i * 0.5 + 0.4, confianca: 0.9 }));
const nomes = ["a.mp4", "b.mp4"];
const plano = (txt: string) => expandir(txt, palavras, nomes, 6, "n.wav");

describe("lista compacta", () => {
  it("expande cenas começando em palavra e fechando na próxima", () => {
    const p = plano("0 | c 0 5 | texto=GOL~x tr=flash sons=plops | abre\n4 | g numero_grande {\"numero\":\"10\"} f 1 2 | | número\nT 4 epico 4 6");
    expect(p.cenas).toHaveLength(2);
    expect(p.cenas[0]).toMatchObject({ id: "C01", de_s: 0, ate_s: 2, fala: "p0 p1 p2 p3", texto_na_tela: "GOL|x", transicao: "flash", sons: ["plops"] });
    expect(p.cenas[1]).toMatchObject({ de_s: 2, ate_s: 6, visual: { tipo: "grafico", modelo: "numero_grande", dados: { numero: "10" }, fundo: { clipe: "b.mp4", inicio_s: 2 } } });
    expect(p.trilha).toEqual([{ de_s: 2, clima: "epico", nivel_db: 4, subida_s: 6 }]);
  });
  it("erra alto: clipe ou palavra que não existe, linha sem imagem", () => {
    expect(() => plano("0 | c 9 1 | | x")).toThrow(/clipe 9/);
    expect(() => plano("99 | c 0 1 | | x")).toThrow(/palavra 99/);
    expect(() => plano("0 | ??? | | x")).toThrow(/sem imagem/);
  });
  it("ajustarClipes anda para um plano do clipe que dure a cena", () => {
    const cat = { clipes: [{ arquivo: "a.mp4", planos: [{ de_s: 0, ate_s: 1 }, { de_s: 1, ate_s: 9 }] }] } as unknown as Catalogo;
    const p = ajustarClipes(plano("0 | c 0 0.2 | | x"), cat, 3);
    expect(p.cenas[0].visual).toMatchObject({ tipo: "clipe", inicio_s: 1.05 });
  });
});

describe("pontos de decisão", () => {
  it("falaNumerada põe marcador a cada 3 palavras", () => {
    expect(falaNumerada(palavras)).toMatch(/\[0\]p0 p1 p2 \[3\]p3/);
  });
  it("extrairJson ignora cerca de código", () => {
    expect(extrairJson("```json\n{\"a\":[1]}\n```")).toEqual({ a: [1] });
    expect(extrairJson("ok [1,2]")).toEqual([1, 2]);
  });
  it("bloco fixo é estável e traz as regras da skill, do DESIGN.md e o formato", () => {
    const b = blocoFixo();
    expect(blocoFixo()).toBe(b);
    for (const trecho of ["nenhuma imagem de clipe passa de 3 s", "LISTA COMPACTA", "IDENTIDADE VISUAL"]) expect(b).toContain(trecho);
  });
  it("lerUso soma os campos do JSON do claude -p", () => {
    expect(lerUso({ usage: { input_tokens: 3, output_tokens: 4, cache_read_input_tokens: 5, cache_creation_input_tokens: 6 }, total_cost_usd: 0.1, duration_ms: 2000 })).toEqual({ entrada: 3, saida: 4, cache_lido: 5, cache_criado: 6, custo_usd: 0.1, segundos: 2 });
  });
});

describe("linha de produção", () => {
  const pasta = () => mkdtempSync(join(tmpdir(), "prod-"));
  it("não monta sem briefing (briefing antes de qualquer render)", async () => {
    const chamadas: string[] = [];
    await expect(produzir({ projeto: pasta(), aprovado: true, chamar: async (p) => (chamadas.push(p.ponto), { texto: "", uso: {} as never }), rodar: (c) => chamadas.push(c) })).rejects.toThrow(/briefing/);
    expect(chamadas).toEqual([]);
  });
  it("com briefing e --aprovado roda montar e depois avaliar, sem chamar o Claude", async () => {
    const projeto = pasta();
    writeFileSync(join(projeto, "briefing.md"), "ok");
    const cmds: string[] = [];
    await produzir({ projeto, aprovado: true, chamar: async () => { throw new Error("não devia chamar"); }, rodar: (_c, a) => cmds.push(a[1]) });
    expect(cmds).toEqual(["montar", "avaliar"]);
  });
  it("junta narração em partes na ordem numérica", () => {
    const projeto = pasta();
    for (const n of ["narracao_2.m4a", "narracao_10.m4a", "narracao_1.m4a"]) writeFileSync(join(projeto, n), "");
    mkdirSync(join(projeto, "x"));
    let args: string[] = [];
    juntarAudio(projeto, (_c, a) => (args = a));
    const lista = readFileSync(join(projeto, "partes.txt"), "utf8");
    expect(lista.split("\n").map((l) => l.match(/narracao_(\d+)/)![1])).toEqual(["1", "2", "10"]);
    expect(args).toContain("concat");
  });
});

describe("lista compacta: 1ª coluna", () => {
  it("aceita [n] e a própria palavra", () => {
    const p = plano(`[0] | g nome_gigante {"texto":"A"} | | x\n${palavras[2].palavra} | g nome_gigante {"texto":"B"} | | y`);
    expect(p.cenas.map((c) => c.de_s)).toEqual([0, palavras[2].inicio]);
  });
});

describe("lista compacta: | dentro do json", () => {
  it("não quebra a coluna no | do texto da peça", () => {
    const p = plano(`0 | g lv_tipografia {"texto":"*Se inscreve*|no canal"} | tr=zoom | motivo`);
    expect(p.cenas[0].visual).toMatchObject({ modelo: "lv_tipografia", dados: { texto: "*Se inscreve*|no canal" } });
    expect(p.cenas[0].transicao).toBe("zoom");
  });
});

describe("ritmo do molde", () => {
  it("junta cena curta com a seguinte e troca a transição fora da lista", () => {
    const p = plano(`0 | g nome_gigante {"texto":"A"} | tr=flash | a\n2 | g nome_gigante {"texto":"B"} | tr=zoom | b\n4 | g nome_gigante {"texto":"C"} | tr=glitch | c\n8 | g nome_gigante {"texto":"D"} | | d`);
    const r = ajustarRitmo(p, { ritmo: { cena_min_s: 1.6 }, transicoes: ["corte", "zoom"] });
    expect(r.cenas.every((c) => c.ate_s - c.de_s >= 1.6 || c === r.cenas[0])).toBe(true);
    expect(r.cenas.map((c) => c.transicao).every((t) => ["corte", "zoom"].includes(t))).toBe(true);
    expect(r.cenas[r.cenas.length - 1].ate_s).toBe(6);
  });
});

describe("troca de cena na troca de frase", () => {
  it("cena começa no início da frase e respeita mínimo e máximo", () => {
    // palavras de 0,5 s; frases começam em 0, 2 e 4 s (p0, p4, p8)
    const frases = [{ de_s: 0 }, { de_s: 2 }, { de_s: 4 }];
    const p = plano(`0 | g nome_gigante {"texto":"A"} | | a\n3 | g nome_gigante {"texto":"B"} | | b\n5 | g nome_gigante {"texto":"C"} | | c`);
    const r = ritmoPorFrase(p, frases, palavras, { ritmo: { cena_min_s: 1.5, cena_max_s: 8 } });
    expect(r.cenas.map((c) => c.de_s)).toEqual([0, 2]);
    expect(r.cenas[r.cenas.length - 1].ate_s).toBe(6);
    const longa = ritmoPorFrase(plano(`0 | g nome_gigante {"texto":"A"} | | a`), frases, palavras, { ritmo: { cena_min_s: 1, cena_max_s: 3 } });
    expect(longa.cenas.map((c) => c.de_s)).toEqual([0, 2, 4]);
  });
});

describe("contexto da ação", () => {
  it("tira o galope quando a fala não fala de correr", () => {
    const p = plano(`0 | g lv_animal3d {"modelo3d":"burro","acao":"galopar","camera":"disparada"} | | x`);
    const r = ritmoPorFrase(p, [{ de_s: 0 }], palavras, {});
    expect(r.cenas[0].visual).toMatchObject({ dados: { acao: "andar", camera: "lateral_seguindo" } });
  });
});

describe("contexto do destaque", () => {
  it("tira o anel quando a fala não nomeia a parte", () => {
    const p = plano(`0 | g lv_animal3d {"modelo3d":"burro","destaque":"cabeca"} | | x`);
    expect(ritmoPorFrase(p, [{ de_s: 0 }], palavras, {}).cenas[0].visual).not.toHaveProperty("dados.destaque");
  });
});

describe("a fala manda na câmera do 3D", () => {
  const cena3d = (dados: string) => plano(`0 | g lv_animal3d ${dados} | | x`);
  const comFala = (fala: string, dados: string) => {
    const ps = fala.split(" ").map((p, i) => ({ palavra: p, inicio: i * 0.5, fim: i * 0.5 + 0.4, confianca: 0.9 }));
    const p = expandir(`0 | g lv_animal3d ${dados} | | x`, ps, nomes, ps.length * 0.5, "n.wav");
    return ritmoPorFrase(p, [{ de_s: 0 }], ps, {}).cenas[0].visual as { dados: Record<string, unknown> };
  };
  it("chifre vai no chifre, cupim no cupim, estômago no raio X", () => {
    expect(comFala("ele tem um grande par de chifres", `{"modelo3d":"touro","camera":"close_cascos"}`).dados).toMatchObject({ camera: "close_chifres", destaque: "chifres" });
    expect(comFala("nas costas dele existe o cupim", `{"modelo3d":"touro","camera":"close_cascos"}`).dados).toMatchObject({ camera: "close_costas", destaque: "costas" });
    expect(comFala("seu estômago tem quatro compartimentos", `{"modelo3d":"vaca","camera":"orbita"}`).dados).toMatchObject({ raiox: true, orgao: "estomago" });
  });
  it("close sem a parte na fala vira câmera aberta", () => {
    const d = comFala("ele é comum em raças zebuínas", `{"modelo3d":"touro","camera":"close_cascos"}`).dados;
    expect(String(d.camera).startsWith("close")).toBe(false);
    void cena3d;
  });
  it("duas cenas seguidas não repetem a câmera (briga vira cabeça com cabeça)", () => {
    const fala = "ele usa os chifres para se defender. e para disputar espaço.";
    const ps = fala.split(" ").map((p, i) => ({ palavra: p, inicio: i * 0.5, fim: i * 0.5 + 0.4, confianca: 0.9 }));
    const p = expandir(`0 | g lv_animal3d {"modelo3d":"touro","camera":"lateral_seguindo"} | | x\n6 | g lv_animal3d {"modelo3d":"touro","camera":"lateral_seguindo"} | | x`, ps, nomes, ps.length * 0.5, "n.wav");
    const cs = ritmoPorFrase(p, [{ de_s: 0 }, { de_s: 3 }], ps, {}).cenas.map((c) => (c.visual as { dados: Record<string, unknown> }).dados.camera);
    expect(cs[0]).not.toBe(cs[1]);
  });
  it("raio X, filhote e rótulo não vazam para cena que não fala deles", () => {
    const d = comFala("quer aprender a fazer vídeos como esse", `{"modelo3d":"vaca","camera":"orbita","raiox":true,"orgao":"estomago","filhote":true,"rotulo":"ABOMASO"}`).dados;
    expect(d.raiox).toBeUndefined();
    expect(d.filhote).toBeUndefined();
    expect(d.rotulo).toBeUndefined();
    expect(comFala("os chifres não são ocos", `{"modelo3d":"touro","rotulo":"NÃO SÃO OCOS"}`).dados.rotulo).toBe("NÃO SÃO OCOS");
  });
});
