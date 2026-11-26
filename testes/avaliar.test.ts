import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { avaliar, type Evidencias } from "../src/avaliar/avaliar.ts";
import { adicionarAoPerfil, lerHistorico, registrarNoHistorico, semOVideo } from "../src/avaliar/canal.ts";
import type { Catalogo } from "../src/catalogo/catalogar.ts";
import type { Palavra } from "../src/fala/transcrever.ts";
import type { Estilo } from "../src/medir/esquema.ts";
import { carregarModo } from "../src/modos.ts";
import { montarPerfil } from "../src/perfil.ts";
import type { Plano } from "../src/plano/esquema.ts";

const fut = carregarModo("fut");

function estilo(mudar: (e: Estilo) => void = () => {}, sha = "a".repeat(64)): Estilo {
  const e: Estilo = {
    versao: 1, ferramenta: "sharingan-medir", medido_em: "2026-10-18", arquivo: { nome: "v.mp4", bytes: 1, sha256: sha },
    ficha: { duracao_s: 30, largura: 1920, altura: 1080, fps: 30, fps_variavel: false, codec_video: "h264", tem_audio: true, codec_audio: "aac" },
    ritmo: {
      fps_analise: 30, cortes: 15, cortes_por_min: 30, plano_medio_s: 2, plano_mediana_s: 1.8, plano_p10_s: 0.8, plano_p90_s: 3,
      faixas: { ate_1s: 0.2, de_1_a_2s: 0.4, de_2_a_4s: 0.3, de_4_a_8s: 0.1, acima_8s: 0 },
      mudancas: 5, mudancas_por_min: 10, trocas_por_min: 40, maior_trecho_sem_troca_s: 3, tempos_cortes_s: [], tempos_mudancas_s: [],
    },
    imagem: {
      amostras: 60, amostras_por_s: 2,
      bordas: { cheio: 0.9, pilar: 0, tarja: 0, janela: 0, borda_parcial: 0, flutuante: 0, fundo_escuro: 0.1, preto: 0 },
      com_borda_preta: 0, trechos_com_borda: [], vinheta_razao: 0.6, saturacao_media: 0.4, brilho_medio: 90, paleta: [], matizes: [], vermelho: 0.08,
    },
    audio: { lufs_integrado: -14, pico_real_dbtp: -1.5, lra: 5 },
    limites: [],
  };
  mudar(e);
  return e;
}

const pal = (palavra: string, inicio: number, fim: number): Palavra => ({ palavra, inicio, fim, confianca: 1 });
const palavras = [pal("Haaland", 0.1, 0.8), pal("marca", 1.0, 1.5), pal("gol", 1.6, 2.0), pal("contra", 10.2, 10.8), pal("o", 10.9, 11), pal("Brasil", 11.1, 11.8)];

const catalogo: Catalogo = {
  versao: 1, pasta: ".",
  clipes: [
    { arquivo: "haaland.mp4", bytes: 1, duracao_s: 60, largura: 1920, altura: 1080, em_pe: false, tem_audio: true, folha: "", descricao: "Haaland", etiquetas: ["haaland", "gol"], planos: [] },
    { arquivo: "brasil.mp4", bytes: 1, duracao_s: 60, largura: 1920, altura: 1080, em_pe: false, tem_audio: true, folha: "", descricao: "Brasil", etiquetas: ["brasil", "torcida"], planos: [] },
  ],
};

/** Plano de 30 s que cumpre as metas do modo: cenas de 5 s, 2 gráficos, 4 transições, 5 efeitos. */
function plano(mudar: (p: Plano) => void = () => {}): Plano {
  const clipe = (clipe: string, inicio_s: number) => ({ tipo: "clipe" as const, clipe, inicio_s });
  const p: Plano = {
    versao: 1, modo: "fut", narracao: { arquivo: "n.wav", duracao_s: 30 }, notas: [],
    cenas: [
      { id: "C01", de_s: 0, ate_s: 5, fala: "Haaland marca gol", visual: clipe("haaland.mp4", 0), transicao: "flash", sons: ["whoosh"], motivo: "" },
      { id: "C02", de_s: 5, ate_s: 10, fala: "contra o Brasil", visual: clipe("brasil.mp4", 0), transicao: "zoom", sons: ["whoosh"], motivo: "" },
      { id: "C03", de_s: 10, ate_s: 15, fala: "", visual: { tipo: "grafico", modelo: "placar", dados: {} }, transicao: "flash", sons: ["impacto"], motivo: "" },
      { id: "C04", de_s: 15, ate_s: 20, fala: "gol", visual: clipe("haaland.mp4", 10), transicao: "corte", sons: [], motivo: "" },
      { id: "C05", de_s: 20, ate_s: 25, fala: "", visual: { tipo: "grafico", modelo: "numero_grande", dados: {} }, transicao: "zoom", sons: ["impacto"], motivo: "" },
      { id: "C06", de_s: 25, ate_s: 30, fala: "Brasil", visual: clipe("brasil.mp4", 10), transicao: "corte", sons: ["grave"], motivo: "" },
    ],
  };
  mudar(p);
  return p;
}

function evidencias(mudar: (ev: Evidencias) => void = () => {}): Evidencias {
  const ev: Evidencias = {
    plano: plano(), palavras, palavrasOriginais: palavras.length, catalogo, estilo: estilo(),
    segmentos: [{ rostos_conferidos: 10, rostos_ok: 10, bordas_criadas: 0, ampliacao_max: 1.2 }],
    silenciosNarracao: [], perfis: [montarPerfil("ref", [estilo()])],
  };
  mudar(ev);
  return ev;
}

const nota = (ev: Evidencias, chave: string) => avaliar(ev, fut).partes.find((p) => p.chave === chave)!.nota;

describe("portão técnico", () => {
  it("vídeo certo passa; sem vídeo, volume fora, pico alto, borda ou formato errado reprovam", () => {
    expect(avaliar(evidencias(), fut).portao.passou).toBe(true);
    const casos: [string, (ev: Evidencias) => void, RegExp][] = [
      ["sem vídeo", (ev) => (ev.estilo = null), /não há vídeo/],
      ["volume", (ev) => (ev.estilo = estilo((e) => (e.audio!.lufs_integrado = -20))), /volume/],
      ["pico", (ev) => (ev.estilo = estilo((e) => (e.audio!.pico_real_dbtp = 0))), /pico/],
      ["borda", (ev) => (ev.estilo = estilo((e) => (e.imagem.com_borda_preta = 0.2))), /borda preta/],
      ["formato", (ev) => (ev.estilo = estilo((e) => (e.ficha.largura = 1280))), /formato/],
      ["duração", (ev) => (ev.estilo = estilo((e) => (e.ficha.duracao_s = 25))), /duração/],
    ];
    for (const [, mudar, erro] of casos) {
      const a = avaliar(evidencias(mudar), fut);
      expect(a.portao.passou).toBe(false);
      expect(a.portao.falhas.join()).toMatch(erro);
    }
  });

  it("borda de meio segundo (peça escura) só avisa; borda longa reprova", () => {
    const piscada = avaliar(evidencias((ev) => (ev.estilo = estilo((e) => { e.imagem.com_borda_preta = 0.001; e.imagem.trechos_com_borda = [{ de_s: 723, ate_s: 723.5, tipo: "borda_parcial" }]; }))), fut);
    expect(piscada.portao.passou).toBe(true);
    expect(piscada.partes.find((p) => p.chave === "tecnica")!.achados.join()).toMatch(/por instantes/);
    const longa = avaliar(evidencias((ev) => (ev.estilo = estilo((e) => { e.imagem.com_borda_preta = 0.004; e.imagem.trechos_com_borda = [{ de_s: 10, ate_s: 13, tipo: "pilar" }]; }))), fut);
    expect(longa.portao.passou).toBe(false);
  });
});

describe("notas por parte", () => {
  it("vídeo igual ao perfil tira 10 em ritmo e visual; diferente, tira menos", () => {
    expect(nota(evidencias(), "ritmo")).toBe(10);
    expect(nota(evidencias(), "visual")).toBe(10);
    expect(nota(evidencias((ev) => (ev.estilo = estilo((e) => { e.ritmo.plano_mediana_s = 6; e.ritmo.cortes_por_min = 8; e.ritmo.trocas_por_min = 10; }))), "ritmo")).toBeLessThan(5);
  });

  it("narração: troca no meio de palavra, silêncio e palavra perdida baixam a nota", () => {
    expect(nota(evidencias(), "narracao")).toBe(10);
    // troca em 1,2 s, no meio de "marca" (1,0 a 1,5 s)
    expect(nota(evidencias((ev) => (ev.plano = plano((p) => { p.cenas[0].ate_s = 1.2; p.cenas[1].de_s = 1.2; }))), "narracao")).toBe(8);
    expect(nota(evidencias((ev) => (ev.silenciosNarracao = [0.4, 0.8])), "narracao")).toBe(8);
    expect(nota(evidencias((ev) => (ev.palavrasOriginais = 20)), "narracao")).toBe(7);
  });

  it("imagem × fala: imagem certa > imagem trocada; falta de material e repetição pesam", () => {
    const certa = nota(evidencias(), "coerencia");
    const trocada = nota(evidencias((ev) => (ev.plano = plano((p) => {
      p.cenas[0].visual = { tipo: "clipe", clipe: "brasil.mp4", inicio_s: 30 };
      p.cenas[1].visual = { tipo: "clipe", clipe: "haaland.mp4", inicio_s: 30 };
    }))), "coerencia");
    expect(certa).toBe(10);
    expect(trocada).toBeLessThan(certa);
    expect(nota(evidencias((ev) => (ev.plano = plano((p) => (p.cenas[0].motivo = "FALTA imagem do Haaland")))), "coerencia")).toBe(8.5);
    expect(nota(evidencias((ev) => (ev.plano = plano((p) => (p.cenas[1].visual = { tipo: "clipe", clipe: "haaland.mp4", inicio_s: 2 })))), "coerencia")).toBeLessThan(10);
  });

  it("enquadramento: rosto fora do centro, borda criada e ampliação demais baixam a nota", () => {
    expect(nota(evidencias(), "enquadramento")).toBe(10);
    expect(nota(evidencias((ev) => (ev.segmentos = [{ rostos_conferidos: 10, rostos_ok: 5, bordas_criadas: 0, ampliacao_max: 1 }])), "enquadramento")).toBe(5);
    expect(nota(evidencias((ev) => (ev.segmentos = [{ rostos_conferidos: 10, rostos_ok: 10, bordas_criadas: 2, ampliacao_max: 4 }])), "enquadramento")).toBe(6);
  });

  it("dinâmica: edição sem gráfico, sem transição e sem efeito tira nota baixa", () => {
    expect(nota(evidencias(), "dinamica")).toBe(10);
    const parada = nota(evidencias((ev) => (ev.plano = plano((p) => {
      p.cenas = p.cenas.filter((c) => c.visual.tipo === "clipe").map((c) => ({ ...c, transicao: "corte" as const, sons: [] }));
    }))), "dinamica");
    expect(parada).toBeLessThan(2);
  });

  it("a nota geral é a média com peso e cai quando uma parte cai", () => {
    const boa = avaliar(evidencias(), fut).nota_geral;
    const pior = avaliar(evidencias((ev) => (ev.segmentos = [{ rostos_conferidos: 10, rostos_ok: 2, bordas_criadas: 0, ampliacao_max: 1 }])), fut).nota_geral;
    expect(boa).toBe(10);
    expect(pior).toBeLessThan(boa);
  });
});

describe("perfil do canal e histórico", () => {
  it("adiciona vídeo, troca o mesmo vídeo e tira um vídeo da conta (deixa-um-fora)", () => {
    let p = adicionarAoPerfil(null, "canal-teste", "v1", estilo((e) => (e.ritmo.plano_mediana_s = 2), "1".repeat(64)));
    p = adicionarAoPerfil(p, "canal-teste", "v2", estilo((e) => (e.ritmo.plano_mediana_s = 4), "2".repeat(64)));
    expect(p.videos.length).toBe(2);
    expect(p.metricas["ritmo.plano_mediana_s"].mediana).toBe(3);
    p = adicionarAoPerfil(p, "canal-teste", "v2 de novo", estilo((e) => (e.ritmo.plano_mediana_s = 6), "2".repeat(64)));
    expect(p.videos.length).toBe(2);
    expect(p.metricas["ritmo.plano_mediana_s"].max).toBe(6);
    const sem = semOVideo(p, "2".repeat(64))!;
    expect(sem.videos.map((v) => v.nome)).toEqual(["v1"]);
    expect(sem.metricas["ritmo.plano_mediana_s"].mediana).toBe(2);
    expect(semOVideo(sem, "1".repeat(64))).toBeNull();
  });

  it("histórico guarda uma linha por avaliação", () => {
    const arq = join(mkdtempSync(join(tmpdir(), "hist-")), "h.jsonl");
    registrarNoHistorico("p1", avaliar(evidencias(), fut), "x", arq);
    registrarNoHistorico("p2", avaliar(evidencias((ev) => (ev.estilo = null)), fut), null, arq);
    const h = lerHistorico(arq);
    expect(h.map((x) => [x.projeto, x.passou])).toEqual([["p1", true], ["p2", false]]);
  });
});
