// Trava de acesso do AINCRAD: fala com o porteiro online (porteiro/) e guarda o passe nesta máquina.
// O passe vem assinado pelo porteiro (Ed25519) e é conferido aqui com a chave pública: editar o arquivo do passe
// (e-mail, validade, data da última conferência) invalida a assinatura. Sem porteiro configurado (acesso.json ou
// chave-passe.ts, que o empacotar preenche), a trava fica desligada (uso de quem desenvolve).
import { createPublicKey, verify } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { CHAVE_PUBLICA, PORTEIRO } from "./chave-passe.ts";

const CONFIG = resolve("acesso.json");
const PASSE = resolve(".acesso/passe.json");
// confere com o porteiro uma vez por dia; sem internet, vale até o passe vencer (no máximo 7 dias, assinado)
const CONFERIR_A_CADA = 86_400_000;

type Salvo = { passe: string; email: string; exp: number; conferido: number };

const config = (): { porteiro?: string; chave?: string } => {
  try {
    return existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, "utf8")) : {};
  } catch {
    return {};
  }
};
export const porteiro = (): string | null => config().porteiro ?? PORTEIRO;
const chavePublica = (): string | null => config().chave ?? CHAVE_PUBLICA;
const lerSalvo = (): Salvo | null => {
  try {
    return existsSync(PASSE) ? JSON.parse(readFileSync(PASSE, "utf8")) : null;
  } catch {
    return null;
  }
};

/** Confere a assinatura do passe com a chave pública; devolve o que está dentro (assinado) ou null. */
export function lerPasseAssinado(passe: string, chave: string | null = chavePublica(), agora = Date.now()): { email: string; exp: number } | null {
  const [corpo, assinatura] = String(passe ?? "").split(".");
  if (!corpo || !assinatura || !chave) return null;
  try {
    const pub = createPublicKey({ key: Buffer.from(chave.trim(), "base64"), format: "der", type: "spki" });
    if (!verify(null, Buffer.from(corpo), pub, Buffer.from(assinatura, "base64url"))) return null;
    const dado = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8"));
    return typeof dado?.email === "string" && dado.exp > agora ? dado : null;
  } catch {
    return null;
  }
}

function salvar(passe: string) {
  const dado = lerPasseAssinado(passe);
  if (!dado) throw new Error("o porteiro devolveu um passe com assinatura inválida");
  mkdirSync(dirname(PASSE), { recursive: true });
  writeFileSync(PASSE, JSON.stringify({ passe, email: dado.email, exp: dado.exp, conferido: Date.now() } satisfies Salvo, null, 2));
  return dado.email;
}

async function chamar(caminho: string, corpo: unknown) {
  const r = await fetch(porteiro() + caminho, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
  return { status: r.status, dado: (await r.json().catch(() => ({}))) as Record<string, any> };
}

/** E-mail liberado, ou null se precisa entrar. Sem porteiro configurado, sempre liberado. */
export async function liberado(): Promise<string | null> {
  if (!porteiro()) return "local";
  if (!chavePublica()) {
    console.error("trava de acesso: falta a chave pública do porteiro (acesso.json \"chave\" ou chave-passe.ts)");
    return null;
  }
  const s = lerSalvo();
  // e-mail e validade vêm de dentro do passe assinado, nunca dos campos soltos do arquivo
  const dado = s && lerPasseAssinado(s.passe);
  if (!s || !dado) return rmSync(PASSE, { force: true }), null;
  // "conferido" no futuro = arquivo mexido: confere agora
  if (s.conferido <= Date.now() && Date.now() - s.conferido < CONFERIR_A_CADA) return dado.email;
  try {
    const r = await chamar("/conferir", { passe: s.passe });
    if (r.status === 200) return salvar(r.dado.passe);
    if (r.status === 403) return rmSync(PASSE, { force: true }), null;
  } catch {
    // sem internet: segue com o passe que tem (a validade assinada limita a 7 dias)
  }
  return dado.email;
}

export const pedirCodigo = (email: string) => chamar("/codigo", { email });

export async function entrar(email: string, codigo: string) {
  const r = await chamar("/entrar", { email, codigo });
  if (r.status === 200) {
    try {
      salvar(r.dado.passe);
    } catch (e) {
      return { status: 502, dado: { erro: (e as Error).message } };
    }
  }
  return r;
}

export const sair = () => rmSync(PASSE, { force: true });
