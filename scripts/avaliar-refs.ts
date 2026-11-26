// Mede todas as referências em REFS/, monta o perfil fut-v0 e faz o teste deixa-um-fora:
// cada vídeo do canal de referência (--canal "Nome"), tirado do perfil, tem que ficar mais perto do perfil dos outros 3 do que
// qualquer vídeo de outro canal. Também compara os cortes achados com a régua do ffmpeg (scene > 0,3).
//
// uso: node scripts/avaliar-refs.ts --canal "Nome do canal" [--refazer]
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { medirVideo } from "../src/medir/medir.ts";
import { EsquemaEstilo, type Estilo } from "../src/medir/esquema.ts";
import { METRICAS, comparar, montarPerfil } from "../src/perfil.ts";

const RAIZ = join(import.meta.dirname, "..");
const iCanal = process.argv.indexOf("--canal");
const CANAL = iCanal > 0 ? process.argv[iCanal + 1] ?? "" : "";
const refazer = process.argv.includes("--refazer");

const videos = [
  ...readdirSync(join(RAIZ, "REFS", "youtube")).filter((a) => a.endsWith(".mp4") && !/\.f\d+\.mp4$/.test(a)).map((a) => join(RAIZ, "REFS", "youtube", a)),
  ...readdirSync(join(RAIZ, "REFS")).filter((a) => a.endsWith(".mp4")).map((a) => join(RAIZ, "REFS", a)),
];

const idDe = (v: string) => basename(v, extname(v)).split(" - ").pop()!;
const canalDe = (v: string) => (basename(v).includes(" - ") ? basename(v).split(" - ")[0].trim() : "Twitter (Kane)");

const medidas: { id: string; canal: string; ref: boolean; e: Estilo; segundos: number }[] = [];
for (const v of videos) {
  const id = idDe(v);
  const saida = join(RAIZ, "resultados", "medidas", id);
  const arq = join(saida, "estilo.json");
  let e: Estilo;
  let segundos = 0;
  if (!refazer && existsSync(arq) && JSON.parse(readFileSync(arq, "utf8")).arquivo?.bytes === statSync(v).size) {
    e = EsquemaEstilo.parse(JSON.parse(readFileSync(arq, "utf8")));
  } else {
    const t = Date.now();
    console.error(`medindo ${basename(v)}`);
    e = await medirVideo(v, { saida });
    segundos = Math.round((Date.now() - t) / 1000);
  }
  medidas.push({ id, canal: canalDe(v), ref: !!CANAL && canalDe(v).startsWith(CANAL), e, segundos });
}

const trav = medidas.filter((m) => m.ref);
const outros = medidas.filter((m) => !m.ref);
mkdirSync(join(RAIZ, "perfis"), { recursive: true });
const perfil = montarPerfil("fut-v0", trav.map((m) => m.e));
writeFileSync(join(RAIZ, "perfis", "fut-v0.json"), JSON.stringify(perfil, null, 2));

// Deixa-um-fora
const rodadas = trav.map((fora) => {
  const p = montarPerfil(`sem-${fora.id}`, trav.filter((m) => m !== fora).map((m) => m.e));
  const dFora = comparar(fora.e, p).distancia_media;
  const dOutros = outros.map((o) => ({ id: o.id, canal: o.canal, d: comparar(o.e, p).distancia_media })).sort((a, b) => a.d - b.d);
  const posicao = 1 + dOutros.filter((o) => o.d <= dFora).length;
  return { fora: fora.id, dFora, maisPertoDeFora: dOutros[0], posicao, passou: posicao === 1 };
});

// Cortes contra a régua do ffmpeg (scene > 0,3), medida na Etapa 0
function concordancia(id: string, meus: number[]) {
  const arq = join(RAIZ, "_entrada", "analise", `${id}.cortes.txt`);
  if (!existsSync(arq)) return null;
  const regua = readFileSync(arq, "utf8").replace(/^﻿/, "").split(/\r?\n/).map((l) => Number(l.trim().replace(",", "."))).filter((x) => x > 0);
  const perto = (t: number, lista: number[]) => lista.some((u) => Math.abs(u - t) <= 0.1 + 1e-6);
  const meusNaRegua = meus.filter((t) => perto(t, regua)).length;
  const reguaNosMeus = regua.filter((t) => perto(t, meus)).length;
  return { meus: meus.length, regua: regua.length, meus_que_a_regua_tambem_achou: meusNaRegua, da_regua_que_eu_achei: reguaNosMeus };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const n = (x: number | null) => (x === null ? "—" : String(x).replace(".", ","));
const l: string[] = [];
l.push("# Etapa 1: avaliação do medidor nas referências", "");
l.push(`Gerado por \`node scripts/avaliar-refs.ts\` em ${new Date().toISOString().slice(0, 16).replace("T", " ")}.`, "");
l.push("## Medidas", "");
l.push("| Canal | Vídeo | Duração | Plano típico | Cortes/min | Trocas/min | < 1 s | > 8 s | Vinheta | Saturação | Vermelho | Fundo preto c/ texto | Borda preta | LUFS | Tempo de medida |");
l.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const m of medidas) {
  const r = m.e.ritmo, im = m.e.imagem;
  const d = m.e.ficha.duracao_s;
  l.push(`| ${m.canal} | ${m.id} | ${Math.floor(d / 60)}:${String(Math.round(d % 60)).padStart(2, "0")} | ${n(r.plano_mediana_s)} s | ${n(r.cortes_por_min)} | ${n(r.trocas_por_min)} | ${pct(r.faixas.ate_1s)} | ${pct(r.faixas.acima_8s)} | ${n(im.vinheta_razao)} | ${pct(im.saturacao_media)} | ${pct(im.vermelho)} | ${pct(im.bordas.fundo_escuro)} | ${pct(im.com_borda_preta)} | ${n(m.e.audio?.lufs_integrado ?? null)} | ${m.segundos ? `${m.segundos} s` : "(já medido)"} |`);
}
l.push("", "## Teste deixa-um-fora", "");
l.push(`Métricas usadas (fixadas antes do teste): ${METRICAS.map((m) => m.nome).join(", ")}.`, "");
l.push("Para cada vídeo do canal de referência: monta o perfil com os outros 3 e mede a distância do vídeo que ficou de fora e dos 6 vídeos de outros canais. Passa se o do canal de referência for o mais perto.", "");
l.push("| Vídeo fora | Distância dele | Outro canal mais perto | Distância | Posição (1 = mais perto) | Resultado |");
l.push("|---|---|---|---|---|---|");
for (const r of rodadas) l.push(`| ${r.fora} | ${n(r.dFora)} | ${r.maisPertoDeFora.canal} (${r.maisPertoDeFora.id}) | ${n(r.maisPertoDeFora.d)} | ${r.posicao} de ${outros.length + 1} | ${r.passou ? "PASSOU" : "FALHOU"} |`);
const passaram = rodadas.filter((r) => r.passou).length;
l.push("", `**${passaram} de ${rodadas.length} rodadas passaram.**`, "");
l.push("## Cortes: medidor x régua do ffmpeg (scene > 0,3)", "");
l.push("Não é gabarito: as duas réguas erram. Serve para ver onde discordam e conferir com o olho.", "");
l.push("| Vídeo | Meus cortes | Cortes da régua | Meus que a régua também achou | Da régua que eu achei |");
l.push("|---|---|---|---|---|");
const concord: Record<string, ReturnType<typeof concordancia>> = {};
for (const m of medidas) {
  const c = concordancia(m.id, m.e.ritmo.tempos_cortes_s);
  concord[m.id] = c;
  if (c) l.push(`| ${m.id} | ${c.meus} | ${c.regua} | ${c.meus_que_a_regua_tambem_achou} (${pct(c.meus_que_a_regua_tambem_achou / (c.meus || 1))}) | ${c.da_regua_que_eu_achei} (${pct(c.da_regua_que_eu_achei / (c.regua || 1))}) |`);
}
mkdirSync(join(RAIZ, "resultados"), { recursive: true });
writeFileSync(join(RAIZ, "resultados", "etapa1-avaliacao.md"), l.join("\n") + "\n");
writeFileSync(join(RAIZ, "resultados", "etapa1-avaliacao.json"), JSON.stringify({ rodadas, concordancia: concord }, null, 2));
console.log(l.join("\n"));
