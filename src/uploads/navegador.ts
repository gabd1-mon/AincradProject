// Contas pelo navegador logado (sem app de desenvolvedor): cada conta tem um perfil próprio do Chrome (ou Edge) em
// .contas/navegador/<id>. A pessoa entra uma vez na janela normal do navegador (YouTube pela conta Google) e fecha;
// depois o AINCRAD abre o mesmo perfil e comanda a página pelo protocolo do DevTools (CDP), sem biblioteca extra.
// A senha nunca passa pelo AINCRAD: fica só no navegador, como em qualquer login.
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { NOMES, PASTA_CONTAS, guardarConta, lerContas, type Conta, type Rede } from "./contas.ts";

const NAVEGADORES = [
  process.env.SHARINGAN_NAVEGADOR,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].filter(Boolean) as string[];
export function navegador(): string {
  const n = NAVEGADORES.find(existsSync);
  if (!n) throw new Error("instale o Google Chrome (ou o Edge) para ligar as contas");
  return n;
}
export const pastaPerfil = (id: string) => join(PASTA_CONTAS(), "navegador", id);

export const ENTRAR: Record<Rede, string> = {
  youtube: "https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fstudio.youtube.com%2F",
  instagram: "https://www.instagram.com/accounts/login/",
  tiktok: "https://www.tiktok.com/login",
};
// cookie que só existe com a conta logada
const SESSAO: Record<Rede, { dominio: string; nome: string }> = {
  youtube: { dominio: "youtube.com", nome: "SAPISID" },
  instagram: { dominio: "instagram.com", nome: "sessionid" },
  tiktok: { dominio: "tiktok.com", nome: "sessionid" },
};
const BASE = ["--no-first-run", "--no-default-browser-check", "--disable-sync"];

// ---- login: janela normal do navegador (sem comando), a pessoa entra e fecha
interface Entrada { rede: Rede; perfil: string; estado: "aberto" | "conferindo" | "pronto" | "erro"; conta?: ReturnType<typeof publica>; erro?: string; proc?: ChildProcess }
const entradas = new Map<string, Entrada>();
const publica = (c: Conta) => ({ id: c.id, rede: c.rede, nome: c.nome, usuario: c.usuario });
const emUso = new Set<string>();

export function abrirLogin(rede: Rede, perfil = randomBytes(6).toString("hex")): string {
  if (emUso.has(perfil)) throw new Error("essa conta está aberta agora: espere terminar");
  const dir = pastaPerfil(perfil);
  mkdirSync(dir, { recursive: true });
  const proc = spawn(navegador(), [...BASE, `--user-data-dir=${dir}`, "--new-window", ENTRAR[rede]], { stdio: "ignore" });
  const e: Entrada = { rede, perfil, estado: "aberto", proc };
  emUso.add(perfil);
  entradas.set(perfil, e);
  proc.on("exit", () => {
    emUso.delete(perfil);
    e.estado = "conferindo";
    conferirConta(rede, perfil).then((c) => { e.conta = publica(c); e.estado = "pronto"; }, (x) => { e.erro = (x as Error).message; e.estado = "erro"; });
  });
  proc.on("error", (x) => { emUso.delete(perfil); e.erro = x.message; e.estado = "erro"; });
  return perfil;
}
/** "Pronto, já entrei": fecha a janela do login como o X da janela (o navegador grava o login antes de sair). */
export function fecharLogin(perfil: string) {
  const e = entradas.get(perfil);
  if (e?.estado !== "aberto" || !e.proc?.pid) return;
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(e.proc.pid)], { stdio: "ignore" });
  else e.proc.kill("SIGTERM");
}
export const estadoLogin = (perfil: string) => {
  const e = entradas.get(perfil);
  return e && { rede: e.rede, estado: e.estado, conta: e.conta, erro: e.erro };
};

/** Depois que a janela fecha: confere se entrou e quem é; guarda a conta (a mesma conta de novo troca o perfil). */
export async function conferirConta(rede: Rede, perfil: string): Promise<Conta> {
  const quem = await comNavegador(perfil, async (n) => {
    const s = SESSAO[rede];
    const ok = (await n.cookies()).some((c) => c.name === s.nome && c.domain.endsWith(s.dominio) && c.value);
    if (!ok) throw new Error(`não achei o login do ${NOMES[rede]}: entre na conta antes de fechar a janela`);
    return QUEM[rede](n);
  });
  const velha = lerContas().find((x) => x.rede === rede && x.usuario === quem.usuario);
  if (velha?.perfil && velha.perfil !== perfil) rmSync(pastaPerfil(velha.perfil), { recursive: true, force: true });
  return guardarConta({ rede, nome: quem.nome, usuario: quem.usuario, token: "", expira: 0, perfil });
}
export function apagarPerfil(c: Conta) {
  if (c.perfil && !emUso.has(c.perfil)) rmSync(pastaPerfil(c.perfil), { recursive: true, force: true });
}

const QUEM: Record<Rede, (n: Pagina) => Promise<{ nome: string; usuario: string }>> = {
  async youtube(n) {
    await n.ir("https://studio.youtube.com/");
    const id = await n.esperar<string>(`(location.pathname.match(/\\/channel\\/(UC[\\w-]+)/) || [])[1]`, 30_000, "o YouTube Studio não abriu o canal (a conta tem canal?)");
    const nome = await n.avaliar<string>(`fetch("https://www.youtube.com/channel/${id}").then(r => r.text()).then(t => (t.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || "").catch(() => "")`);
    return { usuario: id, nome: nome || `Canal ${id}` };
  },
  async instagram(n) {
    await n.ir("https://www.instagram.com/");
    const id = (await n.cookies()).find((c) => c.name === "ds_user_id")?.value ?? "";
    const nome = await n.esperar<string>(`document.querySelector('img[alt^="Foto do perfil de"]')?.alt.replace("Foto do perfil de ", "")`, 20_000).catch(() => "");
    return { usuario: id || randomBytes(4).toString("hex"), nome: nome ? `@${nome}` : `Instagram ${id}` };
  },
  async tiktok(n) {
    await n.ir("https://www.tiktok.com/");
    const j = await n.avaliar<any>(`fetch("/passport/web/account/info/", { credentials: "include" }).then(r => r.json()).then(j => j.data || {}).catch(() => ({}))`);
    const usuario = String(j.user_id_str ?? j.user_id ?? (await n.cookies()).find((c) => c.name === "uid_tt")?.value ?? randomBytes(4).toString("hex"));
    return { usuario, nome: j.username ? `@${j.username}` : j.screen_name || `TikTok ${usuario}` };
  },
};

// ---- comando pelo DevTools
export interface Pagina {
  ir(url: string): Promise<void>;
  avaliar<T = unknown>(js: string): Promise<T>;
  esperar<T = unknown>(js: string, ms?: number, erro?: string): Promise<T>;
  clicar(seletor: string, ms?: number): Promise<void>;
  escrever(seletor: string, texto: string): Promise<void>;
  arquivo(seletor: string, caminho: string, ms?: number): Promise<void>;
  cookies(): Promise<{ name: string; value: string; domain: string }[]>;
  /** Clique de mouse de verdade no elemento que o js devolve (telas em React ignoram o el.click()). */
  mouse(js: string, ms?: number): Promise<void>;
}

/** Abre o perfil da conta, entrega uma página para comandar e fecha no fim. `visivel` mostra a janela (envio). */
export async function comNavegador<T>(perfil: string, fazer: (p: Pagina) => Promise<T>, o: { visivel?: boolean } = {}): Promise<T> {
  if (emUso.has(perfil)) throw new Error("a janela dessa conta está aberta: feche e tente de novo");
  emUso.add(perfil);
  const dir = pastaPerfil(perfil);
  const porta = join(dir, "DevToolsActivePort");
  rmSync(porta, { force: true });
  const proc = spawn(navegador(), [...BASE, `--user-data-dir=${dir}`, "--remote-debugging-port=0", ...(o.visivel ? ["--window-size=1280,900"] : ["--headless=new", "--window-size=1366,900"]), "about:blank"], { stdio: "ignore" });
  let ws: WebSocket | null = null;
  try {
    const ate = Date.now() + 20_000;
    while (!existsSync(porta) || readFileSync(porta, "utf8").split("\n").length < 2) {
      if (Date.now() > ate || proc.exitCode !== null) throw new Error("o navegador não abriu");
      await dormir(200);
    }
    const [p, caminho] = readFileSync(porta, "utf8").split("\n").map((s) => s.trim());
    ws = new WebSocket(`ws://127.0.0.1:${p}${caminho}`);
    await new Promise((ok, erro) => { ws!.onopen = ok; ws!.onerror = () => erro(new Error("não conectei no navegador")); });
    const cdp = clienteCdp(ws);
    const { targetId } = await cdp("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp("Target.attachToTarget", { targetId, flatten: true });
    const s = (m: string, q: object = {}) => cdp(m, q, sessionId);
    await s("Page.enable");
    await s("DOM.enable");
    const avaliar = async <T>(js: string): Promise<T> => {
      const r = await s("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split("\n")[0] ?? "erro na página");
      return r.result.value as T;
    };
    const esperar = async <T>(js: string, ms = 30_000, erro?: string): Promise<T> => {
      const ate = Date.now() + ms;
      for (;;) {
        const v = await avaliar<T>(js).catch(() => undefined);
        if (v) return v;
        if (Date.now() > ate) throw new Error(erro ?? `a página não respondeu (${js.slice(0, 60)})`);
        await dormir(500);
      }
    };
    const q = (sel: string) => `document.querySelector(${JSON.stringify(sel)})`;
    const pagina: Pagina = {
      async ir(url) {
        await s("Page.navigate", { url });
        await esperar(`document.readyState === "complete"`, 45_000, `não abriu ${url}`);
      },
      avaliar,
      esperar,
      async clicar(sel, ms = 30_000) {
        await esperar(`(() => { const e = ${q(sel)}; if (!e || e.disabled || e.getAttribute("aria-disabled") === "true") return false; e.scrollIntoView({ block: "center" }); e.click(); return true; })()`, ms, `não achei o botão ${sel}`);
      },
      async escrever(sel, texto) {
        await esperar(`(() => { const e = ${q(sel)}; if (!e) return false; e.focus(); document.execCommand("selectAll"); return true; })()`, 30_000, `não achei o campo ${sel}`);
        await s("Input.insertText", { text: texto });
      },
      async arquivo(sel, caminho, ms = 30_000) {
        await esperar(`!!${q(sel)}`, ms, `não achei onde soltar o arquivo (${sel})`);
        const r = await s("Runtime.evaluate", { expression: q(sel) });
        await s("DOM.setFileInputFiles", { files: [caminho], objectId: r.result.objectId });
      },
      async cookies() { return (await cdp("Storage.getCookies")).cookies; },
      async mouse(js, ms = 30_000) {
        const [x, y] = await esperar<[number, number]>(`(() => { const e = (${js}); if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; })()`, ms, `não achei ${js.slice(0, 80)}`);
        for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await s("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
      },
    };
    return await fazer(pagina);
  } finally {
    try { ws?.send(JSON.stringify({ id: 1e9, method: "Browser.close" })); } catch {}
    await dormir(1500);
    if (proc.exitCode === null) proc.kill();
    ws?.close();
    emUso.delete(perfil);
  }
}

function clienteCdp(ws: WebSocket) {
  let n = 0;
  const espera = new Map<number, { ok: (v: any) => void; erro: (e: Error) => void }>();
  ws.onmessage = (m) => {
    const j = JSON.parse(String(m.data));
    const w = j.id !== undefined && espera.get(j.id);
    if (!w) return;
    espera.delete(j.id);
    if (j.error) w.erro(new Error(j.error.message)); else w.ok(j.result);
  };
  ws.onclose = () => { for (const w of espera.values()) w.erro(new Error("o navegador fechou")); espera.clear(); };
  return (method: string, params: object = {}, sessionId?: string): Promise<any> => new Promise((ok, erro) => {
    const id = ++n;
    espera.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
