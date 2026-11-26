import { describe, expect, it } from "vitest";
import { quadrosRgb } from "../src/ferramentas.ts";
import { AcumuladorDeCor, classificarBorda, hsv, razaoVinheta, type TipoQuadro } from "../src/medir/imagem.ts";
import { medirVolume } from "../src/medir/ficha.ts";
import { cheio, cinza, cinzaVinheta, flutuante, pilar, tarja, textoNoPreto, tomBase, tomMais6, vermelhoAzul } from "./videos.ts";

const W = 320, H = 180;

async function amostras(arquivo: string): Promise<Uint8Array[]> {
  const qs: Uint8Array[] = [];
  for await (const q of quadrosRgb(arquivo, { largura: W, altura: H, fps: 2 })) qs.push(q);
  return qs;
}

async function tipos(arquivo: string): Promise<TipoQuadro[]> {
  return (await amostras(arquivo)).map((q) => classificarBorda(q, W, H));
}

describe("borda preta", () => {
  it.each([
    ["pilar", pilar.arquivo],
    ["tarja", tarja.arquivo],
    ["cheio", cheio.arquivo],
    ["flutuante", flutuante.arquivo],
    ["fundo_escuro", textoNoPreto.arquivo],
  ])("todo quadro sai como %s", async (esperado, arquivo) => {
    const t = await tipos(arquivo);
    expect(t.length).toBeGreaterThanOrEqual(5);
    expect(new Set(t)).toEqual(new Set([esperado]));
  });

  it("nome gigante sobre fundo bem escuro (com margem dos lados) é design, não borda; faixa num lado só continua borda", () => {
    const pinta = (q: Uint8Array, xa: number, xb: number, ya: number, yb: number, v: number) => {
      for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) q.fill(v, (y * W + x) * 3, (y * W + x) * 3 + 3);
    };
    // duas linhas de letras enormes (blocos cheios) com 7% de margem dos lados, fundo quase preto
    const nome = new Uint8Array(W * H * 3).fill(6);
    pinta(nome, 22, W - 22, 14, 80, 240);
    pinta(nome, 22, W - 22, 92, 168, 220);
    expect(classificarBorda(nome, W, H)).not.toBe("borda_parcial");
    // vídeo deslocado: faixa preta só em cima, imagem encostando nos lados e embaixo
    const faixa = new Uint8Array(W * H * 3).fill(0);
    pinta(faixa, 0, W, 30, H, 180);
    expect(classificarBorda(faixa, W, H)).toBe("borda_parcial");
  });

  it("lado escuro que clareia aos poucos (degradê) não é borda", () => {
    const q = new Uint8Array(W * H * 3);
    // cada linha clareia em x diferente: degradê inclinado
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) q.fill(Math.min(255, Math.max(0, Math.round(((x - y) / W) * 400))), (y * W + x) * 3, (y * W + x) * 3 + 3);
    expect(classificarBorda(q, W, H)).toBe("cheio");
  });

  it("palavra digitada com cursor (bloco pequeno e cheio) no preto é desenho, não janela", () => {
    const q = new Uint8Array(W * H * 3);
    for (let y = 78; y < 102; y++) for (let x = 130; x < 190; x++) q.set([220, 30, 30], (y * W + x) * 3);
    expect(classificarBorda(q, W, H)).toBe("fundo_escuro");
  });

  it("vídeo 4:3 dentro de moldura preta nos 4 lados é janela", () => {
    const q = new Uint8Array(W * H * 3);
    for (let y = 20; y < 160; y++) for (let x = 60; x < 260; x++) q.set([120 + (x % 50), 140, 90 + (y % 40)], (y * W + x) * 3);
    expect(classificarBorda(q, W, H)).toBe("janela");
  });

  it("quadro todo preto sai como preto", () => {
    expect(classificarBorda(new Uint8Array(W * H * 3), W, H)).toBe("preto");
  });
});

describe("vinheta", () => {
  it("cinza liso fica perto de 1 e com vinheta cai bem abaixo", async () => {
    const liso = razaoVinheta((await amostras(cinza.arquivo))[0], W, H)!;
    const vin = razaoVinheta((await amostras(cinzaVinheta.arquivo))[0], W, H)!;
    expect(liso).toBeGreaterThan(0.97);
    expect(vin).toBeLessThan(0.8);
  });
});

describe("cor", () => {
  it("metade vermelha e metade azul: paleta com as duas, cerca de 50% cada", async () => {
    const acc = new AcumuladorDeCor();
    for (const q of await amostras(vermelhoAzul.arquivo)) acc.adicionar(q);
    const [a, b] = acc.paleta();
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const perto = (h: string, alvo: number[]) => Math.hypot(...rgb(h).map((v, i) => v - alvo[i])) < 40;
    const cores = [a.hex, b.hex];
    expect(cores.some((c) => perto(c, [255, 0, 0]))).toBe(true);
    expect(cores.some((c) => perto(c, [0, 0, 255]))).toBe(true);
    for (const p of [a, b]) expect(Math.abs(p.parcela - 0.5)).toBeLessThan(0.05);
    const m = acc.faixasDeMatiz();
    expect(m[0].parcela + m[11].parcela).toBeGreaterThan(0.45); // vermelho
    expect(m[8].parcela).toBeGreaterThan(0.45); // azul, 240 graus
  });

  it("hsv dá o matiz certo", () => {
    expect(hsv(255, 0, 0)[0]).toBe(0);
    expect(hsv(0, 255, 0)[0]).toBe(120);
    expect(hsv(0, 0, 255)[0]).toBe(240);
  });
});

describe("volume", () => {
  it("6 dB a mais no arquivo dá 6 LU a mais na medida", async () => {
    const a = (await medirVolume(tomBase.arquivo, true))!;
    const b = (await medirVolume(tomMais6.arquivo, true))!;
    expect(Math.abs(b.lufs_integrado - a.lufs_integrado - 6)).toBeLessThan(0.3);
  });

  it("sem áudio devolve null", async () => {
    expect(await medirVolume(cheio.arquivo, false)).toBeNull();
  });
});

describe("texto digitado no preto (uma linha, letra cheia e com brilho)", () => {
  it("não é borda, em nenhum lado", () => {
    const W2 = 320, H2 = 180;
    const q = new Uint8Array(W2 * H2 * 3);
    // uma linha de "texto" bem cheia (como letra grossa com brilho), à esquerda do meio
    for (let y = 80; y < 98; y++) for (let x = 40; x < 150; x++) if ((x >> 2) % 3 !== 0) q.set([235, 29, 32], (y * W2 + x) * 3);
    expect(classificarBorda(q, W2, H2)).toBe("fundo_escuro");
  });
});
