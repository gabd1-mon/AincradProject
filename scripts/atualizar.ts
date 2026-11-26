// Atualiza o SHARINGAN do cliente para uma versão nova SEM perder o que ele mudou ou criou.
// uso: node scripts/atualizar.ts <SHARINGAN-nova.zip | pasta da versão nova extraída>
//
// - Arquivo que o cliente não mexeu (o hash bate com o manifesto da versão dele) → troca pelo novo.
// - Arquivo que o cliente mudou → o novo vai para o lugar; a versão dele e a original ficam em .sharingan/mesclar/,
//   listadas em .sharingan/mesclar.json, para o Claude reaplicar as mudanças dele no novo (comando /atualizar).
// - Projetos, moldes criados, configurações e chaves nunca são tocados.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import "../src/pasta-temp.ts";
import { hash, TAR } from "./empacotar.ts";

const RAIZ = join(import.meta.dirname, "..");
// dados do cliente: nunca entram na atualização
export const PROTEGIDOS = [/^projetos\//, /^moldes\//, /^\.env/, /^config\.json$/, /^ideias\.json$/,/^formato\.json$/, /^\.sharingan\//, /^dist\//, /^node_modules\//];
// cópia das versões originais (só texto pequeno: é o que dá para mesclar)
const ORIGINAIS = join(RAIZ, ".sharingan", "originais");
const MESCLAR = join(RAIZ, ".sharingan", "mesclar");

type Manifesto = { versao: string; arquivos: Record<string, string> };
export type Item = { arquivo: string; original: string | null; cliente: string; novo: string };

/** Decide arquivo a arquivo: copiar, pular ou mesclar (pura, para testar). */
export function decidir(novo: Manifesto, atual: Manifesto | null, hashLocal: (f: string) => string | null): { copiar: string[]; mesclar: string[]; iguais: number } {
  const copiar: string[] = [], mesclar: string[] = [];
  let iguais = 0;
  for (const [f, h] of Object.entries(novo.arquivos)) {
    if (PROTEGIDOS.some((r) => r.test(f))) continue;
    const local = hashLocal(f);
    if (local === h) iguais++;
    else if (local === null || (atual && atual.arquivos[f] === local)) copiar.push(f);
    else mesclar.push(f);
  }
  return { copiar, mesclar, iguais };
}

const pequenoTexto = (arq: string) => statSync(arq).size < 2_000_000 && !/\.(png|jpe?g|mp4|wav|mp3|glb|zip|webm|woff2?|ttf)$/i.test(arq);

if (import.meta.main) {
  const fonte = process.argv[2];
  if (!fonte) throw new Error("uso: node scripts/atualizar.ts <zip ou pasta da versão nova>");
  let pasta = resolve(fonte);
  if (/\.zip$/i.test(fonte)) {
    pasta = join(process.env.TEMP ?? RAIZ, "sharingan-novo");
    rmSync(pasta, { recursive: true, force: true });
    mkdirSync(pasta, { recursive: true });
    execFileSync(TAR, ["-xf", resolve(fonte), "-C", pasta]);
  }
  const novo: Manifesto = JSON.parse(readFileSync(join(pasta, "manifesto.json"), "utf8"));
  const atual: Manifesto | null = existsSync(join(RAIZ, "manifesto.json")) ? JSON.parse(readFileSync(join(RAIZ, "manifesto.json"), "utf8")) : null;
  const local = (f: string) => (existsSync(join(RAIZ, f)) ? hash(readFileSync(join(RAIZ, f))) : null);
  const { copiar, mesclar, iguais } = decidir(novo, atual, local);
  const poe = (f: string) => { mkdirSync(dirname(join(RAIZ, f)), { recursive: true }); copyFileSync(join(pasta, f), join(RAIZ, f)); };
  for (const f of copiar) poe(f);
  const itens: Item[] = [];
  for (const f of mesclar) {
    const cliente = join(MESCLAR, `${f}.cliente`);
    mkdirSync(dirname(cliente), { recursive: true });
    copyFileSync(join(RAIZ, f), cliente);
    poe(f);
    const orig = join(ORIGINAIS, f);
    itens.push({ arquivo: f, original: existsSync(orig) ? orig : null, cliente, novo: join(RAIZ, f) });
  }
  // originais da versão nova (para a próxima atualização saber o que o cliente mudou depois desta)
  for (const f of Object.keys(novo.arquivos)) {
    if (PROTEGIDOS.some((r) => r.test(f)) || !pequenoTexto(join(pasta, f))) continue;
    mkdirSync(dirname(join(ORIGINAIS, f)), { recursive: true });
    copyFileSync(join(pasta, f), join(ORIGINAIS, f));
  }
  copyFileSync(join(pasta, "manifesto.json"), join(RAIZ, "manifesto.json"));
  writeFileSync(join(RAIZ, ".sharingan", "mesclar.json"), JSON.stringify(itens, null, 1));
  console.log(`versão ${novo.versao}: ${copiar.length} trocados, ${iguais} iguais, ${mesclar.length} personalizados para mesclar`);
  if (itens.length) console.log("PERSONALIZADOS: rode /atualizar no Claude para reaplicar as mudanças do cliente.");
}
