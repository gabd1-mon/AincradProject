import { describe, expect, it } from "vitest";
import { sonsDisponiveis, travasHumor } from "../src/cortes/humor.ts";
import { areaDoJogo, enfeitesNoVideo, eventosEnfeites, filtroCenas, montagem } from "../src/cortes/render.ts";
import { ehJogo, ehTalking } from "../src/cortes/direcao.ts";
import { acharMoldeCorte } from "../src/cortes/moldes.ts";
import { EsquemaCorte } from "../src/cortes/projeto.ts";

const corte = (molde: string) => EsquemaCorte.parse({ id: "v01", tipo: "vertical", titulo: "t", headline: "H", categoria: "", por_que: "", forca: 6, trechos: [{ de: 100, ate: 170 }], molde });
const dentro = (a: number, b: number) => a >= 100 && b <= 170;
const sons = ["fracasso", "bonk", "subida", "grilos"];

describe("agente de humor: as travas", () => {
  it("meme curto, em caixa alta, espaçado 20 s e fora do que o diretor já pôs", () => {
    const h = travasHumor({ memes: [
      { de: "1:45", ate: "1:47", texto: "o plano era perfeito" },
      { de: "1:50", ate: "1:52", texto: "perto demais do outro" },
      { de: "2:20", ate: "2:22", texto: "em cima do balão" },
      { de: "2:40", ate: "2:42", texto: "" },
      { de: "5:00", ate: "5:02", texto: "fora do corte" },
    ] }, { desl: 0, dentro, sons, ocupado: [{ de: 139, ate: 143 }] });
    expect(h.memes.map((m) => m.texto)).toEqual(["O PLANO ERA PERFEITO"]);
    expect(h.memes[0]).toMatchObject({ tipo: "meme", de: 105 });
  });

  it("efeito só dos que existem, espaçado 8 s; a subida começa 2 s antes do momento", () => {
    const h = travasHumor({ efeitos: [
      { de: "1:50", som: "subida", no_momento: true },
      { de: "1:52", som: "bonk" },
      { de: "2:00", som: "fracasso.wav" },
      { de: "2:20", som: "vine-boom" },
    ] }, { desl: 0, dentro, sons, ocupado: [] });
    expect(h.efeitos.map((e) => [e.de, e.som])).toEqual([[108, "som:subida.wav"], [120, "som:fracasso.wav"]]);
  });

  it("tempos da live viram tempos do vídeo pelo deslocamento", () => {
    const h = travasHumor({ memes: [{ de: "1:55", ate: "1:57", texto: "confia" }] }, { desl: 10, dentro, sons, ocupado: [] });
    expect(h.memes[0].de).toBe(105);
  });

  it("os sons de humor gerados pelo SHARINGAN estão na pasta", () => {
    expect(sonsDisponiveis()).toEqual(expect.arrayContaining(["fracasso", "bonk", "boing", "arranhao", "grilos", "ding"]));
  });
});

describe("diretor em cortes de gameplay", () => {
  it("streamer em cima é gameplay; talking head não", () => {
    expect(ehJogo(corte("streamer-em-cima"))).toBe(true);
    expect(ehTalking(corte("streamer-em-cima"))).toBe(false);
    expect(ehJogo(corte("talking-head"))).toBe(false);
    expect(ehJogo(corte("longo-limpo"))).toBe(false);
  });

  it("o B-roll 'jogo' cobre só a faixa do jogo e deixa o streamer à vista", () => {
    const mo = acharMoldeCorte("streamer-em-cima");
    const area = areaDoJogo("cam-cima-jogo-baixo", mo.divisao, 1080, 1920)!;
    expect(area).toEqual({ y: 768, h: 1152 });
    const f = filtroCenas([{ ini: 1, fim: 3, arquivo: "proj:broll/x.mp4", desde: 0, onde: "jogo" }], 1, 1080, 1920, "v", () => true, "p", area);
    expect(f.filtro).toContain("scale=1080:1152");
    expect(f.filtro).toContain("overlay=0:768");
    // jogo em cima: a faixa é a de cima
    expect(areaDoJogo("jogo-cima-cam-baixo", 0.58, 1080, 1920)).toEqual({ y: 0, h: 1114 });
    // deitado ou tela inteira: sem faixa (vira tela toda)
    expect(areaDoJogo("cam-cima-jogo-baixo", 0.4, 1920, 1080)).toBeUndefined();
    expect(areaDoJogo("jogo-cheio-cam-flutuando", 0.4, 1080, 1920)).toBeUndefined();
  });

  it("meme vira legenda no .ass e o efeito da piada cai no tempo do vídeo", () => {
    const mo = acharMoldeCorte("streamer-em-cima");
    const m = montagem(mo, { largura: 1920, altura: 1080, caixa: { x: 1500, y: 0, w: 420, h: 300 } } as never, 1920, 1080, 60);
    const enf = enfeitesNoVideo({ motions: [{ de: 110, ate: 112, tipo: "meme", texto: "CONFIA", sub: "" }], efeitos: [{ de: 115, som: "som:bonk.wav", volume: 0.8 }, { de: 200, som: "som:bonk.wav", volume: 0.8 }] }, [{ de: 100, ate: 170 }]);
    expect(enf.efeitos).toEqual([{ arquivo: "som:bonk.wav", ini: 15, volume: 0.8 }]);
    const ev = eventosEnfeites(enf, m);
    expect(ev.some((l) => l.includes(",Meme,") && l.includes("CONFIA"))).toBe(true);
  });
});

import { travasMidias, tempoDoMeme } from "../src/cortes/humor.ts";
import { caminhoDoMeme, memesEmTexto, type Meme } from "../src/cortes/memes.ts";
import { entradaDaCena } from "../src/cortes/render.ts";

const meme = (id: string, tipo: Meme["tipo"], duracao = 0): Meme => ({ id, arquivo: `x/${id}.mp4`, tipo, duracao, som: tipo !== "imagem", largura: 0, altura: 0, marca: "", descricao: "d", quando_usar: "q", tom: "t", seguro: true });

describe("memes do banco", () => {
  const banco = [meme("aaaa1111", "video", 3.2), meme("bbbb2222", "imagem"), meme("cccc3333", "video", 20)];
  it("só id que existe, no máximo 2, 12 s longe e fora do que já está na tela", () => {
    const r = travasMidias([
      { de: "1:45", id: "nao-existe" },
      { de: "1:45", id: "aaaa1111" },
      { de: "1:50", id: "bbbb2222" },
      { de: "2:00", id: "bbbb2222" },
      { de: "2:20", id: "cccc3333" },
    ], { desl: 0, dentro, memes: banco, ocupado: [{ de: 139, ate: 141 }] });
    expect(r.map((x) => [x.meme.id, x.de, x.ate])).toEqual([["aaaa1111", 105, 108.2], ["bbbb2222", 120, 122.2]]);
  });
  it("vídeo longo fica no máximo 6 s; imagem 2,2 s", () => {
    expect(tempoDoMeme(banco[2])).toBe(6);
    expect(tempoDoMeme(banco[1])).toBe(2.2);
  });
  it("não sai da pasta de memes", () => {
    expect(caminhoDoMeme("meme:../sharingan.json")).toBeNull();
    expect(caminhoDoMeme("som:x.wav")).toBeNull();
  });
  it("imagem repete, GIF em loop, vídeo a partir do ponto", () => {
    expect(entradaDaCena("a/b.PNG", 0, 2)).toEqual(["-loop", "1", "-t", "2.00", "-i", "a/b.PNG"]);
    expect(entradaDaCena("a/b.gif", 0, 2)).toEqual(["-ignore_loop", "0", "-t", "2.00", "-i", "a/b.gif"]);
    expect(entradaDaCena("a/b.mp4", 1, 3)).toEqual(["-ss", "1.00", "-t", "3.00", "-i", "a/b.mp4"]);
  });
  it("meme 'caber' entra inteiro e centrado na faixa do jogo", () => {
    const f = filtroCenas([{ ini: 1, fim: 3, arquivo: "proj:broll/x.png", desde: 0, onde: "jogo", encaixe: "caber" }], 1, 1080, 1920, "v", () => true, "p", { y: 768, h: 1152 });
    expect(f.filtro).toContain("force_original_aspect_ratio=decrease");
    expect(f.filtro).toContain("overlay=(main_w-overlay_w)/2:768+(1152-overlay_h)/2");
    expect(f.entradas[0].slice(0, 2)).toEqual(["-loop", "1"]);
  });
  it("o catálogo vira uma linha por meme para o agente", () => {
    expect(memesEmTexto([banco[0]])).toBe("- aaaa1111 | video 3.2s com som | d | usar quando: q");
  });
});
