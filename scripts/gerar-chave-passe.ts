// Gera o par de chaves Ed25519 do passe do porteiro.
// uso: node scripts/gerar-chave-passe.ts <endereço do porteiro>
//   porteiro/publico.json     {porteiro, chave}: vai para dentro do pacote do cliente (empacotar.ts)
//   porteiro/.chave-privada.txt  segredo do porteiro (npx wrangler secret put CHAVE_PASSE_PRIVADA); nunca compartilhe
import { generateKeyPairSync } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = join(import.meta.dirname, "..");
const url = process.argv[2];
if (!url?.startsWith("https://")) throw new Error("uso: node scripts/gerar-chave-passe.ts https://sharingan-porteiro.SEU-USUARIO.workers.dev");
const privadaArq = join(RAIZ, "porteiro", ".chave-privada.txt");
if (existsSync(privadaArq) && !process.argv.includes("--trocar")) throw new Error("já existe uma chave: trocar invalida os passes de todo mundo. Se é isso mesmo, rode de novo com --trocar");
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const publica = publicKey.export({ format: "der", type: "spki" }).toString("base64");
writeFileSync(privadaArq, privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"));
writeFileSync(join(RAIZ, "porteiro", "publico.json"), JSON.stringify({ porteiro: url.replace(/\/+$/, ""), chave: publica }, null, 2));
console.log(`Chave pública (cole no CHAVE_PASSE_PUBLICA do porteiro/wrangler.toml):\n${publica}\n`);
console.log(`Chave privada gravada em ${privadaArq}\nRode: cd porteiro && npx wrangler secret put CHAVE_PASSE_PRIVADA (e cole o conteúdo desse arquivo)`);
