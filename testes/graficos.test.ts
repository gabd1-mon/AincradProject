import { describe, expect, it } from "vitest";
import { problemasDoLayout } from "../graficos/layout/conferir.ts";
import { LAYOUTS, layoutMateria, linhasDoNome, trechosDoDestaque, type ModeloGrafico } from "../graficos/layout/pecas.ts";
import { encaixar, medir, quebrar } from "../graficos/layout/texto.ts";
import { carregarModo } from "../src/modos.ts";

/** Dados que têm que caber sem aviso nenhum (casos normais e casos pesados que ainda são razoáveis). */
const CABEM: [ModeloGrafico, Record<string, unknown>][] = [
  ["maquina_de_escrever", { texto: "Sabe o que me incomoda?" }],
  ["trofeus", { titulo: "Tríplice coroa nacional", itens: ["Supercopa", "Copa do Rei", "LaLiga"] }],
  ["trofeus", { itens: ["Champions"] }],
  ["foto", { legenda: "17 anos" }],
  ["foto", {}],
  ["recorte", { titulo: "O moleque de 17 anos", texto: "que decidiu uma final contra o Real Madrid" }],
  ["recorte", { titulo: "Loiro platinado", lado: "esquerda", proporcao: 0.9 }],
  ["palavra_impacto", { palavra: "Herói", cor: "vermelho", apoio: "11 dias depois" }],
  ["palavra_impacto", { palavra: "Financeiramente" }],
  ["mapa", { lugar: "Mataró", lat: 41.54, lon: 2.44, pais: "ESP", legenda: "Onde tudo começou" }],
  ["maquina_de_escrever", { texto: "2.908 dias sem derrota" }],
  ["maquina_de_escrever", { texto: "O Japão montou o programa de desenvolvimento de talentos mais implacável e meticuloso do mundo inteiro" }],
  ["maquina_de_escrever", { texto: "É" }],
  ["numero_grande", { numero: "7" }],
  ["numero_grande", { numero: "2.908", legenda: "dias sem derrota" }],
  ["numero_grande", { numero: "1.000.000", legenda: "de euros por semana no novo contrato do atacante norueguês", cor: "amarelo" }],
  ["nome_gigante", { nome: "Haaland" }],
  ["nome_gigante", { nome: "Erling Haaland" }],
  ["nome_gigante", { nome: "Kylian Mbappé" }],
  ["nome_gigante", { nome: "Vinícius Júnior" }],
  ["quadro_vermelho", {}],
  ["quadro_vermelho", { legenda: "Japão 2 x 1 Espanha, Copa do Mundo de 2022, fase de grupos" }],
  ["print_materia", { titulo: "Japão vence a Espanha e se classifica em primeiro", destaque: "vence a Espanha" }],
  ["print_materia", { veiculo: "Jornal esportivo", titulo: "Com plano de 50 anos, federação japonesa quer ganhar a Copa do Mundo até 2050 e já colhe os primeiros resultados com jogadores na Europa", destaque: "ganhar a Copa do Mundo" }],
  ["placar", { time_a: "Japão", gols_a: 2, time_b: "Espanha", gols_b: 1, competicao: "Copa do Mundo 2022" }],
  ["placar", { time_a: "Borussia Mönchengladbach", gols_a: 10, time_b: "Wolverhampton Wanderers", gols_b: 0, competicao: "Amistoso de pré-temporada" }],
  ["placar", { time_a: "Brasil", gols_a: 1, time_b: "Noruega", gols_b: 2 }],
  ["ranking", { titulo: "Artilheiros", itens: [{ nome: "Haaland", valor: 7 }, { nome: "Mbappé", valor: 7 }, { nome: "Messi", valor: 8 }] }],
  ["ranking", {
    titulo: "Mais gols nos 7 primeiros jogos da temporada",
    destaque: "Barcelona",
    itens: [
      { nome: "Barcelona", valor: 33 }, { nome: "Bayern de Munique", valor: 31 }, { nome: "Borussia Dortmund", valor: 30 }, { nome: "Paris Saint-Germain", valor: 28 },
      { nome: "Eintracht Frankfurt", valor: 27 }, { nome: "Manchester City", valor: 27 }, { nome: "Inter de Milão", valor: 26 }, { nome: "Schalke 04", valor: 26 },
    ],
  }],
];

/** Dados que NÃO cabem: tem que sair aviso (nunca falhar calado). */
const NAO_CABEM: [ModeloGrafico, Record<string, unknown>][] = [
  ["maquina_de_escrever", { texto: Array.from({ length: 60 }, () => "palavra").join(" ") }],
  ["print_materia", { titulo: Array.from({ length: 80 }, () => "manchete").join(" ") }],
  ["ranking", { titulo: "Doze", itens: Array.from({ length: 12 }, (_, i) => ({ nome: `Time ${i}`, valor: 12 - i })) }],
  ["nome_gigante", { nome: "Pelé Edson Arantes do Nascimento Rei do Futebol Brasileiro" }],
  ["print_materia", { titulo: "Japão vence", destaque: "Alemanha" }],
];

describe("layout das peças: nada fora da zona segura, nada encostado, nada pequeno demais", () => {
  it.each(CABEM.map(([m, d]) => [m, JSON.stringify(d).slice(0, 60), d] as const))("%s %s", (modelo, _nome, dados) => {
    const l = LAYOUTS[modelo](dados);
    expect(l.avisos).toEqual([]);
    expect(problemasDoLayout(l)).toEqual([]);
  });

  it.each(NAO_CABEM.map(([m, d]) => [m, d] as const))("%s grande demais avisa", (modelo, dados) => {
    expect(LAYOUTS[modelo](dados).avisos.length).toBeGreaterThan(0);
  });

  it("todo modelo de gráfico do modo fut tem layout", () => {
    for (const m of carregarModo("fut").graficos.modelos) expect(Object.keys(LAYOUTS)).toContain(m);
  });
});

describe("medida de texto", () => {
  it("largura cresce com o tamanho e com o texto, e conta o espaçamento", () => {
    expect(medir("AB", "Anton", 100)).toBeCloseTo(medir("A", "Anton", 100) + medir("B", "Anton", 100));
    expect(medir("A", "Anton", 200)).toBeCloseTo(2 * medir("A", "Anton", 100));
    expect(medir("AB", "Anton", 100, 0.1)).toBeCloseTo(medir("AB", "Anton", 100) + 20);
  });
  it("letra com acento tem largura de verdade (não cai no padrão)", () => {
    expect(medir("Ã", "BarlowBold", 100)).toBeCloseTo(medir("A", "BarlowBold", 100));
  });
  it("quebra por palavra e encaixe diminui até caber", () => {
    expect(quebrar("um dois três", "BarlowBold", 100, medir("um dois", "BarlowBold", 100))).toEqual(["um dois", "três"]);
    const e = encaixar({ texto: "UMA FRASE DE TESTE BEM COMPRIDA", fonte: "Anton", max: 300, min: 40, larguraMax: 800, linhasMax: 1, entrelinha: 1 });
    expect(e.coube).toBe(true);
    expect(e.largura).toBeLessThanOrEqual(800);
    expect(e.tamanho).toBeLessThan(300);
  });
});

describe("detalhes das peças", () => {
  it("nome gigante: primeiro nome em cima, o resto embaixo", () => {
    expect(linhasDoNome("Kylian Mbappé Lottin")).toEqual(["KYLIAN", "MBAPPÉ LOTTIN"]);
    expect(linhasDoNome("Haaland")).toEqual(["HAALAND"]);
  });
  it("marca-texto acha o trecho mesmo quando ele quebra de linha", () => {
    const l = layoutMateria({ titulo: "Com plano de 50 anos, federação japonesa quer ganhar a Copa do Mundo até 2050", destaque: "ganhar a Copa do Mundo" });
    const t = l.caixas.find((c) => c.id === "titulo")!.texto!;
    const trechos = trechosDoDestaque(t.linhas, "ganhar a Copa do Mundo", t.fonte, t.tamanho);
    expect(trechos.length).toBeGreaterThan(0);
    const total = trechos.reduce((s, x) => s + x.w, 0);
    expect(total).toBeGreaterThan(medir("ganharaCopadoMundo", t.fonte, t.tamanho) * 0.9);
  });
});

describe("contador do número grande", async () => {
  const { contar } = await import("../graficos/comum.tsx");
  it("nota com decimal fica com o decimal (6,1 não vira 61); milhar continua milhar", () => {
    expect(contar("6.1", 1)).toBe("6.1");
    expect(contar("8,6", 1)).toBe("8,6");
    expect(contar("8,6", 0.5)).toBe("4,3");
    expect(contar("2.908", 1)).toBe("2.908");
    expect(contar("1 de 3", 0.3)).toBe("1 de 3");
  });
});

describe("mapa", async () => {
  const { compactar } = await import("../scripts/preparar-mapa.ts");
  it("compacta o GeoJSON do Natural Earth: nome em português, sigla e anéis de [lon, lat] com 3 casas", () => {
    const geo = {
      features: [
        { properties: { NAME: "Spain", NAME_PT: "Espanha", ADM0_A3: "ESP" }, geometry: { type: "MultiPolygon", coordinates: [[[[2.123456, 41.987654], [3, 42], [2, 41], [2.123456, 41.987654]]], [[[1, 39], [2, 39], [1.5, 40], [1, 39]]]] } },
        { properties: { NAME: "Portugal", ADM0_A3: "PRT" }, geometry: { type: "Polygon", coordinates: [[[-9, 38], [-8, 38], [-8.5, 39], [-9, 38]]] } },
      ],
    };
    const p = compactar(geo);
    expect(p[0]).toMatchObject({ nome: "Espanha", sigla: "ESP" });
    expect(p[0].aneis).toHaveLength(2);
    expect(p[0].aneis[0][0]).toEqual([2.123, 41.988]);
    expect(p[1].nome).toBe("Portugal");
  });
});
