import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { areaDasFaixas } from "../src/enquadrar/area.ts";
import { ehGrupo, planejarClipe, planejarPlano, preencher, recorteCheio, seguirRosto, ROSTO_ALTURA, type Amostra } from "../src/enquadrar/camera.ts";
import type { Caixa } from "../src/enquadrar/detectar.ts";
import { enquadrarClipe } from "../src/enquadrar/enquadrar.ts";
import { expressao, simplificar } from "../src/enquadrar/render.ts";
import { lerFicha } from "../src/medir/ficha.ts";
import type { Faixas } from "../src/medir/imagem.ts";
import { carregarModo, listarModos } from "../src/modos.ts";
import { PASTA, pilarComSom } from "./videos.ts";

const fut = carregarModo("fut");
const R = fut.enquadramento;
const A = 16 / 9;
const rosto = (cx: number, cy: number, lado = 60): Caixa => ({ classe: "rosto", x: cx - lado / 2, y: cy - lado / 2, w: lado, h: lado, nota: 0.9 });
const amostras = (n: number, f: (i: number) => Caixa[], passo = 0.2): Amostra[] => Array.from({ length: n }, (_, i) => ({ t: i * passo, caixas: f(i) }));

describe("modos", () => {
  it("todo arquivo em modos/ é válido e o fut existe", () => {
    expect(listarModos()).toContain("fut");
    for (const m of listarModos()) expect(carregarModo(m).nome).toBe(m);
  });
  it("modo que não existe dá erro claro", () => {
    expect(() => carregarModo("nao-existe")).toThrow(/não existe/);
  });
});

describe("câmera: recorte nunca sai da imagem (nunca sobra borda)", () => {
  it("em 300 casos aleatórios, de vídeo em pé a panorâmico, com o assunto em qualquer lugar", () => {
    let semente = 7;
    const aleatorio = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 300; k++) {
      const W = 2 * Math.round(200 + aleatorio() * 1800), H = 2 * Math.round(200 + aleatorio() * 1800);
      const am = amostras(15, (i) => [rosto(aleatorio() * W, aleatorio() * H, 20 + i)]);
      const p = planejarPlano(am, 0, 3, { x: 0, y: 0, w: W, h: H }, A, R);
      expect(p.w).toBeLessThanOrEqual(W);
      expect(p.h).toBeLessThanOrEqual(H);
      expect(Math.abs(p.w / p.h - A)).toBeLessThan(0.02);
      for (const q of p.pontos) {
        expect(q.x).toBeGreaterThanOrEqual(0);
        expect(q.y).toBeGreaterThanOrEqual(0);
        expect(q.x + p.w).toBeLessThanOrEqual(W);
        expect(q.y + p.h).toBeLessThanOrEqual(H);
      }
    }
  });

  it("respeita o limite do plano (área útil menor que a do clipe)", () => {
    const am = amostras(10, () => [rosto(50, 300)]);
    const lim = { x: 300, y: 0, w: 608, h: 1080 };
    const p = planejarPlano(am, 0, 2, lim, A, R);
    for (const q of p.pontos) {
      expect(q.x).toBeGreaterThanOrEqual(300);
      expect(q.x + p.w).toBeLessThanOrEqual(908);
    }
  });
});

describe("câmera: assunto no centro", () => {
  it("rosto parado fora do meio: aproxima e centraliza, câmera parada", () => {
    const am = amostras(15, () => [rosto(1150, 500, 120)]);
    const p = planejarPlano(am, 0, 3, { x: 0, y: 0, w: 1920, h: 1080 }, A, R);
    expect(p.assunto).toBe("rosto");
    expect(p.camera).toBe("parada");
    expect(p.zoom).toBeGreaterThan(1);
    const q = p.pontos[0];
    expect(Math.abs(q.x + p.w / 2 - 1150) / p.w).toBeLessThan(0.02);
    // rosto a 45% da altura do recorte
    expect(Math.abs((500 - q.y) / p.h - ROSTO_ALTURA)).toBeLessThan(0.02);
  });

  it("rosto colado na beirada: zoom para no máximo do modo e o recorte encosta na beirada", () => {
    const am = amostras(10, () => [rosto(30, 540)]);
    const p = planejarPlano(am, 0, 2, { x: 0, y: 0, w: 1920, h: 1080 }, A, R);
    expect(p.zoom).toBeCloseTo(R.zoom_maximo, 1);
    expect(p.pontos[0].x).toBe(0);
  });

  it("vídeo em pé: usa a largura inteira e acerta a altura do rosto", () => {
    const am = amostras(10, () => [rosto(540, 700, 200)]);
    const p = planejarPlano(am, 0, 2, { x: 0, y: 0, w: 1080, h: 1920 }, A, R);
    expect(p.w).toBe(1080);
    expect(Math.abs((700 - p.pontos[0].y) / p.h - ROSTO_ALTURA)).toBeLessThan(0.02);
  });

  it("rosto andando: câmera acompanha, sem passar da velocidade máxima", () => {
    const am = amostras(30, (i) => [rosto(400 + i * 40, 540)]);
    const p = planejarPlano(am, 0, 6, { x: 0, y: 0, w: 1920, h: 1080 }, A, R);
    expect(p.camera).toBe("acompanha");
    for (let i = 1; i < p.pontos.length; i++) {
      const dt = p.pontos[i].t - p.pontos[i - 1].t;
      expect(Math.abs(p.pontos[i].x - p.pontos[i - 1].x)).toBeLessThanOrEqual(R.camera.velocidade_max * p.w * dt + 1.01);
    }
  });

  it("sem nada achado: centro, zoom mínimo, câmera parada", () => {
    const p = planejarPlano(amostras(10, () => []), 0, 2, { x: 0, y: 0, w: 1920, h: 1080 }, A, R);
    expect(p.assunto).toBe("centro");
    expect(p.zoom).toBe(1);
    expect(p.camera).toBe("parada");
  });

  it("segue a mesma pessoa mesmo quando outro rosto fica maior", () => {
    // A anda devagar para a direita; B aparece do outro lado, maior, a partir da amostra 5
    const am = amostras(12, (i) => [rosto(500 + i * 5, 500, 80), ...(i >= 5 ? [rosto(1500, 500, 120)] : [])]);
    const serie = seguirRosto(am, 1920);
    for (const p of serie) expect(p!.x).toBeLessThan(700);
  });

  it("muitos rostos parecidos: plano de grupo, câmera parada sem zoom", () => {
    const am = amostras(10, (i) => [rosto(400, 500, 80 + i), rosto(900, 520, 80), rosto(1400, 480, 85)]);
    expect(ehGrupo(am[0].caixas)).toBe(true);
    const p = planejarPlano(am, 0, 2, { x: 0, y: 0, w: 1920, h: 1080 }, A, R);
    expect(p.assunto).toBe("grupo");
    expect(p.camera).toBe("parada");
    expect(p.zoom).toBe(1);
  });

  it("enquadramento seguro: sem zoom, parado no meio, mesmo com rosto", () => {
    const p = planejarPlano(amostras(10, () => [rosto(1500, 500)]), 0, 2, { x: 0, y: 0, w: 1920, h: 1080 }, A, R, true);
    expect(p.assunto).toBe("seguro");
    expect(p.zoom).toBe(1);
  });

  it("vídeo em pé no modo fut: fundo desfocado, vídeo inteiro, sem zoom", () => {
    const vertical = { x: 300, y: 0, w: 608, h: 1080 };
    const [p] = planejarClipe(amostras(10, () => [rosto(500, 400)]), [], 2, 1920, 1080, A, R, () => ({ limite: vertical, seguro: false }));
    expect(p.layout).toBe("desfoque");
    expect([p.w, p.h, p.pontos[0].x, p.pontos[0].y]).toEqual([608, 1080, 300, 0]);
  });

  it("vídeo em pé com estilo preencher: recorta e enche a tela", () => {
    const preencher = { ...R, vertical: { ...R.vertical, estilo: "preencher" as const } };
    const [p] = planejarClipe(amostras(10, () => [rosto(500, 400)]), [], 2, 1920, 1080, A, preencher, () => ({ limite: { x: 300, y: 0, w: 608, h: 1080 }, seguro: false }));
    expect(p.layout).toBe("recorte");
    expect(p.w).toBeLessThanOrEqual(608);
    for (const q of p.pontos) {
      expect(q.x).toBeGreaterThanOrEqual(300);
      expect(q.x + p.w).toBeLessThanOrEqual(908);
    }
  });

  it("vídeo deitado nunca usa o fundo desfocado", () => {
    const [p] = planejarClipe(amostras(10, () => []), [], 2, 1440, 1080, A, R);
    expect(p.layout).toBe("recorte");
  });

  it("divide pelos cortes e cada plano tem o seu assunto", () => {
    const am = amostras(20, (i) => (i < 10 ? [rosto(500, 500)] : []));
    const ps = planejarClipe(am, [2], 4, 1920, 1080, A, R);
    expect(ps.map((p) => p.assunto)).toEqual(["rosto", "centro"]);
    expect(ps.map((p) => [p.de_s, p.ate_s])).toEqual([[0, 2], [2, 4]]);
  });
});

describe("peças pequenas", () => {
  it("recorte cheio: 16:9 dentro de 9:16 usa a largura toda", () => {
    expect(recorteCheio(1080, 1920, A)).toEqual({ w: 1080, h: 1080 / A });
    expect(recorteCheio(1920, 1080, A).w).toBeCloseTo(1920);
  });
  it("preencher liga os buracos com reta e repete nas pontas", () => {
    expect(preencher([null, { x: 0, y: 0 }, null, { x: 10, y: 20 }, null])).toEqual([
      { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 10 }, { x: 10, y: 20 }, { x: 10, y: 20 },
    ]);
    expect(preencher([null, null])).toBeNull();
  });
  it("área útil: corta só o lado que tem faixa na maioria dos quadros", () => {
    const f = (esq: number, dir: number): Faixas => ({ tipo: "pilar", esq, dir, topo: 0, base: 0 });
    const a = areaDasFaixas([f(100, 100), f(100, 100), f(0, 0), f(100, 100)], 1920, 1080, 6);
    expect(a.x).toBe(602);
    expect(a.w).toBe(1920 - 602 - 602);
    expect(a.h).toBe(1080);
  });
  it("expressão do ffmpeg passa pelos pontos", () => {
    const avaliar = (e: string, t: number) => Function("t", `const clip=(x,a,b)=>Math.min(b,Math.max(a,x)); return ${e.replace(/\\,/g, ",")}`)(t);
    const e = expressao([{ t: 1, x: 100, y: 0 }, { t: 2, x: 200, y: 0 }, { t: 3, x: 150, y: 0 }], "x", 10, 1);
    expect(avaliar(e, 0)).toBeCloseTo(110);
    expect(avaliar(e, 0.5)).toBeCloseTo(160);
    expect(avaliar(e, 1.5)).toBeCloseTo(185);
    expect(avaliar(e, 9)).toBeCloseTo(160);
    expect(expressao([{ t: 0, x: 5, y: 0 }, { t: 1, x: 5, y: 0 }], "x", 0, 0)).toBe("5");
  });

  it("plano longo (600 pontos, zigue-zague): sem 'if' e com parênteses rasos (o ffmpeg recusa acima de ~100 níveis)", () => {
    const avaliar = (e: string, t: number) => Function("t", `const clip=(x,a,b)=>Math.min(b,Math.max(a,x)); return ${e.replace(/\\,/g, ",")}`)(t);
    const muitos = Array.from({ length: 600 }, (_, i) => ({ t: i * 0.2, x: 300 + (i % 2) * 40, y: 0 }));
    const longa = expressao(muitos, "x", 0, 0);
    expect(longa).not.toContain("if(");
    let nivel = 0, maior = 0;
    for (const c of longa) {
      if (c === "(") maior = Math.max(maior, ++nivel);
      if (c === ")") nivel--;
    }
    expect(maior).toBeLessThan(20);
    expect(avaliar(longa, 0.2 * 7)).toBeCloseTo(340);
    expect(avaliar(longa, 0.2 * 7 + 0.1)).toBeCloseTo(320);
  });

  it("simplificar tira pontos de trecho reto e mantém as dobras", () => {
    const ps = [0, 1, 2, 3, 4, 5].map((t) => ({ t, v: t < 3 ? t * 10 : 30 }));
    expect(simplificar(ps)).toEqual([{ t: 0, v: 0 }, { t: 3, v: 30 }, { t: 5, v: 30 }]);
  });
});

describe("enquadrar do começo ao fim (vídeo sintético)", () => {
  it.each([
    ["desfoque", "enq_pilar"],
    ["preencher", "enq_pilar_preencher"],
  ] as const)("vídeo em pé com faixa preta (%s): sai 16:9 cheio, sem borda, com a mesma duração e com som", async (estilo, nomePasta) => {
    const pasta = join(PASTA, nomePasta);
    const modo = { ...fut, enquadramento: { ...fut.enquadramento, vertical: { ...fut.enquadramento.vertical, estilo } } };
    const e = await enquadrarClipe(pilarComSom.arquivo, modo, pasta);
    expect(e.planos.every((p) => p.layout === (estilo === "desfoque" ? "desfoque" : "recorte"))).toBe(true);
    expect(e.area_util.w).toBeLessThan(e.fonte.largura);
    expect(e.conferencia!.com_borda_preta).toBe(0);
    expect(e.conferencia!.passou).toBe(true);
    const saida = join(pasta, "pilar_com_som_fut.mp4");
    expect(existsSync(saida)).toBe(true);
    const f = await lerFicha(saida);
    expect([f.largura, f.altura]).toEqual([1920, 1080]);
    expect(Math.abs(f.duracao_s - e.fonte.duracao_s)).toBeLessThan(0.1);
    expect(f.tem_audio).toBe(true);
  });
});
