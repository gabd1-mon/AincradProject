// Prova do avaliador: pega o vídeo aprovado (intro da Copa) e faz versões piores de propósito. O avaliador
// tem que dar nota menor a cada uma, e a parte que caiu tem que ser a que foi estragada.
// Todas são comparadas com o mesmo perfil (fut-v0), para a conta ser justa.
//
// uso: node scripts/provar-avaliador.ts [--renderizar-lenta]
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { avaliar, juntarEvidencias, type Avaliacao, type Evidencias } from "../src/avaliar/avaliar.ts";
import { lerPerfil } from "../src/avaliar/canal.ts";
import { dividirEmFrases } from "../src/fala/frases.ts";
import { palavrasDe, EsquemaTranscricao } from "../src/fala/transcrever.ts";
import { rodar } from "../src/ferramentas.ts";
import { medirVideo } from "../src/medir/medir.ts";
import { montarVideo } from "../src/montagem/montar.ts";
import { carregarModo } from "../src/modos.ts";
import type { Plano } from "../src/plano/esquema.ts";
import { EsquemaCatalogo } from "../src/catalogo/catalogar.ts";

const RAIZ = join(import.meta.dirname, "..");
const ORIGINAL = join(RAIZ, "projetos", "intro-copa");
const VARIANTES = join(ORIGINAL, "variantes");
mkdirSync(VARIANTES, { recursive: true });
const modo = carregarModo("fut");
const perfis = [lerPerfil(modo.perfil_estilo)!];
const base = await juntarEvidencias(ORIGINAL, perfis);
const final = join(ORIGINAL, "montagem", "final.mp4");

async function medida(arquivo: string, nome: string) {
  const pasta = join(VARIANTES, `medida_${nome}`);
  const j = join(pasta, "estilo.json");
  if (existsSync(j)) return JSON.parse(readFileSync(j, "utf8"));
  return medirVideo(arquivo, { saida: pasta, semFolhas: true });
}

const resultados: { nome: string; estragado: string; parte: string; a: Avaliacao }[] = [];
const original = avaliar(base, modo);

// A. com borda preta (o vídeo espremido no meio)
{
  const v = join(VARIANTES, "borda.mp4");
  if (!existsSync(v)) await rodar("ffmpeg", ["-v", "error", "-y", "-i", final, "-vf", "scale=1440:1080,pad=1920:1080:240:0:black", "-c:a", "copy", v]);
  resultados.push({ nome: "Com borda preta", estragado: "imagem espremida com faixas pretas dos lados", parte: "tecnica", a: avaliar({ ...base, estilo: await medida(v, "borda") }, modo) });
}
// B. áudio baixo
{
  const v = join(VARIANTES, "audio_baixo.mp4");
  if (!existsSync(v)) await rodar("ffmpeg", ["-v", "error", "-y", "-i", final, "-c:v", "copy", "-af", "volume=-10dB", "-c:a", "aac", "-b:a", "192k", v]);
  resultados.push({ nome: "Áudio baixo", estragado: "volume 10 dB abaixo", parte: "tecnica", a: avaliar({ ...base, estilo: await medida(v, "audio") }, modo) });
}
// C. imagens embaralhadas (os mesmos clipes, nas falas erradas)
{
  const p: Plano = structuredClone(base.plano!);
  const clipes = p.cenas.filter((c) => c.visual.tipo === "clipe");
  const visuais = clipes.map((c) => c.visual);
  clipes.forEach((c, i) => (c.visual = visuais[(i + Math.floor(visuais.length / 2)) % visuais.length]));
  resultados.push({ nome: "Imagens embaralhadas", estragado: "cada clipe foi para a fala de outro", parte: "coerencia", a: avaliar({ ...base, plano: p } as Evidencias, modo) });
}
// D. edição lenta e sem motion: render de verdade (cenas de 4 s ou mais, só corte, sem gráfico, sem efeito)
{
  const P = join(RAIZ, "projetos", "intro-copa-lenta");
  if (process.argv.includes("--renderizar-lenta") || !existsSync(join(P, "montagem", "medida", "estilo.json"))) {
    mkdirSync(P, { recursive: true });
    for (const f of ["narracao_decupada.wav", "transcricao.json", "transcricao_decupada.json", "decupagem.json", "catalogo.json"]) copyFileSync(join(ORIGINAL, f), join(P, f));
    const t = EsquemaTranscricao.parse(JSON.parse(readFileSync(join(P, "transcricao_decupada.json"), "utf8")));
    const palavras = palavrasDe(t);
    const frases = dividirEmFrases(palavras);
    // junta frases até dar 4 s ou mais por cena
    const bordas: number[] = [0];
    for (const f of frases.slice(1)) if (f.de_s - bordas[bordas.length - 1] >= 4) bordas.push(f.de_s);
    const catalogo = EsquemaCatalogo.parse(JSON.parse(readFileSync(join(P, "catalogo.json"), "utf8")));
    const usado = new Map<string, number>();
    const cenas = bordas.map((de, i) => {
      const ate = i + 1 < bordas.length ? bordas[i + 1] : t.duracao_s;
      const c = catalogo.clipes[i % catalogo.clipes.length];
      const plano = c.planos.find((pl) => pl.ate_s - pl.de_s >= ate - de && pl.de_s >= (usado.get(c.arquivo) ?? 0)) ?? c.planos[0];
      usado.set(c.arquivo, plano.de_s + (ate - de));
      const fala = palavras.filter((w) => w.inicio >= de - 1e-6 && w.inicio < ate - 1e-6).map((w) => w.palavra).join(" ");
      return { id: `C${String(i + 1).padStart(2, "0")}`, de_s: de, ate_s: ate, fala, visual: { tipo: "clipe" as const, clipe: c.arquivo, inicio_s: plano.de_s }, transicao: "corte" as const, sons: [], motivo: "versão lenta de teste" };
    });
    const plano: Plano = { versao: 1, modo: "fut", narracao: { arquivo: "narracao_decupada.wav", duracao_s: t.duracao_s }, cenas, notas: ["versão piorada de propósito para provar o avaliador"] };
    writeFileSync(join(P, "cenas.json"), JSON.stringify(plano, null, 2));
    console.error(`· renderizando a versão lenta (${cenas.length} cenas)`);
    await montarVideo(plano, { projeto: P, pastaClipes: catalogo.pasta, narracao: join(P, "narracao_decupada.wav"), modo, aviso: (m) => console.error(`  ${m}`) });
  }
  resultados.push({ nome: "Lenta e sem motion", estragado: "cenas de 4 s ou mais, só corte, sem gráfico e sem efeito", parte: "dinamica", a: avaliar(await juntarEvidencias(P, perfis), modo) });
}

// tabela
const s1 = (x: number) => x.toFixed(1).replace(".", ",");
const nomesPartes = Object.fromEntries(original.partes.map((p) => [p.chave, p.nome]));
const l: string[] = ["# Prova do avaliador", "", "Versões pioradas de propósito da intro aprovada. Todas comparadas com o mesmo perfil (fut-v0).", ""];
l.push(`| Versão | O que foi estragado | Nota geral | Portão | ${original.partes.map((p) => p.nome).join(" | ")} | Resultado |`);
l.push(`|---|---|---|---|${original.partes.map(() => "---").join("|")}|---|`);
l.push(`| **Original (aprovada)** | nada | **${s1(original.nota_geral)}** | ${original.portao.passou ? "passou" : "reprovou"} | ${original.partes.map((p) => s1(p.nota)).join(" | ")} | referência |`);
let passaram = 0;
for (const r of resultados) {
  const menor = r.a.nota_geral < original.nota_geral;
  const parteOrig = original.partes.find((p) => p.chave === r.parte)!.nota;
  const parteNova = r.a.partes.find((p) => p.chave === r.parte)!.nota;
  const pegou = menor && parteNova < parteOrig;
  if (pegou) passaram++;
  l.push(`| ${r.nome} | ${r.estragado} | ${s1(r.a.nota_geral)} | ${r.a.portao.passou ? "passou" : "**reprovou**"} | ${r.a.partes.map((p) => (p.nota < original.partes.find((o) => o.chave === p.chave)!.nota ? `**${s1(p.nota)}**` : s1(p.nota))).join(" | ")} | ${pegou ? `PEGOU (${nomesPartes[r.parte]} caiu)` : "NÃO PEGOU"} |`);
}
l.push("", `**${passaram} de ${resultados.length} versões pioradas tiveram nota menor, com a queda na parte certa.** Em negrito: as notas que caíram em relação à original.`, "");
writeFileSync(join(RAIZ, "resultados", "etapa6-prova.md"), l.join("\n"));
console.log(l.join("\n"));
