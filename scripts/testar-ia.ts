// teste manual: a plataforma chamando a IA do Hermes (com e sem leitura de arquivo)
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chamarClaude, usaHermes, argsHermes } from "../src/produzir/claude.ts";

console.log("usa Hermes:", usaHermes(), "| args:", argsHermes({ ponto: "x", regras: "", tarefa: "" }).join(" "));
const t0 = Date.now();
const r = await chamarClaude({ ponto: "teste", regras: "Você é o planejador de vídeos do SHARINGAN. Responda só JSON válido, sem texto em volta.", tarefa: 'Divida a frase "O jumento nordestino aguenta o sertão porque bebe pouca água" em 2 cenas. Formato: {"cenas":[{"id":"c1","texto":"..."}]}' });
console.log("resposta:", r.texto, "\nuso:", JSON.stringify(r.uso), `(${((Date.now() - t0) / 1000).toFixed(1)} s)`);

const d = mkdtempSync(join(tmpdir(), "ler-"));
writeFileSync(join(d, "fala.md"), "Frase 1: o touro é o pai.\nFrase 2: a vaca é a mãe.\nPALAVRA-SECRETA: tomoe-vermelho\n");
const r2 = await chamarClaude({ ponto: "teste-ler", regras: "Responda só JSON.", tarefa: `Leia ${join(d, "fala.md")} e devolva {"secreta": "<a palavra secreta>", "frases": <quantas frases>}`, ler: [d] });
console.log("com leitura:", r2.texto, "| tokens:", r2.uso.entrada + r2.uso.saida);
