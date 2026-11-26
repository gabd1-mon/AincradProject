// Enquadra todos os clipes de uma pasta e escreve um resumo com a conferência de cada um.
//
// uso: node scripts/avaliar-enquadrar.ts [pasta=_entrada/clipes] [--modo fut]
import { readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { enquadrarClipe, type Enquadramento } from "../src/enquadrar/enquadrar.ts";
import { Detectores } from "../src/enquadrar/detectar.ts";
import { carregarModo } from "../src/modos.ts";

const RAIZ = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const iModo = args.indexOf("--modo");
const modo = carregarModo(iModo >= 0 ? args[iModo + 1] : "fut");
const pasta = args.find((a, i) => !a.startsWith("--") && (iModo < 0 || i !== iModo + 1)) ?? join(RAIZ, "_entrada", "clipes");
const det = await Detectores.criar();
const linhas: string[] = [];
const resultados: { clipe: string; segundos: number; e: Enquadramento }[] = [];
for (const arq of readdirSync(pasta).filter((a) => a.endsWith(".mp4")).sort()) {
  const t0 = Date.now();
  console.error(`enquadrando ${arq}`);
  const e = await enquadrarClipe(join(pasta, arq), modo, join(RAIZ, "resultados", "enquadrar", basename(arq, extname(arq))), { detectores: det });
  resultados.push({ clipe: arq, segundos: Math.round((Date.now() - t0) / 1000), e });
}
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "—");
linhas.push("| Clipe | Original | Área útil | Planos | Borda criada | Borda herdada | Rostos no centro | + no limite | Fora sem motivo | Maior ampliação | Tempo | Resultado |");
linhas.push("|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const { clipe, segundos, e } of resultados) {
  const c = e.conferencia!;
  const tipos = Object.entries(e.planos.reduce<Record<string, number>>((m, p) => ({ ...m, [p.assunto]: (m[p.assunto] ?? 0) + 1 }), {})).map(([k, v]) => `${v} ${k}`).join(", ");
  linhas.push(
    `| ${clipe} | ${e.fonte.largura}x${e.fonte.altura} | ${e.area_util.w}x${e.area_util.h} | ${tipos} | ${pct(c.bordas_em.length, c.amostras)} | ${c.bordas_herdadas_em.length} amostras | ` +
      `${c.rostos_no_centro}/${c.rostos_conferidos} (${pct(c.rostos_no_centro, c.rostos_conferidos)}) | ${c.rostos_fora_por_limite} | ${c.rostos_fora_sem_motivo.length} | ` +
      `${Math.max(...e.planos.map((p) => p.ampliacao))}x | ${segundos} s | ${c.passou ? "PASSOU" : "REPROVOU"} |`,
  );
}
mkdirSync(join(RAIZ, "resultados"), { recursive: true });
writeFileSync(join(RAIZ, "resultados", "etapa2-avaliacao.md"), `# Etapa 2: enquadramento nos clipes de teste\n\nModo \`${modo.nome}\`. Gerado por \`node scripts/avaliar-enquadrar.ts\`.\n\n${linhas.join("\n")}\n`);
console.log(linhas.join("\n"));
