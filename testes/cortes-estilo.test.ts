import { describe, expect, it } from "vitest";
import { acharPalavra, travas, type Dirigido } from "../src/cortes/direcao.ts";
import { enfeitesNoVideo, eventosEnfeites, filtroCenas, gerarAss, montagem, quebrar } from "../src/cortes/render.ts";
import { acharMoldeCorte } from "../src/cortes/moldes.ts";

const fala = ["isso", "é", "INFELIZMENTE", "o", "mar", "do", "GTA", "seis", "é", "lindo", "demais", "mesmo"].map((palavra, i) => ({ palavra, inicio: 10 + i * 0.5, fim: 10 + i * 0.5 + 0.4 }));
const vazio: Dirigido = { estilo: "metade", planos: [], brolls: [], motions: [], baloes: [] };

describe("agente de estilo: as travas", () => {
  it("acha a palavra dita perto do tempo, sem acento e sem caixa", () => {
    expect(acharPalavra(fala, "infelizmente", 11)).toEqual({ inicio: 11, fim: 11.4 });
    expect(acharPalavra(fala, "mar do GTA", 12)?.inicio).toBe(12);
    expect(acharPalavra(fala, "infelizmente", 30)).toBeNull();
  });
  it("zoom começa na palavra forte, é curto, e some se a palavra não foi dita", () => {
    const d = travas({ ...vazio, planos: [{ de: 10, ate: 16, plano: "zoom" }, { de: 13, ate: 15, plano: "zoom" }] }, fala, { zoom: [{ palavra: "infelizmente" }, { palavra: "abacaxi" }], gatilhos: [] });
    expect(d.planos).toHaveLength(1);
    expect(d.planos[0].de).toBeCloseTo(10.95);
    expect(d.planos[0].ate - d.planos[0].de).toBeLessThanOrEqual(1.8);
  });
  it("zoom não cai junto de B-roll e B-roll começa no gatilho", () => {
    const d = travas({ ...vazio, planos: [{ de: 12, ate: 13, plano: "zoom" }], brolls: [{ de: 11, ate: 14, busca: "GTA 6 ocean", onde: "metade" }] }, fala, { zoom: [{}], gatilhos: ["mar"] });
    expect(d.brolls[0].de).toBeCloseTo(11.9);
    expect(d.planos).toHaveLength(0);
  });
  it("um elemento por vez: motion que cruza balão sai; no máximo 2 destaques", () => {
    const m = (de: number, tipo: "numero" | "destaque") => ({ de, ate: de + 1.5, tipo, texto: "X", sub: "" });
    const d = travas({ ...vazio, baloes: [{ de: 10, ate: 13, texto: "?", autor: "" }], motions: [m(11, "numero"), m(20, "destaque"), m(30, "destaque"), m(40, "destaque")] }, fala, { zoom: [], gatilhos: [] });
    expect(d.motions.map((x) => x.de)).toEqual([20, 30]);
  });
});

describe("metade, motions e balão na montagem", () => {
  const cam = { caixa: { x: 670, y: 30, w: 1224, h: 690 }, largura: 1920, altura: 1080, tipo: "canto" as const, confianca: 1, manual: false, quadro_s: 1 };
  const mo = acharMoldeCorte("talking-head");
  it("na metade o rosto vai para baixo e a legenda para a divisa", () => {
    const m = montagem(mo, cam, 1920, 1080, 20, 0, {}, "cv", { planos: [{ ini: 4, fim: 7, plano: "metade" }] });
    expect(m.filtro).toContain("overlay=0:960:enable='between(t\\,4.00\\,7.00)'");
    const ass = gerarAss(mo, m, [{ t: "oi", de: 5, ate: 5.4 }, { t: "tchau", de: 9, ate: 9.4 }], []);
    expect(ass).toContain("\\pos(540,960)");
    // fora da metade e sem rastreio do rosto: supõe o rosto no meio da câmera e a legenda sai de cima dele
    const r = m.rostos!.at(-1)!, y9 = Number(/Dialogue: 0,0:00:09[^\n]*\\pos\(540,(\d+)\)/.exec(ass)![1]);
    expect(y9 < r.topo || y9 > r.queixo).toBe(true);
  });
  it("B-roll da metade ocupa só a metade de cima", () => {
    const f = filtroCenas([{ ini: 4, fim: 7, arquivo: "x.mp4", desde: 0, onde: "metade" }], 2, 1080, 1920, "v", () => true);
    expect(f.filtro).toContain("scale=1080:960");
  });
  it("motion e balão viram falas animadas no .ass e seguem os pedaços", () => {
    const e = enfeitesNoVideo({ motions: [{ de: 31, ate: 33, tipo: "numero", texto: "10 MILHÕES", sub: "de pré-venda" }], baloes: [{ de: 12, ate: 15, texto: "qual a sua memória mais feliz de GTA?", autor: "joao" }] }, [{ de: 10, ate: 20 }, { de: 30, ate: 40 }]);
    expect(e.motions![0].ini).toBeCloseTo(11);
    expect(e.baloes![0].ini).toBeCloseTo(2);
    const m = montagem(mo, cam, 1920, 1080, 20);
    const ev = eventosEnfeites(e, m).join("\n");
    expect(ev).toContain("Numero");
    expect(ev).toContain("10 MILHÕES");
    expect(ev).toContain("\\p1");
    expect(ev).toContain("@joao PERGUNTOU");
  });
  it("quebra o texto do balão em linhas curtas", () => {
    expect(quebrar("uma pergunta bem comprida do chat que não cabe numa linha só", 20)).toEqual(["uma pergunta bem", "comprida do chat que", "não cabe numa…"]);
  });
});
