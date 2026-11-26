import { describe, expect, it } from "vitest";
import { agrupar, assDosTextos, atempo, cenasNoVideo, cobrir, filtroCenas, filtroClipes, filtroPecas, geometria, gerarAss, layoutPossivel, mixarAudios, montagem, palavrasDaEdicao, palavrasDasPecas } from "../src/cortes/render.ts";
import { edicaoInicial } from "../src/cortes/edicao.ts";
import { EsquemaEdicao } from "../src/cortes/projeto.ts";
import { encaixar, montarMomentos } from "../src/cortes/escolher.ts";
import { caixaPeloRosto, rostoFixo } from "../src/cortes/camera.ts";
import { MOLDES_PRONTOS, acharMoldeCorte } from "../src/cortes/moldes.ts";
import { EsquemaPedido, segundos } from "../src/cortes/projeto.ts";
import { falaDoRoteiro, textoDaPagina } from "../src/roteiro/roteiro.ts";

const frases = [
  { id: 1, de_s: 10, ate_s: 14, texto: "olha isso aqui" },
  { id: 2, de_s: 15, ate_s: 22, texto: "caramba ele explodiu tudo" },
  { id: 3, de_s: 23, ate_s: 40, texto: "não acredito mano" },
  { id: 4, de_s: 41, ate_s: 60, texto: "bora pra próxima" },
] as any;

describe("cortes de live: tempos", () => {
  it("lê m:ss, h:mm:ss e segundos", () => {
    expect(segundos("1:05")).toBe(65);
    expect(segundos("1:00:02")).toBe(3602);
    expect(segundos(12)).toBe(12);
    expect(Number.isNaN(segundos("abc"))).toBe(true);
  });
  it("encaixa o corte no começo e no fim das frases", () => {
    const t = encaixar(16, 35, frases, 5, 60, 100)!;
    expect(t.de).toBeCloseTo(14.85);
    expect(t.ate).toBeCloseTo(40.35);
  });
  it("frase que ainda vai longe: termina no fim da frase anterior", () => {
    const t = encaixar(16, 30, frases, 5, 60, 100)!;
    expect(t.ate).toBeCloseTo(22.35);
  });
  it("respeita o máximo de duração cortando no fim de uma frase", () => {
    const t = encaixar(10, 60, frases, 5, 20, 100)!;
    expect(t.ate - t.de).toBeLessThanOrEqual(20.5);
  });
});

describe("cortes de live: a IA não força momento", () => {
  const pd = EsquemaPedido.parse({ verticais: 3, longos: 0, moldes_verticais: ["streamer-em-cima", "satisfatorio"] });
  it("devolve menos cortes e avisa quando a live não tem", () => {
    const m = montarMomentos({ verticais: [{ de: "0:15", ate: "0:30", tipo: "euforia", headline: "ELE EXPLODIU TUDO", forca: 8 }], sem_momentos: [{ tipo: "tristeza", motivo: "ninguém ficou triste" }] }, pd, frases, 100);
    expect(m.cortes).toHaveLength(1);
    expect(m.avisos.join(" ")).toMatch(/achei 1/);
    expect(m.avisos.join(" ")).toMatch(/Tristeza/);
  });
  it("tira cortes repetidos e reveza os moldes", () => {
    const m = montarMomentos({ verticais: [
      { de: "0:15", ate: "0:30", tipo: "euforia", headline: "A", forca: 9 },
      { de: "0:16", ate: "0:31", tipo: "euforia", headline: "B", forca: 5 },
      { de: "0:41", ate: "0:59", tipo: "engracado", headline: "C", forca: 7 },
    ] }, pd, frases, 100);
    expect(m.cortes.map((c) => c.headline)).toEqual(["A", "C"]);
    expect(m.cortes.map((c) => c.molde)).toEqual(["streamer-em-cima", "satisfatorio"]);
  });
  it("cada corte em todos os moldes quando pedido", () => {
    const m = montarMomentos({ verticais: [{ de: "0:15", ate: "0:30", tipo: "euforia", headline: "A", forca: 9 }] }, { ...pd, todos_moldes: true }, frases, 100);
    expect(m.cortes.map((c) => c.id)).toEqual(["v01-streamer-em-cima", "v01-satisfatorio"]);
  });
});

describe("cortes de live: câmera e enquadramento", () => {
  it("acha o rosto que fica parado no mesmo lugar", () => {
    const r = (x: number) => ({ classe: "rosto" as const, x, y: 800, w: 60, h: 80, nota: 0.9 });
    const porQuadro = [[r(100)], [r(102), r(900)], [r(101)], [], [r(99)], [r(1500)]];
    expect(rostoFixo(porQuadro, 1920)?.quadros.length).toBe(4);
  });
  it("caixa pelo rosto não sai da tela", () => {
    const c = caixaPeloRosto({ x: 10, y: 1000, w: 80, h: 90 }, 1920, 1080);
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.y + c.h).toBeLessThanOrEqual(1080);
  });
  it("recorte com a proporção certa e dentro da área", () => {
    const r = cobrir({ x: 40, y: 770, w: 480, h: 270 }, 1080, 768);
    expect(Math.abs(r.w / r.h - 1080 / 768)).toBeLessThan(0.02);
    expect(r.x).toBeGreaterThanOrEqual(40);
    expect(r.x + r.w).toBeLessThanOrEqual(520);
  });
  it("sem câmera, molde de câmera vira tela inteira", () => {
    expect(layoutPossivel("cam-cima-jogo-baixo", null)).toBe("tela-inteira-fundo-borrado");
    expect(layoutPossivel("horizontal-cam-destaque", null)).toBe("horizontal-tela-inteira");
  });
  it("todo molde pronto gera um filtro que termina em [v]", () => {
    const cam = { caixa: { x: 40, y: 770, w: 480, h: 270 }, largura: 1920, altura: 1080, tipo: "canto" as const, confianca: 1, manual: false, quadro_s: 1 };
    for (const mo of MOLDES_PRONTOS) expect(montagem(mo, cam, 1920, 1080, 20).filtro).toMatch(/\[v\]$/);
  });
});

describe("cortes de live: legenda", () => {
  const ps = [{ t: "ele", de: 0, ate: 0.3 }, { t: "explodiu", de: 0.3, ate: 0.8 }, { t: "tudo.", de: 0.8, ate: 1.2 }, { t: "caramba", de: 3, ate: 3.5 }];
  it("agrupa em até N palavras e quebra no ponto e na pausa", () => {
    expect(agrupar(ps, 2).map((g) => g.map((p) => p.t).join(" "))).toEqual(["ele explodiu", "tudo.", "caramba"]);
  });
  it("gera .ass com headline e legenda, sem chaves soltas", () => {
    const mo = acharMoldeCorte("streamer-em-cima");
    const ass = gerarAss(mo, montagem(mo, null, 1920, 1080, 10), [{ t: "{oi}", de: 0, ate: 1 }], [{ texto: "TÍTULO", de: 0, ate: 3 }]);
    expect(ass).toContain("Style: Headline");
    expect(ass).toContain("TÍTULO");
    expect(ass).not.toContain("{oi}");
  });
});

describe("cortes de live: edição à mão e minutagem", () => {
  it("cola os pedaços na ordem, com ritmo", () => {
    const f = filtroPecas([{ de: 10, ate: 14 }, { de: 18, ate: 20 }], 9.5, 1.25);
    expect(f).toContain("concat=n=2:v=1:a=1");
    expect(f).toContain("trim=start=0.500:end=4.500");
    expect(f).toContain("setpts=PTS/1.25");
    expect(f).toContain("atempo=1.25");
  });
  it("legenda segue os pedaços colados e o ritmo", () => {
    const ps = palavrasDasPecas([{ palavra: "a", inicio: 11, fim: 11.5, confianca: 1 }, { palavra: "b", inicio: 15, fim: 15.5, confianca: 1 }, { palavra: "c", inicio: 18.5, fim: 19, confianca: 1 }] as any, [{ de: 10, ate: 14 }, { de: 18, ate: 20 }], 2);
    expect(ps.map((p) => p.t)).toEqual(["a", "c"]);
    expect(ps[1].de).toBeCloseTo((4 + 0.5) / 2);
  });
  it("só escolhe momentos dentro da parte pedida, no relógio da live", () => {
    const pd = EsquemaPedido.parse({ verticais: 3, longos: 0 });
    // o vídeo no PC começa no minuto 10 da live (desl 600) e a pessoa pediu só até o fim do vídeo
    const m = montarMomentos({ verticais: [
      { de: "10:15", ate: "10:30", tipo: "euforia", headline: "DENTRO", forca: 9 },
      { de: "11:41", ate: "11:59", tipo: "euforia", headline: "FORA", forca: 9 },
    ] }, pd, frases, 100, 600, [0, 45]);
    expect(m.cortes.map((c) => c.headline)).toEqual(["DENTRO"]);
    expect(m.cortes[0].trechos[0].de).toBeCloseTo(14.85);
  });
  it("zoom no jogo recorta a tela antes do layout", () => {
    const mo = acharMoldeCorte("noticia");
    expect(montagem(mo, null, 1920, 1080, 10, 0, { zoom: 2, centro_x: 0, centro_y: 0.5 }).filtro).toContain("crop=960:540:0:270");
  });
});

describe("editor estilo Premiere", () => {
  const clipes = [{ id: "a", de: 10, ate: 14, velocidade: 1, volume: 1 }, { id: "b", de: 30, ate: 36, velocidade: 3, volume: 0 }];
  it("cada clipe com a velocidade e o volume dele; atempo fora de 0,5–2 vira dois", () => {
    const f = filtroClipes(clipes, 9.5);
    expect(f).toContain("concat=n=2:v=1:a=1[cv][ca]");
    expect(f).toContain("setpts=PTS/3");
    expect(f).toContain("atempo=2,atempo=1.5000");
    expect(f).toContain("volume=0.00");
    expect(atempo(0.25)).toBe(",atempo=0.5,atempo=0.5000");
  });
  it("legenda segue a ordem dos clipes, a velocidade e as trocas", () => {
    const todas = [{ palavra: "oi", inicio: 11, fim: 11.4, confianca: 1 }, { palavra: "tchau", inicio: 33, fim: 33.6, confianca: 1 }, { palavra: "some", inicio: 12, fim: 12.3, confianca: 1 }] as any;
    const e = EsquemaEdicao.parse({ clipes, legenda: { trocas: { "12.00": "", "33.00": "ADEUS" } } });
    const ps = palavrasDaEdicao(todas, e);
    expect(ps.map((p) => p.t)).toEqual(["oi", "ADEUS"]);
    expect(ps[1].de).toBeCloseTo(4 + 3 / 3);
  });
  it("textos viram estilos e falas do .ass no lugar arrastado", () => {
    const { estilos, eventos } = assDosTextos([{ id: "t", texto: "olá", ini: 0, fim: 2, x: 0.25, y: 0.5, tam: 80, cor: "#FFFFFF", fundo: "", fonte: "Anton", caixa_alta: true, papel: "texto" }], 1080, 1920);
    expect(estilos[0]).toMatch(/^Style: T0,Anton,80/);
    expect(eventos[0]).toContain("\\pos(270,960)");
    expect(eventos[0]).toContain("OLÁ");
  });
  it("a geometria da prévia bate com os recortes da montagem em todo molde", () => {
    const cam = { caixa: { x: 40, y: 770, w: 480, h: 270 }, largura: 1920, altura: 1080, tipo: "canto" as const, confianca: 1, manual: false, quadro_s: 1 };
    for (const mo of MOLDES_PRONTOS) {
      const g = geometria(mo, cam, 1920, 1080, { zoom: 1.5 });
      const filtro = montagem(mo, cam, 1920, 1080, 10, 0, { zoom: 1.5 }).filtro;
      for (const r of g.regioes.filter((x) => x.fonte === "live" && x.modo === "cobrir" && !x.borda)) expect(filtro, mo.id).toContain(`crop=${r.src!.w}:${r.src!.h}:${r.src!.x}:${r.src!.y}`);
    }
  });
  it("a edição inicial repete o corte automático (clipes, headline e títulos)", () => {
    const mo = acharMoldeCorte("longo-legendado");
    const c = { id: "l01", tipo: "longo", titulo: "x", headline: "O DIA", categoria: "", por_que: "", forca: 5, trechos: [{ de: 0, ate: 10, rotulo: "A" }, { de: 20, ate: 30, rotulo: "B" }], molde: "longo-legendado", pedidos: [], ajustes: { velocidade: 1, volume: 1, zoom: 1, centro_x: 0.5, centro_y: 0.5 } } as any;
    const e = edicaoInicial(c, { an: 8, x: 960, y: 46, largura: 1920, altura: 1080 }, mo);
    expect(e.clipes.map((k) => [k.de, k.ate])).toEqual([[0, 10], [20, 30]]);
    expect(e.textos.map((t) => [t.texto, t.ini, t.papel])).toEqual([["O DIA", 0, "headline"], ["B", 10, "titulo"]]);
  });
});

describe("cenas do banco, música e molde automático", () => {
  it("cena entra no tempo da fala, seguindo os pedaços e a velocidade", () => {
    const ins = cenasNoVideo([{ de: 32, ate: 35, arquivo: "carro.mp4", desde: 0 }], [{ de: 10, ate: 14 }, { de: 30, ate: 36, velocidade: 2 }]);
    expect(ins).toEqual([{ ini: 4 + 1, fim: 4 + 2.5, arquivo: "carro.mp4", desde: 0, onde: "cheio", encaixe: "cobrir" }]);
  });
  it("filtro da cena põe por cima só no tempo dela", () => {
    const f = filtroCenas([{ ini: 5, fim: 6.5, arquivo: "carro.mp4", desde: 0 }], 3, 1080, 1920, "v", () => true);
    expect(f.filtro).toContain("[3:v]");
    expect(f.filtro).toContain("between(t\\,5.000\\,6.500)");
    expect(f.saida).toBe("vc0");
  });
  it("música de fundo abaixa com a fala; efeitos entram no tempo", () => {
    const mx = mixarAudios("am", [{ arquivo: "trilha:epico.wav", ini: 0, dur: null, volume: 0.3, fundo: true }, { arquivo: "som:whoosh.wav", ini: 4.85, volume: 0.8 }], 2, 20, (id) => `/x/${id}`);
    expect(mx.filtro).toContain("sidechaincompress");
    expect(mx.filtro).toContain("adelay=4850");
    expect(mx.filtro).toContain("amix=inputs=3");
    expect(mx.entradas[0]).toEqual(["-stream_loop", "-1", "-i", "/x/trilha:epico.wav"]);
  });
  it("molde automático usa o que a IA escolheu entre os candidatos, senão o padrão", () => {
    const pd = EsquemaPedido.parse({ verticais: 2, longos: 0 });
    expect(pd.moldes_verticais).toEqual(["auto"]);
    expect(pd.categorias).toEqual([]);
    const m = montarMomentos({ verticais: [
      { de: "0:15", ate: "0:30", tipo: "melhor", headline: "A", forca: 9, molde: "talking-head", cenas: [{ de: "0:16", ate: "0:19", cena: "carro.mp4" }, { de: "0:16", ate: "0:19", cena: "inventada.mp4" }] },
      { de: "0:41", ate: "0:59", tipo: "melhor", headline: "B", forca: 7, molde: "molde-que-nao-existe" },
    ] }, pd, frases, 100, 0, [0, 100], { autoV: ["talking-head", "streamer-em-cima"], padraoV: "streamer-em-cima", cenas: ["carro.mp4"] });
    expect(m.cortes.map((c) => c.molde)).toEqual(["talking-head", "streamer-em-cima"]);
    expect(m.cortes[0].cenas).toEqual([{ de: 16, ate: 19, arquivo: "carro.mp4", desde: 0 }]);
  });
});

describe("moldes de roteiro", () => {
  it("tira só a fala do roteiro do Laestro", () => {
    const r = "🎯 3 OPÇÕES DE GANCHO\n1. X\n\n🎬 ROTEIRO (usando o gancho 1)\n\n[GANCHO — 0-3s]\nO cara fez isso?!\n\n[CTA — 40-45s]\nDigita PH é top.\n\n⏱️ ~120 palavras ≈ 45s\n📰 Fonte: texto";
    expect(falaDoRoteiro(r)).toBe("O cara fez isso?!\nDigita PH é top.");
  });
  it("lê o texto de uma página sem script e menu", () => {
    const t = textoDaPagina("<html><title>Notícia</title><script>var x=1</script><nav>menu menu menu menu menu menu menu menu</nav><p>O jogador fez três gols no clássico deste domingo e virou o assunto da semana.</p></html>");
    expect(t).toContain("O jogador fez três gols");
    expect(t).not.toContain("var x");
  });
});
