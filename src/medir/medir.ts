// Junta todas as medidas de um vídeo em estilo.json, estilo.md e as folhas para conferir.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { quadrosRgb } from "../ferramentas.ts";
import { detectarEventos, diferenca, resumirRitmo } from "./cortes.ts";
import { infoArquivo, lerFicha, medirVolume, sha256 } from "./ficha.ts";
import { folhaDeQuadros, paresDeCorte } from "./folhas.ts";
import { AcumuladorDeCor, classificarBorda, razaoVinheta, saturacaoEBrilho, type TipoQuadro } from "./imagem.ts";
import { EsquemaEstilo, type Estilo } from "./esquema.ts";

// Tamanhos de análise. Pequeno para cortes (rápido, todos os quadros); médio para imagem (2 por segundo).
const CORTE_W = 64, CORTE_H = 36;
const IMG_W = 320, IMG_H = 180;
const AMOSTRAS_POR_S = 2;

export interface OpcoesMedir {
  saida: string;
  /** pula as imagens de conferência (testes) */
  semFolhas?: boolean;
  aviso?: (msg: string) => void;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

export async function medirVideo(video: string, op: OpcoesMedir): Promise<Estilo> {
  const avisar = op.aviso ?? (() => {});
  mkdirSync(op.saida, { recursive: true });
  const ficha = await lerFicha(video);
  const limites: string[] = [
    "Fusão, fade e transição de vários quadros não contam como corte nem como mudança.",
    "Cor medida em vídeo comprimido é aproximada.",
    "Legenda, texto na tela, música e efeitos sonoros ainda não são medidos (próximas etapas).",
  ];
  if (ficha.fps_variavel) limites.push("Taxa de quadros variável: tempos convertidos para uma grade fixa, erro de até 1 quadro.");

  // 1. Cortes e mudanças: todos os quadros, 64x36
  const fps = Math.min(60, Math.round(ficha.fps) || 30);
  avisar(`lendo todos os quadros a ${fps} qps para achar cortes`);
  const g: number[] = [0], f: number[] = [0];
  let anterior: Uint8Array | null = null;
  for await (const q of quadrosRgb(video, { largura: CORTE_W, altura: CORTE_H, fps })) {
    if (anterior) {
      const d = diferenca(anterior, q, CORTE_W, CORTE_H);
      g.push(d.g);
      f.push(d.f);
    }
    anterior = q;
  }
  const ev = detectarEventos(g, f, fps);
  const tempo = (i: number) => r3(i / fps);
  const temposCortes = ev.cortes.map(tempo);
  const temposMudancas = ev.mudancas.map(tempo);
  const duracao = Math.max(ficha.duracao_s, g.length / fps);
  writeFileSync(
    join(op.saida, "eventos.csv"),
    "tempo_s,tipo,diferenca,fracao_da_tela\n" +
      [...ev.cortes.map((i) => [i, "corte"] as const), ...ev.mudancas.map((i) => [i, "mudanca"] as const)]
        .sort((a, b) => a[0] - b[0])
        .map(([i, t]) => `${tempo(i)},${t},${g[i].toFixed(2)},${f[i].toFixed(3)}`)
        .join("\n") + "\n",
  );

  // 2. Imagem: 2 quadros por segundo, 320x180
  avisar("lendo amostras para borda, vinheta e cor");
  const cor = new AcumuladorDeCor();
  const contagem: Record<TipoQuadro, number> = { cheio: 0, pilar: 0, tarja: 0, janela: 0, borda_parcial: 0, flutuante: 0, fundo_escuro: 0, preto: 0 };
  const tipos: TipoQuadro[] = [];
  const vinhetas: number[] = [];
  let somaSat = 0, somaBri = 0, amostras = 0;
  for await (const q of quadrosRgb(video, { largura: IMG_W, altura: IMG_H, fps: AMOSTRAS_POR_S })) {
    const tipo = classificarBorda(q, IMG_W, IMG_H);
    contagem[tipo]++;
    tipos.push(tipo);
    const v = razaoVinheta(q, IMG_W, IMG_H);
    if (v !== null) vinhetas.push(v);
    const sb = saturacaoEBrilho(q);
    somaSat += sb.saturacao;
    somaBri += sb.brilho;
    cor.adicionar(q);
    amostras++;
  }
  const comBorda = new Set<TipoQuadro>(["pilar", "tarja", "janela", "borda_parcial"]);
  const trechos: { de_s: number; ate_s: number; tipo: string }[] = [];
  tipos.forEach((t, i) => {
    if (!comBorda.has(t)) return;
    const ult = trechos[trechos.length - 1];
    const de = i / AMOSTRAS_POR_S;
    if (ult && ult.tipo === t && Math.abs(ult.ate_s - de) < 1e-6) ult.ate_s = (i + 1) / AMOSTRAS_POR_S;
    else trechos.push({ de_s: de, ate_s: (i + 1) / AMOSTRAS_POR_S, tipo: t });
  });
  vinhetas.sort((a, b) => a - b);
  const matizes = cor.faixasDeMatiz();
  const parcelas = Object.fromEntries(Object.entries(contagem).map(([k, v]) => [k, r3(v / (amostras || 1))])) as Record<TipoQuadro, number>;

  // 3. Áudio
  avisar("medindo o volume");
  const audio = await medirVolume(video, ficha.tem_audio);
  if (!audio) limites.push("Sem faixa de áudio: volume não medido.");

  const estilo: Estilo = {
    versao: 1,
    ferramenta: "sharingan-medir",
    medido_em: new Date().toISOString(),
    arquivo: { ...infoArquivo(video), sha256: await sha256(video) },
    ficha,
    ritmo: {
      fps_analise: fps,
      ...resumirRitmo(temposCortes, temposMudancas, duracao),
      tempos_cortes_s: temposCortes,
      tempos_mudancas_s: temposMudancas,
    },
    imagem: {
      amostras,
      amostras_por_s: AMOSTRAS_POR_S,
      bordas: parcelas,
      com_borda_preta: r3([...comBorda].reduce((s, t) => s + contagem[t], 0) / (amostras || 1)),
      trechos_com_borda: trechos,
      vinheta_razao: vinhetas.length ? r3(vinhetas[vinhetas.length >> 1]) : null,
      saturacao_media: r3(somaSat / (amostras || 1)),
      brilho_medio: Math.round((somaBri / (amostras || 1)) * 10) / 10,
      paleta: cor.paleta(),
      matizes,
      // vermelho = matizes de 330 a 30 graus
      vermelho: r3(matizes[0].parcela + matizes[11].parcela),
    },
    audio,
    limites,
  };
  const valido = EsquemaEstilo.parse(estilo);
  writeFileSync(join(op.saida, "estilo.json"), JSON.stringify(valido, null, 2));
  writeFileSync(join(op.saida, "estilo.md"), guia(valido));

  if (!op.semFolhas) {
    avisar("montando as folhas de quadros");
    await folhaDeQuadros(video, join(op.saida, "folhas"));
    if (ev.cortes.length) await paresDeCorte(video, join(op.saida, "folhas"), ev.cortes, fps);
  }
  return valido;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const seg = (x: number) => `${x.toFixed(1).replace(".", ",")} s`;

/** Resumo em português para a pessoa ler. */
export function guia(e: Estilo): string {
  const r = e.ritmo, im = e.imagem;
  const min = Math.floor(e.ficha.duracao_s / 60), s = Math.round(e.ficha.duracao_s % 60);
  const l: string[] = [];
  l.push(`# Estilo medido: ${e.arquivo.nome}`, "");
  l.push(`${e.ficha.largura}x${e.ficha.altura}, ${e.ficha.fps} qps, ${min}:${String(s).padStart(2, "0")} de duração. Medido em ${e.medido_em.slice(0, 10)}.`, "");
  l.push("## Ritmo (MEDIDO)", "");
  l.push(`- A imagem corta a cada ${seg(r.plano_mediana_s)} (mediana); ${r.cortes_por_min.toString().replace(".", ",")} cortes por minuto.`);
  l.push(`- 10% dos planos duram menos de ${seg(r.plano_p10_s)}; 10% duram mais de ${seg(r.plano_p90_s)}.`);
  l.push(`- Planos: ${pct(r.faixas.ate_1s)} com menos de 1 s · ${pct(r.faixas.de_1_a_2s)} de 1 a 2 s · ${pct(r.faixas.de_2_a_4s)} de 2 a 4 s · ${pct(r.faixas.de_4_a_8s)} de 4 a 8 s · ${pct(r.faixas.acima_8s)} acima de 8 s.`);
  l.push(`- Mudanças sem corte (texto, placar, print entrando): ${r.mudancas_por_min.toString().replace(".", ",")} por minuto.`);
  l.push(`- Somando tudo, a tela troca ${r.trocas_por_min.toString().replace(".", ",")} vezes por minuto. O maior trecho parado tem ${seg(r.maior_trecho_sem_troca_s)}.`, "");
  l.push("## Imagem (MEDIDO em 2 quadros por segundo)", "");
  l.push(`- Borda preta: ${pct(im.com_borda_preta)} dos quadros (pilar ${pct(im.bordas.pilar)}, tarja ${pct(im.bordas.tarja)}, janela ${pct(im.bordas.janela)}, um lado só ${pct(im.bordas.borda_parcial)}).`);
  l.push(`- Print ou quadro flutuando sobre fundo escuro: ${pct(im.bordas.flutuante)}. Fundo preto com texto solto: ${pct(im.bordas.fundo_escuro)}. Tela toda preta: ${pct(im.bordas.preto)}.`);
  l.push(`- Vinheta: ${im.vinheta_razao === null ? "não deu para medir" : `os cantos têm ${pct(im.vinheta_razao)} do brilho do centro`} (100% = sem vinheta).`);
  l.push(`- Saturação média ${pct(im.saturacao_media)}, brilho médio ${Math.round((im.brilho_medio / 255) * 100)}%. Vermelho forte em ${pct(im.vermelho)} da tela.`);
  l.push(`- Paleta: ${im.paleta.map((p) => `${p.hex} (${pct(p.parcela)})`).join(", ")}.`, "");
  l.push("## Som (MEDIDO)", "");
  l.push(e.audio ? `- Volume ${e.audio.lufs_integrado} LUFS, pico ${e.audio.pico_real_dbtp} dBTP, variação ${e.audio.lra} LU.` : "- Sem faixa de áudio.", "");
  l.push("## Limites desta medida", "", ...e.limites.map((x) => `- ${x}`), "");
  l.push("## Para conferir com o olho", "", "- `folhas/folha_*.jpg`: 1 quadro a cada 2 s.", "- `folhas/cortes_*.jpg`: cada par é o quadro antes e o depois de um corte achado.", "- `eventos.csv`: todos os cortes e mudanças com o tempo.", "");
  return l.join("\n");
}
