// Aba Uploads da plataforma: contas das redes, textos da IA, capa, legenda e a fila de publicação (agora ou na data
// marcada). A fila fica em .contas/agenda.json e roda enquanto a plataforma está aberta; no YouTube, o agendado sobe
// na hora e o próprio YouTube publica na data.
import { randomBytes } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { chamarClaude, medido } from "../produzir/claude.ts";
import { NOMES, PASTA_CONTAS, REDES, concluirLogin, contaPorToken, contaPublica, enderecoDeVolta, gravarApp, lerApps, lerContas, linkDeLogin, tirarConta, type Rede } from "./contas.ts";
import { publicarInstagram, publicarTiktok, publicarYoutube, type Resultado } from "./redes.ts";
import { escreverTextos, fazerCapa, srtDaFala } from "./textos.ts";
import { abrirLogin, apagarPerfil, estadoLogin, fecharLogin } from "./navegador.ts";
import { emTeste, instagramPeloNavegador, youtubePeloNavegador } from "./pelo-navegador.ts";
import { arqFoto, atualizarNumeros, lendoNumeros, lerNumeros } from "./numeros.ts";

// números: um de cada vez, e sozinho quando passam de 6 horas
let filaNumeros = Promise.resolve();
const pedirNumeros = (id: string) => {
  filaNumeros = filaNumeros.then(async () => { const c = lerContas().find((x) => x.id === id); if (c) await atualizarNumeros(c).catch((e) => console.error(`números ${c.nome}: ${(e as Error).message}`)); });
};
const velhos = new Set<string>();

export interface Ctx {
  porta: () => number;
  corpo: (req: IncomingMessage) => Promise<any>;
  json: (res: ServerResponse, dado: unknown, status?: number) => void;
  prontos: () => { nome: string; pasta: string; arquivos: { f: string; arquivo: string }[] }[];
  pasta: (nome: string) => string;
  videoPronto: (p: string, f: string) => string;
}

export interface Item {
  id: string; criado: string; video: string; arquivo: string; conta: string; rede: Rede; nome_conta: string;
  dados: any; capa?: string; srt?: string; quando: string | null;
  estado: "esperando" | "enviando" | "feito" | "erro" | "cancelado"; progresso?: string; link?: string; aviso?: string; erro?: string;
  /** agendado na própria rede (YouTube pela API): sobe já */
  naRede?: boolean;
}

const arqAgenda = () => join(PASTA_CONTAS(), "agenda.json");
export const lerAgenda = (): Item[] => (existsSync(arqAgenda()) ? JSON.parse(readFileSync(arqAgenda(), "utf8")) : []);
const gravarAgenda = (a: Item[]) => { mkdirSync(PASTA_CONTAS(), { recursive: true }); writeFileSync(arqAgenda(), JSON.stringify(a, null, 1)); };
/** Muda vários itens da fila de uma vez (a aba Meus cortes cancela o que um corte excluído ainda ia postar). */
export function mudarItens(ids: string[], m: Partial<Item>): number {
  if (!ids.length) return 0;
  const a = lerAgenda();
  let n = 0;
  for (const x of a) if (ids.includes(x.id)) { Object.assign(x, m); n++; }
  if (n) gravarAgenda(a);
  return n;
}
function mudar(id: string, m: Partial<Item>) {
  const a = lerAgenda();
  const x = a.find((i) => i.id === id);
  if (x) { Object.assign(x, m); gravarAgenda(a); }
}

/**
 * O que já pode ir: sem data, data que chegou, ou agendado na própria rede faltando menos de 20 h (sobe antes e a rede
 * publica na hora; esperar até a véspera espalha os envios pelos dias e não estoura a cota diária da API do YouTube).
 */
export const pronto = (i: Item, agora = Date.now()) => i.estado === "esperando" && (!i.quando || Date.parse(i.quando) <= agora || (!!i.naRede && Date.parse(i.quando) - agora <= 20 * 3600_000));
/** Põe itens na fila (a aba Cortes e o agente ao vivo usam); a fila manda na próxima volta do relógio. */
export function adicionarNaAgenda(itens: Item[]) {
  if (!itens.length) return;
  gravarAgenda([...lerAgenda(), ...itens]);
}

let ocupado = false;
/** Envia o que está na hora, um de cada vez. */
export async function rodarAgenda(publicar = publicarItem) {
  if (ocupado) return;
  ocupado = true;
  try {
    // o que ficou "enviando" de uma plataforma fechada no meio volta para a fila
    let i: Item | undefined;
    while ((i = lerAgenda().find((x) => pronto(x)))) {
      const id = i.id;
      mudar(id, { estado: "enviando", progresso: "começando" });
      try {
        const r = await publicar(i, (m) => mudar(id, { progresso: m }));
        mudar(id, { estado: "feito", link: r.link, aviso: r.aviso, progresso: undefined });
      } catch (e) {
        mudar(id, { estado: "erro", erro: (e as Error).message, progresso: undefined });
      }
    }
  } finally { ocupado = false; }
}

async function publicarItem(i: Item, aviso: (m: string) => void): Promise<Resultado> {
  const c = lerContas().find((x) => x.id === i.conta);
  if (!c) throw new Error("a conta foi desconectada");
  if (!existsSync(i.arquivo)) throw new Error("o vídeo não está mais na pasta");
  if (c.perfil) {
    if (i.rede === "youtube") return youtubePeloNavegador(c, i.arquivo, i.dados, { capa: i.capa }, aviso);
    if (i.rede === "instagram") return instagramPeloNavegador(c, i.arquivo, i.dados, aviso);
    return emTeste();
  }
  if (i.rede === "youtube") return publicarYoutube(c, i.arquivo, { ...i.dados, publicarEm: i.quando }, { capa: i.capa, srt: i.srt }, aviso);
  if (i.rede === "instagram") return publicarInstagram(c, i.arquivo, i.dados, aviso);
  return publicarTiktok(c, i.arquivo, i.dados, aviso);
}

let relogio: ReturnType<typeof setInterval> | null = null;
export function iniciarAgenda() {
  // envio interrompido (plataforma fechada no meio): tenta de novo
  const a = lerAgenda();
  if (a.some((i) => i.estado === "enviando")) gravarAgenda(a.map((i) => (i.estado === "enviando" ? { ...i, estado: "esperando" } : i)));
  relogio ??= setInterval(() => void rodarAgenda(), 30_000);
  void rodarAgenda();
  // toda vez que a plataforma abre (e de 3 em 3 horas): confere se os próximos dias têm os vídeos agendados
  if (!process.env.VITEST && !verificador) {
    const verificar = () => import("./verificar.ts").then((m) => m.verificarAgenda()).then((v) => { console.log(`agenda conferida: ${v.agendados.length} vídeo(s) agendado(s), Instagram ${v.instagram}`); void rodarAgenda(); }).catch((e) => console.error(`verificação da agenda: ${(e as Error).message}`));
    verificador = setInterval(verificar, 3 * 3600_000);
    setTimeout(verificar, 15_000);
  }
}
let verificador: ReturnType<typeof setInterval> | null = null;

const PASSOS: Record<Rede, string[]> = {
  youtube: [
    "Abra console.cloud.google.com, crie um projeto (qualquer nome) e, em “APIs e serviços → Biblioteca”, ative a “YouTube Data API v3”.",
    "Em “Tela de consentimento OAuth”: tipo Externo, preencha o nome do app e o seu e-mail, e em “Usuários de teste” adicione o e-mail de cada conta Google que vai conectar canal.",
    "Em “Credenciais → Criar credenciais → ID do cliente OAuth”, escolha o tipo “App para computador”.",
    "Copie o ID do cliente e a chave secreta, cole abaixo e clique em salvar. Daí em diante é só “Conectar canal com a conta Google”.",
  ],
  instagram: [
    "A conta do Instagram precisa ser Profissional (Criador ou Empresa).",
    "Abra developers.facebook.com → Meus apps → Criar app → caso de uso “Gerenciar mensagens e conteúdo no Instagram”.",
    "Em “API com login do Instagram”, adicione sua conta como testadora e cadastre o endereço de volta abaixo.",
    "Copie o ID do app do Instagram e a chave secreta e cole aqui. Se o login não abrir, use “Gerar token” no painel e cole o token.",
  ],
  tiktok: [
    "Abra developers.tiktok.com → Manage apps → Connect an app.",
    "Adicione os produtos Login Kit (Desktop) e Content Posting API (com “Direct Post”).",
    "Cadastre o endereço de volta abaixo e os escopos user.info.basic, video.upload e video.publish.",
    "Copie o Client key e o Client secret e cole aqui. Até o TikTok aprovar o app, os vídeos saem como “só eu”.",
  ],
};

const html = (res: ServerResponse, t: string) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><meta charset="utf-8"><title>AINCRAD</title><body style="font-family:system-ui;background:#111;color:#eee;display:grid;place-items:center;height:90vh"><div style="text-align:center"><h2>${t}</h2><p>Pode fechar esta janela e voltar ao AINCRAD.</p></div><script>setTimeout(()=>window.close(),2500)</script>`);
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function rotaUploads(req: IncomingMessage, res: ServerResponse, url: URL, sub: string | undefined, rede: string | undefined, ctx: Ctx) {
  const { json } = ctx;
  if (sub === "volta") {
    const erro = url.searchParams.get("error_description") ?? url.searchParams.get("error");
    if (erro) return html(res, `A rede recusou: ${esc(erro)}`);
    try {
      const c = await concluirLogin(url.searchParams.get("state") ?? "", url.searchParams.get("code") ?? "", ctx.porta());
      return html(res, `${NOMES[c.rede]} conectado: ${esc(c.nome)}`);
    } catch (e) { return html(res, `Não deu para conectar: ${esc((e as Error).message)}`); }
  }
  const r = rede as Rede;
  if (!sub) {
    const apps = lerApps();
    const contas = lerContas();
    for (const c of contas) {
      const n = lerNumeros(c.id);
      if (c.perfil && c.rede === "instagram" && !velhos.has(c.id) && !lendoNumeros(c.id) && (!n || Date.now() - Date.parse(n.atualizado) > 6 * 3600_000)) {
        velhos.add(c.id);
        pedirNumeros(c.id);
        void filaNumeros.then(() => velhos.delete(c.id));
      }
    }
    return json(res, {
      redes: REDES.map((x) => ({ id: x, nome: NOMES[x], configurado: !!apps[x], volta: enderecoDeVolta(x, ctx.porta()), passos: PASSOS[x] })),
      contas: contas.map((c) => ({ ...contaPublica(c), numeros: lerNumeros(c.id), lendo: lendoNumeros(c.id) || velhos.has(c.id) })),
      videos: ctx.prontos().map((v) => ({ nome: v.nome, arquivos: v.arquivos.map((a) => a.f), textos: existsSync(join(v.pasta, "uploads", "textos.json")) })),
      agenda: lerAgenda().slice(-40).reverse().map(({ dados, ...i }) => ({ ...i, titulo: dados?.titulo ?? dados?.legenda?.slice(0, 60) })),
    });
  }
  if (sub === "app" && req.method === "PUT") {
    const b = await ctx.corpo(req);
    gravarApp(r, b);
    return json(res, { ok: true });
  }
  if (sub === "conectar") {
    // abre numa janela: vai para a tela oficial de login da rede
    try { res.writeHead(302, { location: linkDeLogin(r, ctx.porta()) }); return void res.end(); } catch (e) { return html(res, esc((e as Error).message)); }
  }
  if (sub === "token" && req.method === "POST") {
    const c = await contaPorToken(r, String((await ctx.corpo(req)).token ?? ""));
    return json(res, contaPublica(c));
  }
  if (sub === "conta" && req.method === "DELETE") {
    const c = tirarConta(String(rede));
    if (c) apagarPerfil(c);
    return json(res, { ok: true });
  }
  if (sub === "entrar" && req.method === "POST") {
    // abre a janela do navegador na tela de login da rede; a pessoa entra e fecha
    if (!REDES.includes(r)) return json(res, { erro: "rede desconhecida" }, 400);
    return json(res, { perfil: abrirLogin(r) });
  }
  if (sub === "numeros" && req.method === "POST") {
    if (!lerContas().some((c) => c.id === rede)) return json(res, { erro: "conta não encontrada" }, 404);
    velhos.add(String(rede));
    pedirNumeros(String(rede));
    void filaNumeros.then(() => velhos.delete(String(rede)));
    return json(res, { ok: true });
  }
  if (sub === "foto") {
    const f = arqFoto(String(rede).replace(/[^\w]/g, ""));
    if (!existsSync(f)) return json(res, { erro: "sem foto" }, 404);
    res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "no-store" });
    return void createReadStream(f).pipe(res);
  }
  if (sub === "pronto" && req.method === "POST") { fecharLogin(String(rede)); return json(res, { ok: true }); }
  if (sub === "entrando") return json(res, estadoLogin(String(rede)) ?? { estado: "erro", erro: "login não encontrado" });
  if (sub === "textos") {
    // GET textos/<vídeo>: o que já foi preparado (para editar)
    const p = ctx.pasta(String(rede));
    const f = join(p, "uploads", "textos.json");
    return json(res, existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
  }
  if (sub === "capa") {
    const f = join(ctx.pasta(String(rede)), "uploads", "capa.jpg");
    if (!existsSync(f)) return json(res, { erro: "sem capa" }, 404);
    res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "no-store" });
    return void createReadStream(f).pipe(res);
  }
  if (sub === "preparar" && req.method === "POST") {
    // a IA escreve os textos; o código faz a capa e a legenda .srt
    const b = await ctx.corpo(req);
    const p = ctx.pasta(String(b.video));
    const redes = (b.redes ?? []).filter((x: Rede) => REDES.includes(x)) as Rede[];
    if (!redes.length) return json(res, { erro: "escolha ao menos uma conta" }, 400);
    const video = ctx.videoPronto(p, b.arquivo === "previa.mp4" ? "previa.mp4" : "final.mp4");
    const formato = existsSync(join(p, "formato.json")) ? JSON.parse(readFileSync(join(p, "formato.json"), "utf8")).formato : "";
    const molde = existsSync(join(p, "molde.json")) ? JSON.parse(readFileSync(join(p, "molde.json"), "utf8")).nome : "";
    const pasta = join(p, "uploads");
    mkdirSync(pasta, { recursive: true });
    const t = b.textos !== false ? await escreverTextos(p, redes, { capa: !!b.capa, formato, molde }, medido(p, chamarClaude)) : {};
    const capa = b.capa ? await fazerCapa(video, String(b.textoCapa || t.capa || t.youtube?.titulo || b.video), pasta) : null;
    if (b.srt) writeFileSync(join(pasta, "legenda.srt"), srtDaFala(p));
    const tudo = { ...t, capa: !!capa, textoCapa: b.textoCapa || t.capa || "", srt: !!b.srt };
    writeFileSync(join(pasta, "textos.json"), JSON.stringify(tudo, null, 1));
    return json(res, tudo);
  }
  if (sub === "refazer-capa" && req.method === "POST") {
    const b = await ctx.corpo(req);
    const p = ctx.pasta(String(b.video));
    await fazerCapa(ctx.videoPronto(p, b.arquivo === "previa.mp4" ? "previa.mp4" : "final.mp4"), String(b.texto ?? ""), join(p, "uploads"));
    return json(res, { ok: true });
  }
  if (sub === "publicar" && req.method === "POST") {
    // um item por conta; com data, espera a hora (no YouTube, agenda lá)
    const b = await ctx.corpo(req);
    const p = ctx.pasta(String(b.video));
    const arquivo = ctx.videoPronto(p, b.arquivo === "previa.mp4" ? "previa.mp4" : "final.mp4");
    const quando = b.quando ? new Date(b.quando) : null;
    if (quando && (isNaN(+quando) || +quando < Date.now() + 60_000)) return json(res, { erro: "escolha uma data e hora no futuro" }, 400);
    if (quando && +quando > Date.now() + 180 * 86400_000) return json(res, { erro: "agende para no máximo 6 meses" }, 400);
    const contas = lerContas().filter((c) => (b.contas ?? []).includes(c.id));
    if (!contas.length) return json(res, { erro: "escolha ao menos uma conta" }, 400);
    for (const c of contas) {
      const d = b.dados?.[c.rede];
      if (c.rede === "youtube" && !d?.titulo?.trim()) return json(res, { erro: "o YouTube precisa de título" }, 400);
      if (c.rede !== "youtube" && d?.legenda === undefined) return json(res, { erro: `falta a legenda do ${NOMES[c.rede]}` }, 400);
    }
    const capa = join(p, "uploads", "capa.jpg"), srt = join(p, "uploads", "legenda.srt");
    const novos: Item[] = contas.map((c) => ({
      id: randomBytes(6).toString("hex"), criado: new Date().toISOString(), video: String(b.video), arquivo, conta: c.id, rede: c.rede, nome_conta: c.nome,
      dados: b.dados[c.rede], capa: b.capa && existsSync(capa) ? capa : undefined, srt: b.srt && existsSync(srt) ? srt : undefined,
      quando: quando ? quando.toISOString() : null, estado: "esperando", naRede: c.rede === "youtube" && !c.perfil,
    }));
    gravarAgenda([...lerAgenda(), ...novos]);
    void rodarAgenda();
    return json(res, { ok: true, itens: novos.length });
  }
  // calendário dos vídeos postados e agendados + a verificação automática da agenda
  if (sub === "calendario") {
    const { lerPostagem, lerVerificacao } = await import("./verificar.ts");
    const itens = lerAgenda().filter((i) => i.estado !== "cancelado").map(({ dados, ...i }) => {
      const [proj, corte] = String(i.video ?? "").split(" · ");
      return { id: i.id, rede: i.rede, conta: i.nome_conta, estado: i.estado, quando: i.quando ?? i.criado, link: i.link ?? null, erro: i.erro ?? null, naRede: !!i.naRede, progresso: i.progresso ?? null,
        titulo: String(dados?.titulo ?? String(dados?.legenda ?? "").split(String.fromCharCode(10))[0] ?? "").replace(/\s*#shorts$/i, ""), projeto: corte ? proj : null, corte: corte ?? null, auto: !!dados?.verificacao };
    });
    return json(res, { itens, postagem: lerPostagem(), verificacao: lerVerificacao(), contas: lerContas().map(contaPublica) });
  }
  if (sub === "verificar" && req.method === "POST") {
    const { verificarAgenda } = await import("./verificar.ts");
    void verificarAgenda().then(() => rodarAgenda()).catch(() => {});
    return json(res, { ok: true });
  }
  if (sub === "postagem" && req.method === "PUT") {
    const { gravarPostagem, lerPostagem } = await import("./verificar.ts");
    const b = await ctx.corpo(req);
    const num = (x: unknown, a: number, z: number, p: number) => Math.min(z, Math.max(a, Number(x) || p));
    const hora = (x: unknown, p: string) => (/^\d{1,2}:\d{2}$/.test(String(x)) ? String(x) : p);
    const atual = lerPostagem();
    gravarPostagem({ youtube: b.youtube ?? atual.youtube, instagram: b.instagram ?? atual.instagram, porDia: num(b.porDia, 1, 24, atual.porDia), notaMin: num(b.notaMin, 1, 10, atual.notaMin), dias: num(b.dias, 1, 7, atual.dias), de: hora(b.de, atual.de), ate: hora(b.ate, atual.ate), ligado: b.ligado ?? atual.ligado });
    return json(res, lerPostagem());
  }
  if (sub === "agenda" && req.method === "DELETE") {
    const i = lerAgenda().find((x) => x.id === rede);
    if (!i || i.estado !== "esperando") return json(res, { erro: "só dá para cancelar o que ainda não foi enviado" }, 409);
    mudar(i.id, { estado: "cancelado" });
    return json(res, { ok: true });
  }
  return json(res, { erro: "não achei" }, 404);
}
