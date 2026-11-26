// Contas das redes (YouTube, Instagram, TikTok) para subir os vídeos pelo AINCRAD. O login é sempre na tela
// oficial da rede (OAuth): a plataforma nunca vê nem guarda senha, só o token que a rede devolve. Cada pessoa usa o
// app de desenvolvedor dela (client id e secret), cadastrado uma vez na aba Uploads. Tudo fica em .contas/ na pasta do
// programa (fora do git e do pacote de venda).
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RAIZ_APP } from "../config.ts";

export type Rede = "youtube" | "instagram" | "tiktok";
export const REDES: Rede[] = ["youtube", "instagram", "tiktok"];

export interface App { client_id: string; client_secret: string }
export interface Conta { id: string; rede: Rede; nome: string; usuario: string; token: string; renovar?: string; expira: number; criada: string; perfil?: string }

export const PASTA_CONTAS = () => process.env.SHARINGAN_CONTAS || join(RAIZ_APP, ".contas");
const arq = (n: string) => join(PASTA_CONTAS(), n);
const ler = <T>(n: string, padrao: T): T => (existsSync(arq(n)) ? JSON.parse(readFileSync(arq(n), "utf8")) : padrao);
const gravar = (n: string, d: unknown) => { mkdirSync(PASTA_CONTAS(), { recursive: true }); writeFileSync(arq(n), JSON.stringify(d, null, 1)); };

/**
 * O app do Google que vem dentro do AINCRAD (src/uploads/app-padrao.json, gravado pelo empacotar a partir do app de
 * quem fez o pacote): com ele, quem instala só clica em "conectar canal" e entra com a conta Google, sem criar app.
 * O app cadastrado na própria máquina (.contas/apps.json) vale mais.
 */
export const ARQ_APP_PADRAO = join(RAIZ_APP, "src", "uploads", "app-padrao.json");
const appPadrao = (): Partial<Record<Rede, App>> => { try { return existsSync(ARQ_APP_PADRAO) ? JSON.parse(readFileSync(ARQ_APP_PADRAO, "utf8")) : {}; } catch { return {}; } };
export const lerApps = (): Partial<Record<Rede, App>> => ({ ...appPadrao(), ...ler<Partial<Record<Rede, App>>>("apps.json", {}) });
export function gravarApp(rede: Rede, app: App) {
  if (!REDES.includes(rede)) throw new Error("rede desconhecida");
  if (!app.client_id?.trim() || !app.client_secret?.trim()) throw new Error("preencha o ID e a chave secreta do app");
  gravar("apps.json", { ...ler<Partial<Record<Rede, App>>>("apps.json", {}), [rede]: { client_id: app.client_id.trim(), client_secret: app.client_secret.trim() } });
}
export const lerContas = () => ler<Conta[]>("contas.json", []);
export const gravarContas = (cs: Conta[]) => gravar("contas.json", cs);
/** Conta nova ou a mesma conta conectada de novo (mesmo usuário da mesma rede: troca o token). */
export function guardarConta(c: Omit<Conta, "id" | "criada">): Conta {
  const cs = lerContas();
  const velha = cs.find((x) => x.rede === c.rede && x.usuario === c.usuario);
  const nova: Conta = { ...c, id: velha?.id ?? randomBytes(6).toString("hex"), criada: velha?.criada ?? new Date().toISOString() };
  gravarContas([...cs.filter((x) => x !== velha), nova]);
  return nova;
}
export const tirarConta = (id: string) => { const cs = lerContas(); gravarContas(cs.filter((c) => c.id !== id)); return cs.find((c) => c.id === id); };
/** O que a página pode ver da conta (nunca o token). */
export const contaPublica = ({ id, rede, nome, usuario }: Conta) => ({ id, rede, nome, usuario });

// ---- OAuth
const OAUTH = {
  youtube: {
    auth: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    escopo: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.force-ssl",
  },
  instagram: {
    auth: "https://www.instagram.com/oauth/authorize",
    token: "https://api.instagram.com/oauth/access_token",
    escopo: "instagram_business_basic,instagram_business_content_publish",
  },
  tiktok: {
    auth: "https://www.tiktok.com/v2/auth/authorize/",
    token: "https://open.tiktokapis.com/v2/oauth/token/",
    escopo: "user.info.basic,video.publish,video.upload",
  },
} as const;

/** Endereço de volta do login: o mesmo que a pessoa cadastra no app da rede. */
export const enderecoDeVolta = (rede: Rede, porta: number) => `${rede === "youtube" ? "http://127.0.0.1" : "http://localhost"}:${porta}/uploads/volta/${rede}`;

// logins começados e ainda não voltados: state → verificador do PKCE (10 min)
const pendentes = new Map<string, { rede: Rede; verificador: string; quando: number }>();
const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Link da tela de login oficial da rede. */
export function linkDeLogin(rede: Rede, porta: number, apps = lerApps()): string {
  const app = apps[rede];
  if (!app) throw new Error(`cadastre antes o app do ${NOMES[rede]} (ID e chave secreta)`);
  const state = b64url(randomBytes(18)), verificador = b64url(randomBytes(48));
  for (const [k, v] of pendentes) if (Date.now() - v.quando > 600_000) pendentes.delete(k);
  pendentes.set(state, { rede, verificador, quando: Date.now() });
  const o = OAUTH[rede];
  const q = new URLSearchParams({ redirect_uri: enderecoDeVolta(rede, porta), response_type: "code", scope: o.escopo, state });
  if (rede === "tiktok") {
    // TikTok usa client_key e o desafio do PKCE em hexadecimal
    q.set("client_key", app.client_id);
    q.set("code_challenge", createHash("sha256").update(verificador).digest("hex"));
    q.set("code_challenge_method", "S256");
  } else q.set("client_id", app.client_id);
  if (rede === "youtube") {
    q.set("code_challenge", b64url(createHash("sha256").update(verificador).digest()));
    q.set("code_challenge_method", "S256");
    q.set("access_type", "offline");
    q.set("prompt", "consent select_account");
  }
  return `${o.auth}?${q}`;
}

const formulario = (d: Record<string, string>) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(d).toString() });
async function pedirJson(url: string, init?: RequestInit): Promise<any> {
  const r = await fetch(url, init);
  const t = await r.text();
  let j: any;
  try { j = JSON.parse(t); } catch { j = { texto: t }; }
  // o TikTok responde error {code:"ok"} mesmo quando dá certo
  const erro = j.error && !(typeof j.error === "object" && j.error.code === "ok");
  if (!r.ok || erro) {
    const msg = (typeof j.error === "object" ? j.error.message : j.error) || j.error_description || j.error_message || j.texto?.slice(0, 300) || `erro ${r.status}`;
    throw new Error(`${new URL(url).host}: ${msg}`);
  }
  return j;
}
export { pedirJson };

/** Volta do login: troca o código pelo token e guarda a conta. */
export async function concluirLogin(state: string, codigo: string, porta: number, apps = lerApps()): Promise<Conta> {
  const p = pendentes.get(state);
  pendentes.delete(state);
  if (!p) throw new Error("login expirado ou de outro lugar: clique em Conectar de novo");
  const app = apps[p.rede]!;
  const volta = enderecoDeVolta(p.rede, porta);
  if (p.rede === "youtube") {
    const t = await pedirJson(OAUTH.youtube.token, formulario({ code: codigo, client_id: app.client_id, client_secret: app.client_secret, redirect_uri: volta, grant_type: "authorization_code", code_verifier: p.verificador }));
    const canal = (await pedirJson("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { authorization: `Bearer ${t.access_token}` } })).items?.[0];
    if (!canal) throw new Error("essa conta Google não tem canal no YouTube");
    return guardarConta({ rede: "youtube", nome: canal.snippet.title, usuario: canal.id, token: t.access_token, renovar: t.refresh_token, expira: Date.now() + t.expires_in * 1000 });
  }
  if (p.rede === "instagram") {
    const curto = await pedirJson(OAUTH.instagram.token, formulario({ client_id: app.client_id, client_secret: app.client_secret, grant_type: "authorization_code", redirect_uri: volta, code: codigo }));
    const longo = await pedirJson(`https://graph.instagram.com/access_token?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: app.client_secret, access_token: curto.access_token })}`);
    return contaInstagram(longo.access_token, longo.expires_in);
  }
  const t = await pedirJson(OAUTH.tiktok.token, formulario({ client_key: app.client_id, client_secret: app.client_secret, code: codigo, grant_type: "authorization_code", redirect_uri: volta, code_verifier: p.verificador }));
  return contaTiktok(t.access_token, t.refresh_token, t.expires_in);
}

async function contaInstagram(token: string, expiraS = 60 * 86400) {
  const eu = await pedirJson(`https://graph.instagram.com/v21.0/me?fields=user_id,username&access_token=${encodeURIComponent(token)}`);
  return guardarConta({ rede: "instagram", nome: `@${eu.username}`, usuario: String(eu.user_id ?? eu.id), token, expira: Date.now() + expiraS * 1000 });
}
async function contaTiktok(token: string, renovar?: string, expiraS = 86400) {
  const u = (await pedirJson("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", { headers: { authorization: `Bearer ${token}` } })).data.user;
  return guardarConta({ rede: "tiktok", nome: u.display_name, usuario: u.open_id, token, renovar, expira: Date.now() + expiraS * 1000 });
}

/** Token colado à mão (o painel do app da Meta ou do TikTok gera um): para quando o login pelo navegador não abre. */
export async function contaPorToken(rede: Rede, token: string): Promise<Conta> {
  const t = token.trim();
  if (!t) throw new Error("cole o token");
  if (rede === "instagram") return contaInstagram(t);
  if (rede === "tiktok") return contaTiktok(t);
  throw new Error("no YouTube, conecte pelo botão (login do Google)");
}

/** Token válido da conta (renova sozinho quando está para vencer). */
export async function tokenDe(c: Conta, apps = lerApps()): Promise<string> {
  const falta = c.expira - Date.now();
  if (c.rede === "instagram" && falta < 10 * 86400_000) {
    const j = await pedirJson(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(c.token)}`);
    return salvarToken(c, j.access_token, undefined, j.expires_in);
  }
  if (falta > 120_000) return c.token;
  if (!c.renovar) throw new Error(`o acesso à conta ${c.nome} venceu: conecte de novo`);
  const app = apps[c.rede];
  if (!app) throw new Error(`cadastre de novo o app do ${NOMES[c.rede]}`);
  const j = c.rede === "youtube"
    ? await pedirJson(OAUTH.youtube.token, formulario({ client_id: app.client_id, client_secret: app.client_secret, refresh_token: c.renovar, grant_type: "refresh_token" }))
    : await pedirJson(OAUTH.tiktok.token, formulario({ client_key: app.client_id, client_secret: app.client_secret, refresh_token: c.renovar, grant_type: "refresh_token" }));
  return salvarToken(c, j.access_token, j.refresh_token, j.expires_in);
}
function salvarToken(c: Conta, token: string, renovar: string | undefined, expiraS: number) {
  const cs = lerContas();
  const x = cs.find((y) => y.id === c.id);
  if (x) { x.token = token; if (renovar) x.renovar = renovar; x.expira = Date.now() + expiraS * 1000; gravarContas(cs); }
  return token;
}

export const NOMES: Record<Rede, string> = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok" };
