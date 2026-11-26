// Ponto único de chamada à IA. Padrão: o HERMES (`hermes chat`), com a IA escolhida no Hermes, sem abrir o Claude
// Code. Alternativa: sharingan.json {"ia": "claude-code"} usa `claude -p` (assinatura do Claude). Cada chamada é
// isolada (sem histórico) e mede os tokens.
import { spawn, spawnSync } from "node:child_process";
import { RAIZ_APP, lerConfig, type Config } from "../config.ts";
import { appendFileSync, closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { homedir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";

export interface Uso { entrada: number; saida: number; cache_lido: number; cache_criado: number; custo_usd: number; segundos: number; /** "hermes": sem custo em US$, conta pelos tokens */ ia?: string }
export interface Resposta { texto: string; uso: Uso }
export interface Pedido {
  ponto: string; regras: string; tarefa: string; ler?: string[]; modelo?: string; /** não usa a resposta guardada */ novo?: boolean;
  /** imagem que a IA precisa VER (ex.: folha com as miniaturas dos modelos 3D candidatos) */
  imagem?: string;
  /** modo agente (estilos de cinema): trabalha dentro de `pasta` lendo, editando e rodando os comandos liberados */
  agente?: { pasta: string; extras?: string[]; comandos: string[] };
}
export type Chamador = (p: Pedido) => Promise<Resposta>;

/** Etapas da IA na plataforma (aba IA): cada uma tem o seu modelo. */
export const ETAPAS_IA = {
  planejar: { nome: "Planejar", descricao: "Plano de cenas, briefing, pedidos, roteiros e textos." },
  fazer: { nome: "Fazer o vídeo", descricao: "Estilo de cinema, revisão das cenas e escolha dos modelos 3D." },
} as const;
export type Etapa = keyof typeof ETAPAS_IA;
export const MODELOS_IA: Record<string, string> = { "claude-opus-5-5": "Opus 5.5", "claude-sonnet-5-5": "Sonnet 5.5", "claude-haiku-5-5": "Haiku 5.5" };

/** Em que etapa cai cada ponto de chamada. O que não é do fazer é do planejar. */
export function etapaDo(ponto: string): Etapa {
  return ponto === "estilo" || ponto === "revisao" || ponto === "elenco" || ponto.startsWith("elenco_") ? "fazer" : "planejar";
}

/** Modelo escolhido na aba IA para a etapa; undefined = automático (o padrão de cada chamada). */
export function modeloDaEtapa(etapa: Etapa, cfg: Config = lerConfig()): string | undefined {
  const m = cfg.modelos?.[etapa];
  return m && m in MODELOS_IA ? m : undefined;
}

/** Modelo da última resposta do chat num pedaço de conversa (.jsonl do Claude Code). Subagente não conta. */
export function modeloNaConversa(texto: string): string | undefined {
  const linhas = texto.split(/\r?\n/);
  for (let i = linhas.length - 1; i >= 0; i--) {
    if (!linhas[i].includes('"assistant"')) continue;
    try {
      const j = JSON.parse(linhas[i]);
      const m = j.message?.model;
      if (j.type === "assistant" && !j.isSidechain && typeof m === "string" && m.startsWith("claude-")) return m;
    } catch { /* linha cortada no começo do pedaço */ }
  }
  return undefined;
}

/** Modelo escolhido no chat do Claude: o da última resposta da conversa mais recente (~/.claude/projects). As
 * chamadas do AINCRAD não gravam conversa (--no-session-persistence), então não contam. Lê de novo a cada 30 s. */
const chatCache = new Map<string, { em: number; modelo?: string }>();
export function modeloDoChat(pasta = join(homedir(), ".claude", "projects")): string | undefined {
  const c = chatCache.get(pasta);
  if (c && Date.now() - c.em < 30_000) return c.modelo;
  let modelo: string | undefined;
  try {
    let novo = { arq: "", em: 0 };
    for (const p of readdirSync(pasta)) {
      let nomes: string[];
      try { nomes = readdirSync(join(pasta, p)); } catch { continue; }
      for (const n of nomes) {
        if (!n.endsWith(".jsonl")) continue;
        const em = statSync(join(pasta, p, n)).mtimeMs;
        if (em > novo.em) novo = { arq: join(pasta, p, n), em };
      }
    }
    if (novo.arq) {
      // só o fim da conversa (a última resposta está lá)
      const fd = openSync(novo.arq, "r");
      const tam = fstatSync(fd).size, ler = Math.min(tam, 1 << 20), buf = Buffer.alloc(ler);
      readSync(fd, buf, 0, ler, tam - ler);
      closeSync(fd);
      modelo = modeloNaConversa(buf.toString("utf8"));
    }
  } catch { modelo = undefined; }
  chatCache.set(pasta, { em: Date.now(), modelo });
  return modelo;
}

/** Modelo deste pedido: o da etapa, se a pessoa fixou na aba IA; senão o do chat; senão o que a chamada pediu. */
// o modelo que cada agente pede (Opus no roteiro, Sonnet/Haiku no mecânico) vence o do chat: é a economia de tokens
const modeloDoPedido = (p: Pedido) => (p.ponto === "cortes-escolher" && process.env.SHARINGAN_MODELO_ROTEIRO) || process.env.SHARINGAN_MODELO_TUDO || modeloDaEtapa(etapaDo(p.ponto)) || p.modelo || modeloEscolhidoNoChat();
/** Apelido do agente → id completo (o Hermes não entende o apelido). */
export const ID_MODELO: Record<string, string> = { haiku: "claude-haiku-5-5", sonnet: "claude-sonnet-5-5", opus: "claude-opus-5-5" };

/** CLAUDE_BIN, depois o que estiver no PATH, depois a cópia mais nova do app desktop. */
export function acharClaude(): string {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN;
  const base = join(process.env.LOCALAPPDATA ?? "", "Claude-Data");
  if (existsSync(base)) {
    const achados: string[] = [];
    for (const d of readdirSync(base)) {
      const v = join(base, d, "claude-code");
      if (!existsSync(v)) continue;
      for (const n of readdirSync(v)) for (const h of readdirSync(join(v, n))) if (existsSync(join(v, n, h, "claude.exe"))) achados.push(join(v, n, h, "claude.exe"));
    }
    if (achados.length) return achados.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop()!;
  }
  return "claude";
}

export function lerUso(j: any): Uso {
  const u = j.usage ?? {};
  return { entrada: u.input_tokens ?? 0, saida: u.output_tokens ?? 0, cache_lido: u.cache_read_input_tokens ?? 0, cache_criado: u.cache_creation_input_tokens ?? 0, custo_usd: j.total_cost_usd ?? 0, segundos: (j.duration_ms ?? 0) / 1000 };
}

// ---- mesmo Claude do chat: a conta e o modelo vêm da conversa aberta no app do Claude. O AINCRAD guarda um login
// por conta (o próprio `claude` guarda o login na pasta; o AINCRAD não lê senha nem token) e troca sozinho.
export interface ChatDoApp { conta: string; modelo?: string }

/** Conversa com atividade mais recente no app (Claude-Data/<app>/claude-code-sessions/<conta>/<org>/local_*.json):
 * a pasta é a conta aberta no chat e o arquivo traz o modelo escolhido. Sem o app (Claude Code no terminal): undefined. */
const appCache = new Map<string, { em: number; chat?: ChatDoApp }>();
export function chatDoApp(base = join(process.env.LOCALAPPDATA ?? "", "Claude-Data")): ChatDoApp | undefined {
  const c = appCache.get(base);
  if (c && Date.now() - c.em < 10_000) return c.chat;
  let chat: ChatDoApp | undefined;
  try {
    const lista = (d: string) => { try { return readdirSync(d); } catch { return []; } };
    let novo = { arq: "", conta: "", em: 0 };
    for (const app of lista(base)) {
      const s = join(base, app, "claude-code-sessions");
      for (const conta of lista(s)) for (const org of lista(join(s, conta))) for (const n of lista(join(s, conta, org))) {
        if (!/^local_.*\.json$/.test(n)) continue;
        const em = statSync(join(s, conta, org, n)).mtimeMs;
        if (em > novo.em) novo = { arq: join(s, conta, org, n), conta, em };
      }
    }
    if (novo.arq) {
      const m = String(JSON.parse(readFileSync(novo.arq, "utf8")).model ?? "").replace(/\[.*\]$/, "");
      chat = { conta: novo.conta, modelo: m.startsWith("claude-") ? m : undefined };
    }
  } catch { chat = undefined; }
  appCache.set(base, { em: Date.now(), chat });
  return chat;
}

/** Modelo escolhido no chat: o da conversa aberta no app; senão o da última resposta gravada (Claude Code no terminal). */
export const modeloEscolhidoNoChat = () => chatDoApp()?.modelo ?? modeloDoChat();

export interface Login { conta: string; email: string }
/** Conta logada numa pasta do `claude` (padrão: o login da máquina). */
export function loginEm(dir = process.env.CLAUDE_CONFIG_DIR ?? homedir()): Login | undefined {
  try {
    const a = JSON.parse(readFileSync(join(dir, ".claude.json"), "utf8")).oauthAccount;
    return a?.accountUuid ? { conta: String(a.accountUuid), email: String(a.emailAddress ?? "").toLowerCase() } : undefined;
  } catch { return undefined; }
}

export const PASTA_LOGINS = join(RAIZ_APP, ".contas", "claude");
const ARQ_USO = join(PASTA_LOGINS, "uso.json");

/** Conta conectada: o login da máquina (dir "") ou um login guardado pelo AINCRAD (uma pasta por login). */
export interface ContaClaude extends Login { dir: string }

/** Contas conectadas. A pasta é achada pela conta logada nela, não pelo nome; conta repetida vale uma vez (a da
 * máquina primeiro, depois a pasta com o login mais novo). */
export function contasConectadas(padrao = loginEm(), base = PASTA_LOGINS): ContaClaude[] {
  const lista: (ContaClaude & { em: number })[] = padrao ? [{ ...padrao, dir: "", em: Infinity }] : [];
  let nomes: string[] = [];
  try { nomes = readdirSync(base); } catch { /* nenhuma ainda */ }
  for (const n of nomes) {
    const dir = join(base, n);
    const l = loginEm(dir);
    if (!l) continue;
    const em = statSync(join(dir, ".claude.json")).mtimeMs;
    const i = lista.findIndex((x) => x.conta === l.conta);
    if (i < 0) lista.push({ ...l, dir, em });
    else if (lista[i].em < em) lista[i] = { ...l, dir, em };
  }
  return lista.map(({ em: _em, ...c }) => c);
}

/** Login da conta: "" = o da máquina (ou nenhuma conta pedida: Claude Code no terminal); pasta = login guardado;
 * undefined = essa conta não está conectada. */
export function loginDaConta(conta: string | undefined, contas = contasConectadas()): string | undefined {
  if (!conta) return "";
  return contas.find((c) => c.conta === conta)?.dir;
}

/** Conta que a plataforma usa: a escolhida na aba IA ou, no padrão ("chat"), a aberta no chat. */
export function contaEscolhida(cfg: Config = lerConfig()): string | undefined {
  const e = cfg.conta_claude;
  return typeof e === "string" && e && e !== "chat" ? e : chatDoApp()?.conta;
}

/** E-mail de uma conta, quando dá para saber. */
export function emailDaConta(conta: string | undefined, contas = contasConectadas()): string | undefined {
  if (!conta) return loginEm()?.email;
  return contas.find((c) => c.conta === conta)?.email || (process.env.CLAUDE_CODE_ACCOUNT_UUID === conta ? process.env.CLAUDE_CODE_USER_EMAIL?.toLowerCase() : undefined);
}

// ---- uso do plano: o Claude manda junto de cada resposta quanto da semana e das 5 horas a conta já usou
export interface Janela { pct: number; volta?: number }
export interface UsoConta { em: string; status?: string; tipo?: string; semana?: Janela; cinco_horas?: Janela }

/** Evento rate_limit_event (stream-json) → uso da semana e das 5 horas, em %, e quando volta (segundos Unix). */
export function lerLimite(info: any): UsoConta {
  const w = info?.unifiedWindows ?? {};
  const janela = (x: any): Janela | undefined => (typeof x?.utilization === "number" ? { pct: Math.round(x.utilization * 100), volta: x.resetsAt ?? undefined } : undefined);
  const so = janela(info);
  return {
    em: new Date().toISOString(), status: info?.status, tipo: info?.rateLimitType,
    semana: janela(w.seven_day) ?? (info?.rateLimitType === "seven_day" ? so : undefined),
    cinco_horas: janela(w.five_hour) ?? (info?.rateLimitType === "five_hour" ? so : undefined),
  };
}

export function lerUsos(arq = ARQ_USO): Record<string, UsoConta> {
  try { return JSON.parse(readFileSync(arq, "utf8")); } catch { return {}; }
}
export function guardarUsoConta(conta: string, uso: UsoConta, arq = ARQ_USO): void {
  const todos = lerUsos(arq);
  todos[conta] = uso;
  mkdirSync(join(arq, ".."), { recursive: true });
  writeFileSync(arq, JSON.stringify(todos, null, 1));
}

/** Saída stream-json do `claude -p`: o resultado final e o último aviso de uso do plano. */
export function lerSaidaClaude(saida: string): { resultado?: any; limite?: UsoConta } {
  let resultado: any, limite: UsoConta | undefined;
  for (const l of saida.split(/\r?\n/)) {
    if (!l.startsWith("{")) continue;
    let j: any;
    try { j = JSON.parse(l); } catch { continue; }
    if (j.type === "result") resultado = j;
    else if (j.type === "rate_limit_event") limite = lerLimite(j.rate_limit_info);
  }
  return { resultado, limite };
}

const quando = (s?: number) => (s ? new Date(s * 1000).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");

/** Roda o `claude -p` com o login da pasta (stream-json: traz o uso do plano junto). */
function rodarClaude(args: string[], entrada: string, dir: string, cwd?: string) {
  return new Promise<{ resultado?: any; limite?: UsoConta; code: number | null; saida: string }>((ok, erro) => {
    const c = spawn(acharClaude(), ["-p", "--output-format", "stream-json", "--verbose", ...args], { stdio: ["pipe", "pipe", "pipe"], shell: false, cwd, windowsHide: true, env: dir ? { ...process.env, CLAUDE_CONFIG_DIR: dir } : process.env });
    let out = "", err = "";
    c.stdout.on("data", (d) => (out += d));
    c.stderr.on("data", (d) => (err += d));
    c.on("error", erro);
    c.on("close", (code) => ok({ ...lerSaidaClaude(out), code, saida: (err || out).slice(-400) }));
    c.stdin.end(entrada);
  });
}

/** Atualiza o uso de uma conta com uma pergunta mínima ao Haiku (conta no limite não gasta nada). */
export async function medirUsoConta(c: ContaClaude): Promise<UsoConta | undefined> {
  const r = await rodarClaude(["--model", "claude-haiku-5-5", "--system-prompt", "Responda só: ok", "--no-session-persistence", "--disable-slash-commands", "--strict-mcp-config", "--setting-sources", "", "--tools", ""], "ok", c.dir);
  if (r.limite) guardarUsoConta(c.conta, r.limite);
  return r.limite;
}

export const chamarClaudeCode: Chamador = async (p) => {
  // conta: a escolhida na aba IA ou a aberta no chat; não conectada = não chama (nada é gasto)
  const conta = contaEscolhida();
  const dir = loginDaConta(conta);
  const email = emailDaConta(conta);
  if (dir === undefined) throw new Error(`A conta${email ? ` ${email}` : " aberta no chat"} ainda não está conectada no AINCRAD. Na aba IA, clique em "Entrar" ou escolha outra conta conectada. Nada foi gasto.`);
  const args = ["--system-prompt", p.regras, "--model", modeloDoPedido(p) ?? "sonnet", "--no-session-persistence", "--disable-slash-commands", "--strict-mcp-config", "--setting-sources", "", "--permission-mode", "dontAsk"];
  if (p.agente) {
    // agente: lê, edita e roda só os comandos liberados (render de quadros, Python do som), dentro da pasta do estilo
    args.push("--tools", "Read,Edit,Write,Glob,Grep,Bash", "--allowedTools", "Read", "Edit", "Write", "Glob", "Grep", ...p.agente.comandos.map((c) => `Bash(${c}:*)`));
    for (const d of [p.agente.pasta, ...(p.agente.extras ?? [])]) args.push("--add-dir", d);
  } else args.push("--tools", p.ler?.length ? "Read" : "");
  for (const d of p.ler ?? []) args.push("--add-dir", d);
  const r = await rodarClaude(args, p.tarefa, dir, p.agente?.pasta);
  const quem = dir ? loginEm(dir) : loginEm();
  if (r.limite && quem) guardarUsoConta(quem.conta, r.limite);
  if (!r.resultado) throw new Error(`claude saiu com ${r.code}: ${r.saida}`);
  if (r.resultado.is_error) {
    const l = r.limite;
    if (l?.status === "rejected") {
      const volta = l.tipo === "five_hour" ? l.cinco_horas?.volta : l.semana?.volta;
      throw new Error(`A conta ${quem?.email ?? email ?? ""} chegou no limite do plano${volta ? ` (volta ${quando(volta)})` : ""}. Na aba IA, escolha outra conta conectada.`);
    }
    throw new Error(`claude (${quem?.email ?? email ?? "sem conta"}): ${r.resultado.result}`);
  }
  return { texto: String(r.resultado.result ?? ""), uso: lerUso(r.resultado) };
};

// ---- Hermes: `hermes chat --query-file -` (texto pela entrada padrão, sem limite de tamanho da linha de comando),
// saída em stream-json (o evento "result" traz o texto e os tokens). --ignore-rules: sem memória, skills nem AGENTS.md
// (contexto curto e limpo); --source tool: não aparece na lista de conversas do Hermes.
type ConfigIA = { ia?: "hermes" | "claude-code" | { modelo?: string; provedor?: string; raciocinio?: string } };
const iaConfig = () => (lerConfig() as ConfigIA).ia;
export const usaHermes = () => iaConfig() !== "claude-code";
export const acharHermes = () => process.env.HERMES_BIN || (process.platform === "win32" ? "hermes.exe" : "hermes");

export function argsHermes(p: Pedido, ia = iaConfig(), cfg: Config = lerConfig()): string[] {
  // ferramentas: só leitura de arquivo quando o pedido manda ler pastas; agente edita e roda comandos na pasta dele;
  // sem nada a ler, o conjunto mínimo (o Hermes não aceita nenhum)
  // imagem para VER: ferramenta de visão (o `hermes chat` por linha de comando não aceita --image)
  const ferramentas = p.agente ? "file,terminal" : [p.ler?.length ? "file" : "", p.imagem ? "vision" : ""].filter(Boolean).join(",") || "todo";
  const args = ["chat", "--query-file", "-", "--format", "stream-json", "--ignore-rules", "--source", "tool", "-t", ferramentas];
  // o modelo da etapa (aba IA) vence o do sharingan.json; o Hermes recebe o id completo, não o apelido.
  // Teste de qualidade x custo: SHARINGAN_MODELO_ROTEIRO vale só para o roteirista (escolher os momentos) e
  // SHARINGAN_MODELO_TUDO para todo o resto (ex.: roteiro no Opus e o resto no Sonnet).
  const teste = (p.ponto === "cortes-escolher" && process.env.SHARINGAN_MODELO_ROTEIRO) || process.env.SHARINGAN_MODELO_TUDO;
  const fixado = teste || modeloDaEtapa(etapaDo(p.ponto), cfg);
  if (fixado) args.push("-m", fixado);
  // sem modelo fixado na aba IA: o modelo que o agente pediu (Anthropic), senão o do sharingan.json
  const doAgente = !fixado && p.modelo && (typeof ia !== "object" || !ia.provedor || ia.provedor === "anthropic") ? ID_MODELO[p.modelo] ?? p.modelo : undefined;
  if (doAgente) args.push("-m", doAgente);
  if (typeof ia === "object") {
    if (ia.modelo && !fixado && !doAgente) args.push("-m", ia.modelo);
    if (ia.provedor) args.push("--provider", ia.provedor);
    if (ia.raciocinio) args.push("--reasoning", ia.raciocinio);
  }
  if (p.agente) args.push("--in", p.agente.pasta);
  return args;
}

export function textoHermes(p: Pedido): string {
  const partes = [`# Regras (siga sempre)\n\n${p.regras}`];
  if (p.ler?.length) partes.push(`# Arquivos\n\nVocê pode LER (só ler, nunca alterar) arquivos destas pastas:\n${p.ler.map((d) => `- ${d}`).join("\n")}`);
  if (p.agente) partes.push(`# Modo de trabalho\n\nTrabalhe dentro da pasta ${p.agente.pasta}${p.agente.extras?.length ? ` (pode ler também: ${p.agente.extras.join(", ")})` : ""}. Pode ler, editar e criar arquivos ali. No terminal, rode SÓ estes comandos: ${p.agente.comandos.join(", ")}.`);
  if (p.imagem) partes.push(`# Imagem\n\nOlhe a imagem ${p.imagem} com a ferramenta de visão (vision_analyze) antes de responder: ela faz parte da tarefa.`);
  partes.push(`# Tarefa\n\n${p.tarefa}`);
  return partes.join("\n\n");
}

/** Lê a saída stream-json do `hermes chat`: o último evento "result". */
export function lerResultadoHermes(saida: string): Resposta {
  const r = saida.split(/\r?\n/).filter((l) => l.startsWith("{")).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((j) => j?.type === "result").pop();
  if (!r) throw new Error(`hermes não devolveu resposta: ${saida.slice(-400)}`);
  if (r.error || r.exit_code) throw new Error(`hermes: ${r.error ?? `saiu com ${r.exit_code}`}`);
  const t = r.tokens ?? {};
  return { texto: String(r.text ?? ""), uso: { entrada: t.input ?? 0, saida: t.output ?? 0, cache_lido: t.cache_read ?? 0, cache_criado: t.cache_write ?? 0, custo_usd: 0, segundos: (r.duration_ms ?? 0) / 1000, ia: "hermes" } };
}

/** Trava de gasto (pedido do Paulo): sharingan.json "trava_semanal" (padrão 67) = % do limite SEMANAL da conta
 * Anthropic (`hermes usage`). Passou disso, a IA não é chamada. Lê de novo a cada 5 min. */
let usoCache: { em: number; pct: number | null } | null = null;
export function usoSemanal(): number | null {
  if (usoCache && Date.now() - usoCache.em < 300_000) return usoCache.pct;
  let pct: number | null = null;
  try {
    const r = spawnSync(acharHermes(), ["usage", "--provider", "anthropic", "--json"], { encoding: "utf8", windowsHide: true, timeout: 60_000 });
    const j = JSON.parse(String(r.stdout).slice(String(r.stdout).indexOf("{")));
    const w = (j.windows ?? []).find((x: { label?: string }) => /week/i.test(x.label ?? ""));
    pct = typeof w?.used_percent === "number" ? w.used_percent : null;
  } catch { pct = null; }
  usoCache = { em: Date.now(), pct };
  return pct;
}
export function conferirTrava(limite = Number((lerConfig() as { trava_semanal?: number }).trava_semanal ?? 67)): void {
  const pct = usoSemanal();
  if (pct !== null && pct >= limite) throw new Error(`TRAVA DE GASTO: a conta já usou ${pct}% do limite semanal (trava em ${limite}%). Nada foi chamado.`);
}

/** Quanto tempo o Hermes pode ficar sem mandar nada antes de a chamada ser fechada (SHARINGAN_SILENCIO_IA_MIN). */
export const SILENCIO_HERMES = Number(process.env.SHARINGAN_SILENCIO_IA_MIN ?? 8) * 60_000;
export const chamarHermes: Chamador = (p) =>
  new Promise((ok, erro) => {
    try { conferirTrava(); } catch (e) { return erro(e); }
    const c = spawn(acharHermes(), argsHermes(p), { stdio: ["pipe", "pipe", "pipe"], shell: false, cwd: p.agente?.pasta, env: { ...process.env, PYTHONIOENCODING: "utf-8" }, windowsHide: true });
    let out = "", err = "", parado = false;
    // o Hermes às vezes fica esperando uma resposta que não vem: sem mandar nada por SILENCIO_HERMES, fecha e avisa
    // (antes ficava esperando para sempre e o vídeo nunca saía)
    let vigia: ReturnType<typeof setTimeout>;
    const vigiar = () => {
      clearTimeout(vigia);
      vigia = setTimeout(() => {
        parado = true;
        if (process.platform === "win32" && c.pid) spawn("taskkill", ["/PID", String(c.pid), "/T", "/F"], { windowsHide: true });
        else c.kill("SIGKILL");
      }, SILENCIO_HERMES);
    };
    vigiar();
    c.stdout.on("data", (d) => { out += d; vigiar(); });
    c.stderr.on("data", (d) => { err += d; vigiar(); });
    c.on("error", (e) => { clearTimeout(vigia); erro(new Error(`não consegui abrir o Hermes (${acharHermes()}): ${e.message}`)); });
    c.on("close", () => {
      clearTimeout(vigia);
      if (parado) return erro(new Error(`o Hermes ficou ${Math.round(SILENCIO_HERMES / 60000)} min sem responder (a conta pode ter chegado no limite ou a internet caiu). Rode de novo; se repetir, troque a IA na aba IA.`));
      try { ok(lerResultadoHermes(out)); } catch (e) { erro(new Error(`${(e as Error).message}${err.trim() ? `\n${err.trim().slice(-400)}` : ""}`)); }
    });
    c.stdin.end(textoHermes(p));
  });

// ---- IA local (Ollama, no PC): escolhida na aba IA (conta_claude = "local"), vale para o AINCRAD inteiro e não gasta
// crédito. Texto: "modelo_local" (qwen2.5:7b); código e agente: "modelo_local_codigo" (qwen2.5-coder:7b); imagem:
// "modelo_local_visao" (qwen2.5vl:3b). Todos cabem numa placa de 6 GB.
export const OLLAMA = process.env.OLLAMA_HOST || "http://localhost:11434";
export const modeloLocal = (cfg: Config = lerConfig()) => String(cfg.modelo_local ?? "qwen2.5:7b");
/** Passos que escrevem código (cenas do Caderno de Lendas): modelo de programação, "modelo_local_codigo". */
export const modeloLocalCodigo = (cfg: Config = lerConfig()) => String(cfg.modelo_local_codigo ?? "qwen2.5-coder:7b");
export const usaLocal = (cfg: Config = lerConfig()) => cfg.conta_claude === "local" || process.env.SHARINGAN_IA === "local";

/** O Ollama está aberto e com os modelos (texto, código, imagem) baixados? (aba IA) */
export async function estadoLocal(baixar: typeof fetch = fetch): Promise<{ modelo: string; aberto: boolean; baixado: boolean; faltando: string[] }> {
  const modelo = modeloLocal(), todos = [modelo, modeloLocalCodigo(), modeloLocalVisao()];
  try {
    const r = await baixar(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(2000) });
    const nomes: string[] = ((await r.json()).models ?? []).map((m: { name: string }) => m.name);
    const faltando = todos.filter((t) => !nomes.some((n) => n === t || n === `${t}:latest`));
    return { modelo, aberto: true, baixado: !faltando.length, faltando };
  } catch {
    return { modelo, aberto: false, baixado: false, faltando: todos };
  }
}

export const modeloLocalVisao = (cfg: Config = lerConfig()) => String(cfg.modelo_local_visao ?? "qwen2.5vl:3b");

const IMAGEM = /\.(jpe?g|png)$/i;
/** O que vai junto do pedido: a imagem pedida (ou, sem ela, as imagens das pastas de `ler`, até 12) e os textos curtos das pastas. */
export function anexosLocal(p: Pedido): { imagens: string[]; texto: string } {
  const imagens = p.imagem && IMAGEM.test(p.imagem) && existsSync(p.imagem) ? [p.imagem] : [];
  let texto = "";
  for (const d of p.ler ?? []) for (const f of existsSync(d) ? readdirSync(d).sort() : []) {
    const a = join(d, f);
    if (!statSync(a).isFile()) continue;
    if (IMAGEM.test(f)) { if (!p.imagem && imagens.length < 12) imagens.push(a); }
    else if (/\.(md|txt|json|tsv|csv)$/i.test(f) && statSync(a).size < 20_000 && texto.length < 60_000) texto += `\n\n## ${f}\n${readFileSync(a, "utf8")}`;
  }
  return { imagens, texto };
}

type MsgLocal = { role: string; content: string; images?: string[]; tool_calls?: { function: { name: string; arguments: Record<string, unknown> } }[]; tool_name?: string };
const usoLocal = (j: { prompt_eval_count?: number; eval_count?: number }, inicio: number): Uso => ({ entrada: j.prompt_eval_count ?? 0, saida: j.eval_count ?? 0, cache_lido: 0, cache_criado: 0, custo_usd: 0, segundos: (Date.now() - inicio) / 1000, ia: "local" });

/** POST sem prazo: o fetch do Node desiste em 5 min sem resposta, e escrever as cenas inteiras no PC leva mais. */
export const fetchSemPrazo = ((url: string, init: RequestInit) => new Promise((ok, erro) => {
  const req = httpRequest(url, { method: init.method ?? "GET", headers: { "content-type": "application/json" } }, (res) => {
    let s = "";
    res.setEncoding("utf8");
    res.on("data", (d) => (s += d));
    res.on("end", () => ok({ ok: (res.statusCode ?? 500) < 400, status: res.statusCode, json: async () => JSON.parse(s) }));
  });
  req.on("error", erro);
  req.end(init.body as string | undefined);
})) as unknown as typeof fetch;

async function conversaLocal(baixar: typeof fetch, modelo: string, messages: MsgLocal[], tools?: unknown[]) {
  const r = await baixar(`${OLLAMA}/api/chat`, { method: "POST", body: JSON.stringify({ model: modelo, stream: false, messages, ...(tools ? { tools } : {}), options: { num_ctx: 32768, num_predict: 12000, temperature: 0.3 } }) }).catch(() => null);
  if (!r) throw new Error(`a IA local não respondeu em ${OLLAMA}. Abra o Ollama (ollama.com) e rode: ollama pull ${modelo}`);
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(`IA local (${modelo}): ${j.error ?? r.status}${/not found/i.test(j.error ?? "") ? `. Rode: ollama pull ${modelo}` : ""}`);
  return j as { message?: MsgLocal; prompt_eval_count?: number; eval_count?: number };
}

const FERRAMENTAS_LOCAL = [
  ["ler", "Lê um arquivo de texto (caminho relativo à pasta de trabalho ou absoluto).", { caminho: "string" }],
  ["escrever", "Grava um arquivo de texto inteiro (cria ou troca) dentro da pasta de trabalho.", { caminho: "string", conteudo: "string" }],
  ["listar", "Lista os arquivos de uma pasta.", { pasta: "string" }],
  ["rodar", "Roda um comando no terminal, dentro da pasta de trabalho (só os comandos liberados).", { comando: "string" }],
].map(([name, description, props]) => ({ type: "function", function: { name, description, parameters: { type: "object", properties: Object.fromEntries(Object.keys(props as object).map((k) => [k, { type: "string" }])), required: Object.keys(props as object) } } }));

/** Uma ferramenta do agente local, presa na pasta do estilo (ler também nas extras; rodar só os comandos liberados). */
export function ferramentaLocal(ag: NonNullable<Pedido["agente"]>, nome: string, a: Record<string, unknown>): string {
  const raiz = resolve(ag.pasta), leitura = [raiz, ...(ag.extras ?? []).map((x) => resolve(x))];
  const dentro = (c: unknown, bases: string[]) => { const x = resolve(raiz, String(c ?? ".")); return bases.some((b) => x === b || x.startsWith(b + sep)) ? x : null; };
  try {
    if (nome === "ler") { const x = dentro(a.caminho, leitura); return !x ? "fora da pasta liberada" : existsSync(x) ? readFileSync(x, "utf8").slice(0, 15_000) : "arquivo não existe"; }
    if (nome === "listar") { const x = dentro(a.pasta, leitura); return !x ? "fora da pasta liberada" : existsSync(x) ? readdirSync(x).join("\n") : "pasta não existe"; }
    if (nome === "escrever") {
      const x = dentro(a.caminho, [raiz]);
      if (!x) return "só pode escrever dentro da pasta de trabalho";
      mkdirSync(dirname(x), { recursive: true });
      writeFileSync(x, String(a.conteudo ?? ""));
      return "gravado";
    }
    if (nome === "rodar") {
      const cmd = String(a.comando ?? "");
      const fora = cmd.split(/&&|\|\||;|\|/).map((s) => s.trim().split(/\s+/)[0]).find((c) => c && !ag.comandos.includes(c));
      if (fora) return `comando não liberado: ${fora} (liberados: ${ag.comandos.join(", ")})`;
      const r = spawnSync(cmd, { cwd: raiz, shell: true, encoding: "utf8", timeout: 300_000, windowsHide: true });
      return `saída ${r.status}\n${`${r.stdout ?? ""}${r.stderr ?? ""}`.slice(-4000)}`;
    }
    return `ferramenta desconhecida: ${nome}`;
  } catch (e) { return `erro: ${(e as Error).message}`; }
}

/** Agente local: o modelo de código chama as ferramentas até responder sem chamar nenhuma (no máximo 40 passos). */
async function agenteLocal(p: Pedido, baixar: typeof fetch): Promise<Resposta> {
  const ag = p.agente!, inicio = Date.now(), uso = usoLocal({}, inicio);
  let modelo = modeloLocalCodigo();
  const msgs: MsgLocal[] = [
    { role: "system", content: `${p.regras}\n\nVocê trabalha sozinho na pasta ${ag.pasta}${ag.extras?.length ? ` (pode ler também: ${ag.extras.join(", ")})` : ""} com as ferramentas ler, escrever, listar e rodar (comandos liberados: ${ag.comandos.join(", ")}). Você não vê imagens: confira rodando os comandos e lendo os erros. Para trocar um arquivo, grave ele inteiro. Quando terminar, responda sem chamar ferramenta.` },
    { role: "user", content: p.tarefa },
  ];
  for (let i = 0; i < 40; i++) {
    let j;
    try { j = await conversaLocal(baixar, modelo, msgs, FERRAMENTAS_LOCAL); } catch (e) {
      // modelo de código sem ferramentas: o de texto tem
      if (/does not support tools/i.test((e as Error).message) && modelo !== modeloLocal()) { modelo = modeloLocal(); i--; continue; }
      throw e;
    }
    const u = usoLocal(j, inicio);
    uso.entrada += u.entrada; uso.saida += u.saida;
    const m = j.message ?? { role: "assistant", content: "" };
    msgs.push(m);
    if (!m.tool_calls?.length) return { texto: m.content, uso: { ...uso, segundos: (Date.now() - inicio) / 1000 } };
    for (const t of m.tool_calls) msgs.push({ role: "tool", tool_name: t.function.name, content: ferramentaLocal(ag, t.function.name, t.function.arguments ?? {}) });
  }
  return { texto: "OK (o agente local parou depois de 40 passos)", uso: { ...uso, segundos: (Date.now() - inicio) / 1000 } };
}

export const chamarLocal = (baixar: typeof fetch = fetchSemPrazo): Chamador => async (p) => {
  if (p.agente) return agenteLocal(p, baixar);
  const ax = anexosLocal(p);
  const modelo = ax.imagens.length ? modeloLocalVisao() : p.ponto.startsWith("estilo") ? modeloLocalCodigo() : modeloLocal();
  const user = [`# Tarefa\n\n${p.tarefa}`, ax.texto && `# Arquivos${ax.texto}`, ax.imagens.length && `# Imagens\n\nAs imagens anexadas, na ordem: ${ax.imagens.map((i) => basename(i)).join(", ")}. Olhe todas antes de responder.`].filter(Boolean).join("\n\n");
  const inicio = Date.now();
  const j = await conversaLocal(baixar, modelo, [{ role: "system", content: p.regras }, { role: "user", content: user, ...(ax.imagens.length ? { images: ax.imagens.map((i) => readFileSync(i).toString("base64")) } : {}) }]);
  return { texto: String(j.message?.content ?? ""), uso: usoLocal(j, inicio) };
};

/** A IA da plataforma: Hermes (padrão) ou Claude Code, pelo sharingan.json. O nome ficou por compatibilidade. */
export const chamarClaude: Chamador = (p) => (usaHermes() ? chamarHermes(p) : usaLocal() ? chamarLocal()(p) : chamarClaudeCode(p));

/** Envolve um chamador: grava cada chamada em custo.jsonl do projeto. */
export const medido = (projeto: string, base: Chamador): Chamador => async (p) => {
  const r = await base(p);
  appendFileSync(join(projeto, "custo.jsonl"), JSON.stringify({ ponto: p.ponto, ...r.uso }) + "\n");
  return r;
};

export const totalTokens = (u: Uso) => u.entrada + u.saida + u.cache_lido + u.cache_criado;
