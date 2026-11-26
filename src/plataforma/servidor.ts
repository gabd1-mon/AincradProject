// sharingan plataforma [porta]: AINCRAD, o painel local (Etapa 12, v0).
// Vídeos (upload, andamento, clipe na frase, briefing cena a cena) e Moldes (estilos salvos com regras).
// Só escuta em 127.0.0.1. Os botões chamam os comandos de src/cli.ts; o plano de cenas continua com o Claude,
// que lê os arquivos que a plataforma grava no projeto: molde.json, obrigatorios.json, ajustes-briefing.json.
import "../pasta-temp.ts";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { appendFileSync, cpSync, createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { cp } from "node:fs/promises";
import { spawn } from "node:child_process";
import { basename, dirname, extname, join, resolve, sep } from "node:path";
import { EsquemaTranscricao, palavrasDe } from "../fala/transcrever.ts";
import { dividirEmFrases } from "../fala/frases.ts";
import { entrar, liberado, pedirCodigo, porteiro, sair } from "./acesso.ts";
import { estruturaDoLink } from "../roteiro/link.ts";
import { ACOES, lerMoldeRoteiro, listarMoldesRoteiro, roteiroNoMolde, roteirista, notasEmTexto } from "../roteiro/roteiro.ts";
import { ETAPAS_IA, MODELOS_IA, PASTA_LOGINS, acharClaude, chamarClaude, chatDoApp, contaEscolhida, contasConectadas, emailDaConta, estadoLocal, lerUsos, loginEm, medido, medirUsoConta, modeloDaEtapa, modeloEscolhidoNoChat, usaHermes, type Etapa } from "../produzir/claude.ts";
import { historicoDeCusto, preverCusto } from "../produzir/economia.ts";
import { lerConfig, pastaProjetos, salvarConfig } from "../config.ts";
import { lerLinks } from "./referencias.ts";
import { CONSELHOS } from "../produzir/pedidos.ts";
import { rotaUploads, iniciarAgenda } from "../uploads/rotas.ts";
import { projetosCortes, rotaCortes } from "../cortes/rotas.ts";
import { rotaAoVivo } from "../aovivo/rotas.ts";
import { rotaAcervo } from "../cortes/acervo.ts";
import { raizCortes } from "../cortes/projeto.ts";

// pasta dos vídeos: configurável (sharingan.json ou SHARINGAN_PROJETOS), fora do programa de preferência
const RAIZ = pastaProjetos();
const MOLDES = resolve("moldes");
const PRONTOS = resolve("moldes-prontos");
const IDEIAS = resolve("ideias.json");
const PAGINA = resolve("src/plataforma/pagina.html");
const ENTRAR = resolve("src/plataforma/entrar.html");
const VIDEO = /\.(mp4|mov|mkv|webm|m4v)$/i;
const AUDIO = /\.(wav|mp3|m4a|aac|flac|ogg)$/i;
const MARCA = ".sharingan";
const FORMATOS: Record<string, [number, number]> = { "9:16": [1080, 1920], "16:9": [1920, 1080], "1:1": [1080, 1080], "4:5": [1080, 1350] };

// etapas na ordem do fluxo; "pronto" diz se o arquivo de saída já existe
const ETAPAS = [
  { id: "narracao", nome: "Narração enviada", pronto: (p: string) => partes(p).length > 0 || existsSync(join(p, "narracao.wav")) },
  { id: "clipes", nome: "Clipes enviados (opcional)", opcional: true, pronto: (p: string) => clipes(p).length > 0 },
  { id: "transcrever", nome: "Transcrever", pronto: (p: string) => existsSync(join(p, "transcricao.json")) },
  { id: "decupar", nome: "Decupar", pronto: (p: string) => existsSync(join(p, "narracao_decupada.wav")) },
  { id: "catalogar", nome: "Catalogar clipes (opcional)", opcional: true, pronto: (p: string) => existsSync(join(p, "catalogo.json")) },
  { id: "cenas", nome: "Plano de cenas (com o Claude)", pronto: (p: string) => existsSync(join(p, "cenas.json")) },
  { id: "briefing", nome: "Briefing", pronto: (p: string) => existsSync(join(p, "briefing.md")) },
  { id: "aprovar", nome: "Briefing aprovado", pronto: (p: string) => existsSync(join(p, "briefing-aprovado.json")) },
  { id: "previa", nome: "Prévia", pronto: (p: string) => existsSync(join(p, "montagem", "previa.mp4")) },
  { id: "montar", nome: "Vídeo completo", pronto: (p: string) => existsSync(videoPronto(p, "final.mp4")) },
  { id: "avaliar", nome: "Avaliação", pronto: (p: string) => existsSync(join(p, "avaliacao.md")) },
];

const lista = (d: string, re: RegExp) => (existsSync(d) ? readdirSync(d).filter((f) => re.test(f)).sort() : []);
// narração pode vir em áudio ou em vídeo (usa só o som)
const partes = (p: string) => lista(join(p, "narracao-partes"), new RegExp(`${AUDIO.source}|${VIDEO.source}`, "i"));
const clipes = (p: string) => lista(join(p, "clipes"), VIDEO);
const lerJson = (f: string, padrao: unknown = null) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : padrao);
const mtime = (f: string) => (existsSync(f) ? statSync(f).mtimeMs : 0);
// vídeo pronto do projeto. Se a pessoa renomeou o final.mp4 no Explorador, vale o .mp4 mais novo que não é prévia nem bruto
function videoPronto(p: string, f: string) {
  const d = join(p, "montagem"), a = join(d, f);
  if (existsSync(a) || f !== "final.mp4") return a;
  const outro = lista(d, /\.mp4$/i).filter((x) => !["previa.mp4", "previa_bruta.mp4", "bruto.mp4"].includes(x)).sort((x, y) => mtime(join(d, y)) - mtime(join(d, x)))[0];
  return outro ? join(d, outro) : a;
}
const gravar = (f: string, dado: unknown) => writeFileSync(f, JSON.stringify(dado, null, 2));
// a mesma transcrição que o plano usa (decupada, se tiver)
const baseFala = (p: string) => (existsSync(join(p, "transcricao_decupada.json")) ? "transcricao_decupada.json" : "transcricao.json");

type Job = { comando: string; etapa?: string; log: string; rodando: boolean; codigo: number | null; cancelado?: boolean; inicio?: number; fim?: number };
const jobs = new Map<string, Job>();
// o log na memória (e na tela) fica com o fim; o inteiro vai para .job.log na pasta do vídeo/molde
const LOG_MAX = 200_000;
const pastaDoJob = (nome: string) => (nome.startsWith("molde:") ? join(MOLDES, nome.slice(6)) : nome.startsWith("cortes:") ? join(raizCortes(), nome.slice(7)) : join(RAIZ, nome));
const agendados = new Map<string, ReturnType<typeof setTimeout>>();
function salvarJob(nome: string, agora = false) {
  const gravarJa = () => {
    agendados.delete(nome);
    const j = jobs.get(nome);
    const d = pastaDoJob(nome);
    if (!j || !existsSync(d)) return;
    try { writeFileSync(join(d, ".job.json"), JSON.stringify(j)); } catch { /* disco cheio etc.: a tela continua */ }
  };
  clearTimeout(agendados.get(nome));
  if (agora) return gravarJa();
  agendados.set(nome, setTimeout(gravarJa, 1000));
}
function anexarLog(nome: string, job: Job, texto: string) {
  job.log += texto;
  if (job.log.length > LOG_MAX) job.log = "…(começo cortado: o log inteiro está em .job.log)\n" + job.log.slice(-LOG_MAX);
  try { appendFileSync(join(pastaDoJob(nome), ".job.log"), texto); } catch { /* idem */ }
  salvarJob(nome);
}
function terminarJob(nome: string, job: Job, fim: Partial<Job>) {
  Object.assign(job, fim, { rodando: false, fim: Date.now() });
  salvarJob(nome, true);
}
// ao abrir: devolve o último comando de cada vídeo/molde; o que estava rodando quando a plataforma fechou fica marcado
function carregarJobs() {
  const ler = (nome: string) => {
    const f = join(pastaDoJob(nome), ".job.json");
    let j: Job | null = null;
    try { j = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; } catch { return; }
    if (!j) return;
    if (j.rodando) {
      Object.assign(j, { rodando: false, codigo: -2, fim: Date.now() });
      j.log += "\n■ a plataforma foi fechada enquanto isto rodava. Rode de novo: o que já estava pronto continua.\n";
    }
    jobs.set(nome, j);
    salvarJob(nome, true);
  };
  videos().forEach(ler);
  if (existsSync(MOLDES)) readdirSync(MOLDES).filter((n) => !n.startsWith(".")).forEach((n) => ler(`molde:${n}`));
  projetosCortes().forEach((n) => ler(`cortes:${n}`));
}

// nome de pasta seguro (um nível só, dentro da raiz)
function dentro(raiz: string, nome: string) {
  const p = resolve(raiz, nome);
  if (!nome || !p.startsWith(raiz + sep) || p.slice(raiz.length + 1).includes(sep)) throw new Error("nome inválido");
  return p;
}
const limparNome = (s: unknown) => String(s ?? "").trim().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "");

function estado(nome: string) {
  const p = dentro(RAIZ, nome);
  const obrig = lerJson(join(p, "obrigatorios.json"));
  return {
    pasta: p,
    nome,
    etapas: ETAPAS.map((e) => ({ id: e.id, nome: e.nome, opcional: !!e.opcional, pronto: e.pronto(p) })),
    partes: partes(p),
    clipes: clipes(p),
    molde: lerJson(join(p, "molde.json"))?.nome ?? null,
    // o molde usa o 3D? (aí a tela mostra o seletor de realismo)
    usa3d: usa3d(p),
    qualidade3d: lerJson(join(p, "render3d.json"))?.qualidade ?? "lowpoly",
    formato: lerJson(join(p, "formato.json")),
    obrigatorios: obrig?.clipes ?? [],
    obrigatoriosVelhos: !!obrig && obrig.base !== baseFala(p),
    // só vídeo terminado: enquanto a montagem roda, o arquivo existe mas ainda está vazio ou pela metade
    videos: jobs.get(nome)?.rodando ? [] : ["previa.mp4", "final.mp4"].filter((f) => existsSync(videoPronto(p, f)) && statSync(videoPronto(p, f)).size > 0),
    // para a página só recarregar frases e cenas quando o arquivo mudar
    versoes: { fala: mtime(join(p, baseFala(p))), cenas: mtime(join(p, "cenas.json")), videos: mtime(videoPronto(p, "final.mp4")) + mtime(join(p, "montagem", "previa.mp4")), quadros: mtime(join(p, "briefing-quadros")) },
    job: jobs.get(nome) ?? null,
  };
}

// cada passo é um comando ou uma função; "etapa" diz ao ninja o que está rodando agora
type Passo = { etapa: string; cmd?: string[]; fn?: () => void; depois?: () => Passo[] };

// processo rodando de cada vídeo (para o botão Cancelar parar ele e tudo o que ele abriu)
const filhos = new Map<string, ReturnType<typeof spawn>>();

function rodar(nome: string, passos: Passo[], rotulo: string) {
  const job: Job = { comando: rotulo, etapa: passos[0]?.etapa ?? rotulo, log: "", rodando: true, codigo: null, cancelado: false, inicio: Date.now() };
  jobs.set(nome, job);
  try { writeFileSync(join(pastaDoJob(nome), ".job.log"), ""); } catch { /* sem pasta: só memória */ }
  salvarJob(nome, true);
  const falhou = (e: unknown) => {
    anexarLog(nome, job, `\n${e instanceof Error ? e.message : e}\n`);
    terminarJob(nome, job, { codigo: 1 });
  };
  const proximo = (i: number) => {
    if (job.cancelado) return;
    if (i >= passos.length) return void terminarJob(nome, job, { codigo: 0 });
    const p = passos[i];
    job.etapa = p.etapa;
    salvarJob(nome);
    // passo que só sabe o que fazer na hora (depende do que os passos de antes gravaram)
    if (p.depois) {
      try { passos.splice(i + 1, 0, ...p.depois()); } catch (e) { return falhou(e); }
      return proximo(i + 1);
    }
    if (p.fn) {
      try { p.fn(); } catch (e) { return falhou(e); }
      return proximo(i + 1);
    }
    const [exe, ...args] = p.cmd!;
    anexarLog(nome, job, `$ ${exe} ${args.join(" ")}\n`);
    const c = spawn(exe, args, { cwd: process.cwd(), windowsHide: true });
    filhos.set(nome, c);
    c.stdout.on("data", (d) => anexarLog(nome, job, String(d)));
    c.stderr.on("data", (d) => anexarLog(nome, job, String(d)));
    c.on("error", falhou);
    c.on("close", (codigo) => { filhos.delete(nome); if (job.cancelado || !job.rodando) return; codigo === 0 ? proximo(i + 1) : terminarJob(nome, job, { codigo }); });
  };
  proximo(0);
}

const QUALIDADES_3D = ["lowpoly", "realista", "blender"];
function usa3d(p: string) {
  const escolhido = lerJson(join(p, "molde.json"));
  const m = escolhido?.pasta ? lerJson(join(escolhido.pasta, "molde.json")) : null;
  return !!(m?.pecas?.includes("lv_animal3d") || m?.modelos3d);
}

// o molde manda no visual: sem o kit de peças dele na montagem (campo "modo" do molde), não planeja nem monta,
// para o vídeo nunca sair escondido no estilo de outro molde
function conferirMolde(p: string) {
  const escolhido = lerJson(join(p, "molde.json"));
  if (!escolhido) throw new Error("escolha um molde antes, em Formato e molde");
  const m = lerJson(join(escolhido.pasta, "molde.json"));
  // estilo de cinema (motor próprio, ex.: caderno-lendas) também tem as peças dele: o render é o build.sh do motor
  if (!m?.modo && !m?.cinema) throw new Error(`o molde "${escolhido.nome}" ainda não tem as peças dele na montagem; o vídeo sairia em outro estilo, então parei`);
  return m;
}

function comandoDe(nome: string, id: string, semParar = false, segundos = 0): Passo[] {
  const p = dentro(RAIZ, nome);
  const molde = ["completo", "previa", "montar"].includes(id) ? conferirMolde(p) : null;
  const cli = (etapa: string, ...a: string[]): Passo => ({ etapa, cmd: [process.execPath, "src/cli.ts", ...a, "--projeto", p] });
  // estilo de cinema: prévia e montagem são o render do motor dele (o montar do Remotion não tem as peças)
  if (molde?.cinema && ["previa", "montar"].includes(id)) {
    if (!existsSync(join(p, "estilo.json"))) throw new Error("faça a edição completa antes: o Claude adapta o estilo à fala e escreve o briefing");
    return [cli(id, "produzir", "--aprovado")];
  }
  // junta as partes da narração em ordem (pelo nome do arquivo) num wav só; parte em vídeo entra só com o som
  const juntar = (): Passo[] => {
    const ps = partes(p);
    if (!ps.length) return [];
    const entradas = ps.flatMap((f) => ["-i", join(p, "narracao-partes", f)]);
    const filtro = `${ps.map((_, i) => `[${i}:a]`).join("")}concat=n=${ps.length}:v=0:a=1`;
    return [{ etapa: "transcrever", cmd: ["ffmpeg", "-y", ...entradas, "-filter_complex", filtro, "-vn", "-ac", "1", "-ar", "48000", join(p, "narracao.wav")] }];
  };
  if (id === "transcrever") return [...juntar(), cli("transcrever", "transcrever", join(p, "narracao.wav"))];
  if (id === "catalogar") return [cli("catalogar", "catalogar", join(p, "clipes"))];
  // prévia com tamanho escolhido (0 = o vídeo todo)
  if (id === "previa") return [cli("previa", "montar", "--previa", ...(segundos > 0 ? ["--ate-s", String(segundos)] : []))];
  if (["decupar", "validar", "briefing", "montar", "avaliar"].includes(id)) return [cli(id, id)];
  // uma imagem de cada cena (o meio dela) para o briefing, na composição do molde (não vale para o documentário,
  // que precisa dos clipes enquadrados)
  const quadros = (): Passo[] => {
    const plano = lerJson(join(p, "cenas.json"));
    const arq = plano ? resolve("modos", `${plano.modo}.json`) : "";
    const comp = arq && existsSync(arq) ? JSON.parse(readFileSync(arq, "utf8")).composicao : null;
    if (!comp || comp === "documentario") return [];
    return [
      { etapa: "quadros", fn: () => rmSync(join(p, "briefing-quadros"), { recursive: true, force: true }) },
      { etapa: "quadros", cmd: [process.execPath, "scripts/folha-molde.ts", comp, join(p, "briefing-quadros"), "-", p] },
    ];
  };
  if (id === "quadros") {
    const q = quadros();
    if (!q.length) throw new Error("as imagens das cenas só saem depois do plano, num molde com kit");
    return q;
  }
  if (id === "completo") {
    // edição completa: a linha de produção (produzir) decide fala, clipes, plano e briefing com o Claude;
    // sem parar, aprova sozinha e monta + avalia
    if (!partes(p).length && !existsSync(join(p, "narracao.wav"))) throw new Error("envie a narração antes");
    // plano novo pede OK novo: a aprovação do briefing anterior não vale para ele
    const passos: Passo[] = [{ etapa: "planejar", fn: () => rmSync(join(p, "briefing-aprovado.json"), { force: true }) }];
    if (!existsSync(join(p, "narracao.wav"))) passos.push(...juntar());
    const comClipes = clipes(p).length && !existsSync(join(p, "catalogo.json")) ? ["--clipes", join(p, "clipes")] : [];
    passos.push(cli("planejar", "produzir", ...comClipes));
    // as imagens das cenas saem depois do plano (o plano ainda não existe aqui: monta na hora)
    passos.push({ etapa: "quadros", depois: quadros });
    if (semParar) passos.push({ etapa: "aprovar", fn: () => gravar(join(p, "briefing-aprovado.json"), { data: new Date().toISOString(), por: "edição completa automática" }) }, cli("montar", "produzir", "--aprovado"));
    return passos;
  }
  throw new Error(`comando desconhecido: ${id}`);
}

// ---- moldes = estilo de edição, em moldes/<nome>: molde.json {nome, regras, origem} + o vídeo de referência +
// medida/estilo.json (do `medir`). Os prontos (moldes-prontos/) entram em moldes/ uma vez só: depois são moldes como
// os outros (a pessoa usa, edita ou exclui, e excluído não volta). Pronto novo de uma versão nova também chega, e
// arquivo novo de um pronto já instalado (ex.: previa.mp4) entra sem sobrescrever o que a pessoa editou.
// moldes/.instalados.json guarda os prontos que já entraram.
export function instalarProntos(prontos = PRONTOS, moldes = MOLDES) {
  if (!existsSync(prontos)) return;
  const reg = join(moldes, ".instalados.json");
  // pasta de antes do registro: conta como instalado o que já está lá
  const feitos: string[] = lerJson(reg) ?? (existsSync(moldes) ? readdirSync(moldes) : []);
  mkdirSync(moldes, { recursive: true });
  for (const n of readdirSync(prontos)) {
    const d = join(moldes, n);
    if (feitos.includes(n) && !existsSync(d)) continue;
    cpSync(join(prontos, n), d, { recursive: true, force: false });
    if (!feitos.includes(n)) feitos.push(n);
  }
  gravar(reg, feitos);
}
function lerMolde(n: string) {
  const d = join(MOLDES, n);
  const m = lerJson(join(d, "molde.json"));
  if (!m) return null;
  const e = lerJson(join(d, "medida", "estilo.json"));
  return {
    ...m, pronto: m.origem === "pronto", pasta: d, referencia: lista(d, VIDEO).filter((f) => f !== "previa.mp4")[0] ?? null,
    previa: existsSync(join(d, "previa.mp4")),
    roteiro: existsSync(join(d, "roteiro.json")),
    medida: e ? { plano_s: e.ritmo.plano_mediana_s, cortes_min: e.ritmo.cortes_por_min } : null,
    job: jobs.get(`molde:${n}`) ?? null,
  };
}
const listarMoldes = () => (existsSync(MOLDES) ? readdirSync(MOLDES).filter((n) => !n.startsWith(".")).map(lerMolde).filter((m) => m) : []);
function acharMolde(n: string) {
  const d = dentro(MOLDES, n);
  if (!existsSync(join(d, "molde.json"))) throw new Error(`molde não existe: ${n}`);
  return d;
}

// mede o vídeo enviado e os links (baixa, mede e apaga cada um), junta as medidas e escreve a ficha de estilo
// (liga o molde ao kit universal) e a estrutura de roteiro (gancho, blocos, virada, chamada)
const medirReferencias = (nome: string, d: string) =>
  rodar(`molde:${nome}`, [{ etapa: "referencia", cmd: [process.execPath, "src/cli.ts", "referencias-molde", d] }], "referencia");

async function rotaMoldes(req: IncomingMessage, res: ServerResponse, url: URL, nome?: string, acao?: string) {
  if (!nome) {
    if (req.method !== "POST") return json(res, listarMoldes());
    const b = await corpo(req);
    const n = limparNome(b.nome);
    const d = dentro(MOLDES, n);
    const anterior = lerJson(join(d, "molde.json"));
    if (anterior && !b.editar) return json(res, { erro: "já existe um molde com esse nome" }, 409);
    let links: string[];
    try { links = lerLinks(b.links); } catch (e) { return json(res, { erro: (e as Error).message }, 400); }
    mkdirSync(d, { recursive: true });
    const agora = new Date().toISOString();
    // conselhos e pedidos aqui valem para todo vídeo com este molde
    const conselhos = (Array.isArray(b.conselhos) ? b.conselhos : []).map(String).filter((c: string) => CONSELHOS.some((x) => x.id === c));
    gravar(join(d, "molde.json"), { ...anterior, nome: n, regras: String(b.regras ?? ""), links, conselhos, pedidos: String(b.pedidos ?? "").trim(), origem: anterior?.origem ?? "meu", criado: anterior?.criado ?? agora, atualizado: agora });
    // links novos: mede já (se um vídeo também vai ser enviado, a medida sai depois do envio dele)
    const mudou = JSON.stringify(links) !== JSON.stringify(anterior?.links ?? []);
    if (mudou && b.medir !== false && !jobs.get(`molde:${n}`)?.rodando && (links.length || lista(d, VIDEO).some((f) => f !== "previa.mp4"))) medirReferencias(n, d);
    return json(res, lerMolde(n));
  }
  const d = dentro(MOLDES, nome);
  if (!existsSync(join(d, "molde.json"))) return json(res, { erro: "molde não existe" }, 404);
  if (acao === "previa") return servirVideo(req, res, join(d, "previa.mp4"));
  if (acao === "referencia" && req.method === "PUT") {
    const arq = (url.searchParams.get("arquivo") ?? "").replace(/[\\/:*?"<>|]+/g, "_");
    if (!VIDEO.test(arq)) return json(res, { erro: `tipo de arquivo não aceito: ${extname(arq) || arq}` }, 400);
    if (jobs.get(`molde:${nome}`)?.rodando) return json(res, { erro: "espere a medida da referência atual terminar" }, 409);
    return receberArquivo(req, res, join(d, arq), () => {
      // a referência anterior e a medida dela saem só agora, com a nova inteira no lugar
      for (const f of lista(d, VIDEO).filter((f) => f !== "previa.mp4" && f !== arq)) rmSync(join(d, f));
      rmSync(join(d, "medida"), { recursive: true, force: true });
      medirReferencias(nome, d);
      json(res, lerMolde(nome));
    });
  }
  if (req.method === "DELETE") {
    // vídeos que usam este molde: avisa antes; com ?forcar=1, apaga e os vídeos ficam sem molde (não renderizam
    // escondidos em outro estilo: o conferirMolde pede para escolher outro)
    const usados = videos().filter((v) => { const m = lerJson(join(RAIZ, v, "molde.json")); return m?.nome === nome || m?.pasta === d; });
    if (usados.length && url.searchParams.get("forcar") !== "1") return json(res, { erro: `este molde está em ${usados.length} vídeo(s): ${usados.join(", ")}`, usados }, 409);
    const ocupado = [`molde:${nome}`, ...usados].find((n) => jobs.get(n)?.rodando);
    if (ocupado) return json(res, { erro: `espere terminar o que está rodando em ${ocupado.replace("molde:", "")}` }, 409);
    for (const v of usados) rmSync(join(RAIZ, v, "molde.json"), { force: true });
    rmSync(d, { recursive: true, force: true });
    jobs.delete(`molde:${nome}`);
    return json(res, { ok: true, semMolde: usados });
  }
  return json(res, lerMolde(nome));
}

// ---- roteiro: o agente roteirista viral (uma chamada Sonnet por pedido) e "usar como narração" (grava roteiro.txt
// no projeto do vídeo: só o texto falado, para a pessoa gravar ou colar no ElevenLabs)
async function rotaRoteiro(req: IncomingMessage, res: ServerResponse, acao?: string) {
  // moldes de roteiro (estilos de escrita, ex.: Laestro)
  if (req.method === "GET") return json(res, listarMoldesRoteiro());
  const b = await corpo(req);
  if (!acao && b.moldeRoteiro && b.moldeRoteiro !== "viral") {
    try { return json(res, await roteiroNoMolde(String(b.moldeRoteiro), { texto: b.texto, link: b.link }, chamarClaude)); }
    catch (e) { return json(res, { erro: (e as Error).message }, 400); }
  }
  if (acao === "narracao") {
    const p = dentro(RAIZ, String(b.video ?? ""));
    if (!existsSync(join(p, MARCA))) return json(res, { erro: "vídeo não existe" }, 404);
    writeFileSync(join(p, "roteiro.txt"), String(b.texto ?? ""));
    return json(res, { ok: true, arquivo: join(p, "roteiro.txt") });
  }
  if (!ACOES.includes(b.acao)) return json(res, { erro: "escolha remodelar, melhorar ou escrever" }, 400);
  const d = acharMolde(String(b.molde ?? ""));
  const chamar = medido(d, chamarClaude);
  // link de referência: a estrutura vem do vídeo do link (legenda ou áudio + Whisper; só a estrutura fica em cache)
  let referencia = null;
  if (String(b.link ?? "").trim()) {
    try { referencia = await estruturaDoLink(String(b.link), chamar); } catch (e) { return json(res, { erro: `Link de referência: ${(e as Error).message}` }, 400); }
  }
  const r = await roteirista({ acao: b.acao, ...lerMoldeRoteiro(d), texto: b.texto, tema: b.tema, referencia }, chamar);
  return json(res, { ...r, notas_texto: notasEmTexto(r), referencia: referencia && { formula: referencia.formula, blocos: referencia.blocos.map((x) => x.nome), tom: referencia.tom } });
}

// ---- aba IA: contas do Claude (com o uso de cada uma) e modelo por etapa; vale no próximo passo da IA
function estadoContas() {
  if (usaHermes()) return null;
  // login começado e não terminado (janela fechada) some depois de 1 hora
  if (existsSync(PASTA_LOGINS)) for (const n of readdirSync(PASTA_LOGINS)) {
    if (n.startsWith("login-") && !loginEm(join(PASTA_LOGINS, n)) && Date.now() - Number(n.slice(6)) > 3600_000) rmSync(join(PASTA_LOGINS, n), { recursive: true, force: true });
  }
  const lista = contasConectadas(), usos = lerUsos(), chat = chatDoApp()?.conta;
  const escolha = String(lerConfig().conta_claude ?? "chat");
  const emUso = contaEscolhida() ?? loginEm()?.conta;
  return {
    escolha: escolha === "local" || lista.some((c) => c.conta === escolha) ? escolha : "chat",
    chat: { email: emailDaConta(chat, lista) ?? "", conectada: !chat || lista.some((c) => c.conta === chat) },
    lista: lista.map((c) => ({ conta: c.conta, email: c.email, maquina: !c.dir, chat: c.conta === chat, emUso: c.conta === emUso, uso: usos[c.conta] ?? null })),
  };
}

async function rotaIa(req: IncomingMessage, res: ServerResponse, nome?: string) {
  // entrar: a pessoa entra sozinha no navegador, num login novo do AINCRAD (o login da máquina não muda)
  if (nome === "entrar" && req.method === "POST") {
    const b = await corpo(req);
    const email = b.outra ? undefined : emailDaConta(chatDoApp()?.conta);
    const dir = join(PASTA_LOGINS, `login-${Date.now()}`);
    mkdirSync(dir, { recursive: true });
    spawn("cmd", ["/c", "start", "Entrar no Claude", acharClaude(), "auth", "login", ...(email ? ["--email", email] : [])], { detached: true, stdio: "ignore", env: { ...process.env, CLAUDE_CONFIG_DIR: dir } }).unref();
    return json(res, { ok: true });
  }
  if ((nome === "uso" || nome === "sair") && req.method === "POST") {
    const b = await corpo(req);
    const c = contasConectadas().find((x) => x.conta === b.conta);
    if (!c) return json(res, { erro: "essa conta não está conectada" }, 404);
    if (nome === "uso") await medirUsoConta(c);
    else {
      if (!c.dir) return json(res, { erro: "o login do PC não sai por aqui" }, 400);
      for (const n of readdirSync(PASTA_LOGINS)) if (loginEm(join(PASTA_LOGINS, n))?.conta === c.conta) rmSync(join(PASTA_LOGINS, n), { recursive: true, force: true });
      if (lerConfig().conta_claude === c.conta) salvarConfig({ conta_claude: "chat" });
    }
    return json(res, { ok: true, contas: estadoContas() });
  }
  if (req.method !== "PUT") return json(res, { etapas: Object.entries(ETAPAS_IA).map(([id, e]) => ({ id, ...e, escolhido: modeloDaEtapa(id as Etapa) ?? "" })), modelos: Object.entries(MODELOS_IA).map(([id, nome]) => ({ id, nome })), chat: usaHermes() ? "hermes" : modeloEscolhidoNoChat() ?? "", contas: estadoContas(), local: usaHermes() ? null : await estadoLocal() });
  const b = await corpo(req);
  if ("conta" in b) {
    const c = String(b.conta ?? "chat");
    if (c !== "chat" && c !== "local" && !contasConectadas().some((x) => x.conta === c)) return json(res, { erro: "essa conta não está conectada" }, 400);
    salvarConfig({ conta_claude: c });
    return json(res, { ok: true, contas: estadoContas() });
  }
  const modelos: Partial<Record<string, string>> = { ...lerConfig().modelos };
  for (const id of Object.keys(ETAPAS_IA)) {
    if (!(id in b)) continue;
    const m = String(b[id] ?? "");
    if (m && !(m in MODELOS_IA)) return json(res, { erro: `modelo "${m}" não existe` }, 400);
    if (m) modelos[id] = m;
    else delete modelos[id];
  }
  salvarConfig({ modelos });
  return json(res, { ok: true, modelos });
}

// ---- envio de arquivo: vai para <nome>.parcial e só é renomeado quando chega inteiro. Envio que cai no meio
// (navegador fechado, rede) não deixa arquivo pela metade entrando no vídeo.
function receberArquivo(req: IncomingMessage, res: ServerResponse, destino: string, pronto: () => void) {
  const parcial = destino + ".parcial";
  const s = createWriteStream(parcial);
  let gravou = false;
  s.on("finish", () => (gravou = true));
  s.on("error", (e) => { if (!res.headersSent) json(res, { erro: e.message }, 500); });
  s.on("close", () => {
    if (!gravou || !req.complete) return void rmSync(parcial, { force: true });
    try { renameSync(parcial, destino); } catch (e) { rmSync(parcial, { force: true }); return void (res.headersSent || json(res, { erro: (e as Error).message }, 500)); }
    pronto();
  });
  req.on("close", () => { if (!req.complete) s.destroy(); });
  req.pipe(s);
}

// ---- importar projeto antigo (feito antes da plataforma ou em outra instalação)
const PARECE_PROJETO = ["narracao.wav", "transcricao.json", "cenas.json", "briefing.md"];
// pastas na pasta de vídeos que ainda não são da plataforma (aparecem como sugestão para importar)
const antigos = () => (existsSync(RAIZ) ? readdirSync(RAIZ).filter((n) => !n.startsWith(".") && !n.startsWith("_") && statSync(join(RAIZ, n)).isDirectory() && !existsSync(join(RAIZ, n, MARCA)) && PARECE_PROJETO.some((f) => existsSync(join(RAIZ, n, f)))) : []);
async function rotaImportar(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "POST") return json(res, { antigos: antigos() });
  const b = await corpo(req);
  const texto = String(b.pasta ?? "").trim().replace(/^"+|"+$/g, "");
  if (!texto) return json(res, { erro: "diga a pasta do projeto" }, 400);
  // nome solto = projeto antigo que já está na pasta de vídeos
  const origem = /[\\/:]/.test(texto) ? resolve(texto) : dentro(RAIZ, texto);
  if (!existsSync(origem) || !statSync(origem).isDirectory()) return json(res, { erro: "não achei essa pasta" }, 400);
  if (!PARECE_PROJETO.some((f) => existsSync(join(origem, f))) && !partes(origem).length) return json(res, { erro: "essa pasta não parece um projeto de vídeo (sem narração, transcrição ou plano)" }, 400);
  let p = origem;
  if (dirname(origem) !== RAIZ) {
    // de fora: copia para a pasta de vídeos (o original fica intacto)
    p = dentro(RAIZ, limparNome(b.nome || basename(origem)));
    if (existsSync(p)) return json(res, { erro: `já existe um vídeo chamado "${basename(p)}"` }, 409);
    if (RAIZ.startsWith(origem + sep)) return json(res, { erro: "essa pasta contém a pasta de vídeos" }, 400);
    mkdirSync(RAIZ, { recursive: true });
    await cp(origem, p, { recursive: true });
    for (const f of [".job.json", ".job.log"]) rmSync(join(p, f), { force: true });
  }
  if (existsSync(join(p, MARCA))) return json(res, { erro: "esse vídeo já está na plataforma" }, 409);
  mkdirSync(join(p, "clipes"), { recursive: true });
  mkdirSync(join(p, "narracao-partes"), { recursive: true });
  if (!existsSync(join(p, "formato.json"))) {
    const f = FORMATOS[b.formato] ? b.formato : "16:9";
    gravar(join(p, "formato.json"), { formato: f, largura: FORMATOS[f][0], altura: FORMATOS[f][1] });
  }
  // molde que apontava para a pasta de outra instalação: usa o molde de mesmo nome desta
  const m = lerJson(join(p, "molde.json"));
  if (m?.nome && existsSync(join(MOLDES, m.nome, "molde.json"))) gravar(join(p, "molde.json"), { nome: m.nome, pasta: join(MOLDES, m.nome) });
  writeFileSync(join(p, MARCA), new Date().toISOString());
  return json(res, estado(basename(p)));
}

// ---- só esta página fala com o servidor: outro site aberto no navegador não pode mandar comandos (criar,
// apagar, rodar edição completa e gastar o Claude) nem ler os vídeos; Host errado = DNS rebinding.
let PORTA = 4777;
function origemConfiavel(req: IncomingMessage) {
  const hosts = [`localhost:${PORTA}`, `127.0.0.1:${PORTA}`];
  if (!hosts.includes(String(req.headers.host ?? "").toLowerCase())) return false;
  const origem = req.headers.origin;
  if (origem && !hosts.some((h) => origem.toLowerCase() === `http://${h}`)) return false;
  const site = req.headers["sec-fetch-site"];
  return !site || site === "same-origin" || site === "none";
}

// ---- utilidades http
function json(res: ServerResponse, dado: unknown, status = 200) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(dado));
}
const corpo = async (req: IncomingMessage) => {
  let s = "";
  for await (const c of req) {
    s += c;
    if (s.length > 5_000_000) throw new Error("pedido grande demais");
  }
  return s ? JSON.parse(s) : {};
};
const videos = () => (existsSync(RAIZ) ? readdirSync(RAIZ).filter((n) => existsSync(join(RAIZ, n, MARCA))) : []);

// vídeo com Range, para o player poder avançar
function servirVideo(req: IncomingMessage, res: ServerResponse, arquivo: string) {
  const tam = existsSync(arquivo) ? statSync(arquivo).size : 0;
  if (!tam) return json(res, { erro: "o vídeo ainda não está pronto" }, 404);
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
  if (!m) {
    res.writeHead(200, { "content-type": "video/mp4", "content-length": tam, "accept-ranges": "bytes" });
    return void createReadStream(arquivo).pipe(res);
  }
  const ini = m[1] ? Number(m[1]) : 0;
  const fim = Math.min(m[2] ? Number(m[2]) : tam - 1, tam - 1);
  res.writeHead(206, { "content-type": "video/mp4", "content-length": fim - ini + 1, "content-range": `bytes ${ini}-${fim}/${tam}`, "accept-ranges": "bytes" });
  createReadStream(arquivo, { start: ini, end: fim }).pipe(res);
}

async function rota(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const [, api, nome, acao] = url.pathname.split("/").map(decodeURIComponent);
  // volta do login da rede (Google, Instagram, TikTok): vem de outro site, então não passa na trava de origem;
  // quem garante é o "state" que só esta plataforma conhece (gerado no clique de conectar)
  const host = String(req.headers.host ?? "").toLowerCase();
  if (req.method === "GET" && api === "uploads" && nome === "volta" && [`localhost:${PORTA}`, `127.0.0.1:${PORTA}`].includes(host)) return rotaUploads(req, res, url, nome, acao, ctxUploads);
  if (!origemConfiavel(req)) return json(res, { erro: "pedido de fora da plataforma recusado" }, 403);

  // trava de acesso: sem passe, só a tela de entrar e as rotas dela
  if (api === "acesso" && req.method === "POST") {
    const b = await corpo(req);
    if (nome === "codigo") { const r = await pedirCodigo(String(b.email ?? "")); return json(res, r.dado, r.status); }
    if (nome === "entrar") { const r = await entrar(String(b.email ?? ""), String(b.codigo ?? "")); return json(res, r.dado.erro ? r.dado : { ok: true }, r.status); }
    if (nome === "sair") return sair(), json(res, { ok: true });
  }
  const email = await liberado();
  if (url.pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return void res.end(readFileSync(email ? PAGINA : ENTRAR));
  }
  if (!email) return json(res, { erro: "entre com o e-mail da compra" }, 401);
  if (url.pathname === "/cortes.js" || url.pathname === "/editor.js" || url.pathname === "/estudio.js" || url.pathname === "/show.js" || url.pathname === "/calendario.js") {
    res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" });
    return void res.end(readFileSync(resolve(`src/plataforma${url.pathname}`)));
  }
  if (api === "acesso") return json(res, { email, trava: !!porteiro() });
  if (api === "moldes") return rotaMoldes(req, res, url, nome, acao);
  if (api === "roteiro") return rotaRoteiro(req, res, nome);
  if (api === "ideias") {
    // ideias de vídeos da pessoa (aba Ideias): a lista inteira vai e volta; arquivo do cliente, fora da atualização
    if (req.method === "PUT") {
      const b = await corpo(req);
      const l = (Array.isArray(b) ? b : []).map((i) => ({ id: String(i.id ?? Date.now()), titulo: String(i.titulo ?? "").trim(), nota: String(i.nota ?? ""), status: String(i.status ?? "ideia"), criado: String(i.criado ?? new Date().toISOString()) }));
      gravar(IDEIAS, l);
    }
    return json(res, lerJson(IDEIAS, []));
  }
  if (api === "ia") return rotaIa(req, res, nome);
  if (api === "importar") return rotaImportar(req, res);
  if (api === "uploads") return rotaUploads(req, res, url, nome, acao, ctxUploads);
  if (api === "cortes") return rotaCortes(req, res, url, nome, acao, ctxCortes);
  if (api === "aovivo") return rotaAoVivo(req, res, nome, acao, { json, corpo });
  if (api === "acervo") return rotaAcervo(req, res, url, nome, acao, { json, servirVideo, corpo });
  if (api === "cerebro") {
    // cérebro: o que o AINCRAD sabe (base do zip), o que aprendeu aqui, os ajustes que ele mesmo mudou e o histórico
    const cb = await import("../cerebro/cerebro.ts");
    if (req.method === "POST" && nome === "desfazer") { const b = await corpo(req); return json(res, { ok: cb.desfazerAjuste(String(b.chave ?? "") as "musica_volume" | "corte_max_s") }); }
    if (req.method === "POST") { const b = await corpo(req); const t = String(b.texto ?? "").trim(); if (t.length < 8) return json(res, { erro: "escreva a regra (pelo menos uma frase curta)" }, 400); cb.ensinar(t, "manual", (cb.SECOES as readonly string[]).includes(b.secao) ? b.secao : undefined); }
    if (req.method === "DELETE") { const b = await corpo(req); cb.esquecer(String(b.texto ?? "")); }
    return json(res, { base: cb.regrasBase(), aprendidas: cb.regrasAprendidas(), ajustes: cb.lerAjustes(), historico: cb.lerHistorico(30) });
  }
  if (api === "conselhos") return json(res, CONSELHOS.map(({ id, nome }) => ({ id, nome })));
  if (api !== "api") return json(res, { erro: "não achei" }, 404);

  if (!nome) {
    if (req.method === "POST") {
      const b = await corpo(req);
      const n = limparNome(b.nome);
      const p = dentro(RAIZ, n);
      const tam = FORMATOS[b.formato];
      if (!tam) return json(res, { erro: "escolha o formato do vídeo" }, 400);
      if (existsSync(p)) return json(res, { erro: "já existe um vídeo com esse nome" }, 409);
      mkdirSync(join(p, "clipes"), { recursive: true });
      mkdirSync(join(p, "narracao-partes"));
      writeFileSync(join(p, MARCA), new Date().toISOString());
      gravar(join(p, "formato.json"), { formato: b.formato, largura: tam[0], altura: tam[1] });
      return json(res, estado(n));
    }
    // só os vídeos criados pela plataforma, os mais novos primeiro; os projetos antigos ficam fora da lista
    return json(res, videos().sort((a, b) => statSync(join(RAIZ, b)).mtimeMs - statSync(join(RAIZ, a)).mtimeMs));
  }

  const p = dentro(RAIZ, nome);
  if (!existsSync(join(p, MARCA))) return json(res, { erro: "vídeo não existe" }, 404);
  // apagar o vídeo inteiro (pasta do projeto); só vídeo da plataforma e sem comando rodando
  if (req.method === "DELETE" && !acao) {
    if (jobs.get(nome)?.rodando) return json(res, { erro: "espere o comando deste vídeo terminar" }, 409);
    rmSync(p, { recursive: true, force: true });
    jobs.delete(nome);
    return json(res, { ok: true });
  }

  if (acao === "upload" && req.method === "PUT") {
    // ?tipo=narracao|clipe&arquivo=nome.ext ; o corpo é o arquivo cru (sem limite de tamanho)
    const tipo = url.searchParams.get("tipo");
    const arq = (url.searchParams.get("arquivo") ?? "").replace(/[\\/:*?"<>|]+/g, "_");
    const ok = tipo === "narracao" ? AUDIO.test(arq) || VIDEO.test(arq) : tipo === "clipe" && VIDEO.test(arq);
    if (!arq || !ok) return json(res, { erro: `tipo de arquivo não aceito: ${extname(arq) || arq}` }, 400);
    const pasta = join(p, tipo === "narracao" ? "narracao-partes" : "clipes");
    mkdirSync(pasta, { recursive: true });
    return receberArquivo(req, res, join(pasta, arq), () => json(res, estado(nome)));
  }
  if (acao === "cancelar" && req.method === "POST") {
    // para o comando do vídeo e os processos que ele abriu (render, ffmpeg); o que já estava pronto fica
    const job = jobs.get(nome);
    if (!job?.rodando) return json(res, { erro: "não tem nada rodando neste vídeo" }, 400);
    job.cancelado = true;
    anexarLog(nome, job, "\n■ cancelado pela pessoa\n");
    terminarJob(nome, job, { codigo: -1 });
    const c = filhos.get(nome);
    if (c?.pid) {
      if (process.platform === "win32") spawn("taskkill", ["/PID", String(c.pid), "/T", "/F"], { windowsHide: true });
      else c.kill("SIGKILL");
    }
    filhos.delete(nome);
    return json(res, estado(nome));
  }
  if (acao === "rodar" && req.method === "POST") {
    if (jobs.get(nome)?.rodando) return json(res, { erro: "já tem um comando rodando neste vídeo" }, 409);
    const { comando, semParar, segundos } = await corpo(req);
    rodar(nome, comandoDe(nome, comando, !!semParar, Number(segundos) || 0), comando);
    return json(res, estado(nome));
  }
  if (acao === "custo") {
    // quanto a edição completa costuma gastar do Claude (média dos custo.jsonl de vídeos e moldes anteriores);
    // resposta já guardada no projeto não gasta de novo
    const prev = preverCusto(historicoDeCusto([RAIZ, MOLDES]));
    const pontos = ["fala", ...(clipes(p).length ? ["clipes"] : []), "plano", "plano_correcao", "briefing"].filter((k) => prev[k]);
    return json(res, { usd: pontos.reduce((s, k) => s + prev[k].usd, 0), tokens: pontos.reduce((s, k) => s + prev[k].tokens, 0), pontos: pontos.length, amostras: pontos.length ? Math.min(...pontos.map((k) => prev[k].vezes)) : 0 });
  }
  if (acao === "aprovar" && req.method === "POST") {
    if (!existsSync(join(p, "briefing.md"))) return json(res, { erro: "ainda não tem briefing" }, 400);
    gravar(join(p, "briefing-aprovado.json"), { data: new Date().toISOString(), por: "plataforma" });
    return json(res, estado(nome));
  }
  if (acao === "render3d" && req.method === "PUT") {
    // realismo do 3D: lowpoly (Three.js), realista (texturas CC0 do Poly Haven) ou blender
    const { qualidade } = await corpo(req);
    if (!QUALIDADES_3D.includes(qualidade)) return json(res, { erro: "realismo inválido" }, 400);
    gravar(join(p, "render3d.json"), { qualidade });
    return json(res, estado(nome));
  }
  if (acao === "molde" && req.method === "PUT") {
    // o projeto guarda só o nome e a pasta; o Claude lê o molde de lá (regras e medida sempre atuais)
    const { molde } = await corpo(req);
    if (!molde) rmSync(join(p, "molde.json"), { force: true });
    else gravar(join(p, "molde.json"), { nome: molde, pasta: acharMolde(molde) });
    return json(res, estado(nome));
  }
  if (acao === "pedidos") {
    // pedidos antes do vídeo: conselhos marcados e texto livre; "sempre" grava no molde (vale para todo vídeo dele)
    const escolhido = lerJson(join(p, "molde.json"));
    const arqMolde = escolhido?.pasta ? join(escolhido.pasta, "molde.json") : "";
    const doMolde = arqMolde ? lerJson(arqMolde) : null;
    if (req.method === "PUT") {
      const b = await corpo(req);
      const conselhos = (Array.isArray(b.conselhos) ? b.conselhos : []).map(String).filter((c: string) => CONSELHOS.some((x) => x.id === c));
      const texto = String(b.texto ?? "").trim();
      if (b.sempre) {
        if (!doMolde) return json(res, { erro: "escolha um molde antes, em Formato e molde" }, 400);
        gravar(arqMolde, { ...doMolde, conselhos: [...new Set([...(doMolde.conselhos ?? []), ...conselhos])], pedidos: [doMolde.pedidos, texto].filter(Boolean).join("\n"), atualizado: new Date().toISOString() });
        rmSync(join(p, "pedidos.json"), { force: true });
      } else gravar(join(p, "pedidos.json"), { conselhos, texto });
    }
    const m = arqMolde ? lerJson(arqMolde) : null;
    return json(res, { video: lerJson(join(p, "pedidos.json"), { conselhos: [], texto: "" }), molde: m ? { nome: m.nome, conselhos: m.conselhos ?? [], pedidos: m.pedidos ?? "" } : null });
  }
  if (acao === "frases") {
    const f = join(p, baseFala(p));
    if (!existsSync(f)) return json(res, []);
    return json(res, dividirEmFrases(palavrasDe(EsquemaTranscricao.parse(lerJson(f)))).map(({ id, de_s, ate_s, texto }) => ({ id, de_s, ate_s, texto })));
  }
  if (acao === "obrigatorios" && req.method === "PUT") {
    const { clipes: lista } = await corpo(req);
    gravar(join(p, "obrigatorios.json"), { base: baseFala(p), clipes: lista });
    return json(res, estado(nome));
  }
  if (acao === "cenas") {
    // cenas + pedidos de ajuste já feitos, para o briefing cena a cena
    const plano = lerJson(join(p, "cenas.json"));
    const quadros = lista(join(p, "briefing-quadros"), /\.jpg$/).map((f) => f.slice(0, -4));
    return json(res, { cenas: plano?.cenas ?? [], quadros, ajustes: lerJson(join(p, "ajustes-briefing.json"), { geral: "", cenas: {} }) });
  }
  if (acao === "ajustes" && req.method === "PUT") {
    const b = await corpo(req);
    const cenas = Object.fromEntries(Object.entries(b.cenas ?? {}).filter(([, v]) => String(v).trim()));
    gravar(join(p, "ajustes-briefing.json"), { data: new Date().toISOString(), geral: String(b.geral ?? ""), cenas });
    // pedir ajuste desfaz a aprovação
    rmSync(join(p, "briefing-aprovado.json"), { force: true });
    return json(res, estado(nome));
  }
  if (acao === "quadro") {
    // imagem de uma cena do briefing (briefing-quadros/<id>.jpg)
    const id = (url.searchParams.get("id") ?? "").replace(/[^\w-]/g, "");
    const f = join(p, "briefing-quadros", `${id}.jpg`);
    if (!id || !existsSync(f)) return json(res, { erro: "sem imagem" }, 404);
    res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "no-store" });
    return void createReadStream(f).pipe(res);
  }
  // direção do vídeo (tratamento: estrutura, arco, clímax, eco, batidas) para mostrar acima das cenas
  if (acao === "tratamento") {
    const f = join(p, "tratamento.md");
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    return void res.end(existsSync(f) ? readFileSync(f) : "");
  }
  if (acao === "briefing") {
    const f = join(p, "briefing.md");
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    return void res.end(existsSync(f) ? readFileSync(f) : "");
  }
  if (acao === "pasta" && req.method === "POST") {
    // abre a pasta do vídeo no Explorador, com o arquivo já selecionado (a plataforma roda no PC da pessoa)
    const f = url.searchParams.get("f");
    if (f !== "previa.mp4" && f !== "final.mp4") return json(res, { erro: "vídeo inválido" }, 400);
    const arq = videoPronto(p, f);
    if (!existsSync(arq)) return json(res, { erro: "o vídeo ainda não está pronto" }, 404);
    // caminho real (projetos/ é um atalho para outro disco) e, no Windows, o /select com o caminho entre aspas sem o
    // Node reescrever as aspas: com espaço no caminho, o Explorador abria outra pasta
    const real = realpathSync(arq);
    if (process.platform === "win32") spawn("explorer.exe", [`/select,"${real}"`], { detached: true, stdio: "ignore", windowsVerbatimArguments: true }).on("error", () => {}).unref();
    else spawn(process.platform === "darwin" ? "open" : "xdg-open", process.platform === "darwin" ? ["-R", real] : [dirname(real)], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
    return json(res, { ok: true });
  }
  if (acao === "video") {
    const f = url.searchParams.get("f");
    if (f !== "previa.mp4" && f !== "final.mp4") return json(res, { erro: "vídeo inválido" }, 400);
    if (req.method === "DELETE") {
      // apaga o vídeo pronto e o bruto dele (a narração, o plano e o briefing ficam)
      if (jobs.get(nome)?.rodando) return json(res, { erro: "espere o comando deste vídeo terminar" }, 409);
      const bruto = f === "previa.mp4" ? "previa_bruta.mp4" : "bruto.mp4";
      for (const a of [videoPronto(p, f), join(p, "montagem", bruto)]) rmSync(a, { force: true });
      return json(res, estado(nome));
    }
    return servirVideo(req, res, videoPronto(p, f));
  }
  return json(res, estado(nome));
}

// o que a aba Uploads precisa da plataforma: os vídeos prontos e as utilidades http
const ctxUploads = {
  porta: () => PORTA,
  corpo, json,
  // vídeos com final ou prévia prontos, os mais novos primeiro
  prontos: () => videos().map((n) => ({ nome: n, pasta: join(RAIZ, n), arquivos: ["final.mp4", "previa.mp4"].filter((f) => existsSync(videoPronto(join(RAIZ, n), f))).map((f) => ({ f, arquivo: videoPronto(join(RAIZ, n), f), quando: mtime(videoPronto(join(RAIZ, n), f)) })) })).filter((v) => v.arquivos.length).sort((a, b) => b.arquivos[0].quando - a.arquivos[0].quando),
  pasta: (n: string) => { const p = dentro(RAIZ, n); if (!existsSync(join(p, MARCA))) throw new Error("vídeo não existe"); return p; },
  videoPronto,
};

// o que a aba Cortes precisa: o mesmo executor dos vídeos (log, andamento, cancelar) e as utilidades http
function cancelarJob(nome: string) {
  const job = jobs.get(nome);
  if (!job?.rodando) return false;
  job.cancelado = true;
  anexarLog(nome, job, "\n■ cancelado pela pessoa\n");
  terminarJob(nome, job, { codigo: -1 });
  const c = filhos.get(nome);
  if (c?.pid) {
    if (process.platform === "win32") spawn("taskkill", ["/PID", String(c.pid), "/T", "/F"], { windowsHide: true });
    else c.kill("SIGKILL");
  }
  filhos.delete(nome);
  return true;
}
const ctxCortes = { json, corpo, rodar, job: (n: string) => jobs.get(n) ?? null, cancelar: cancelarJob, servirVideo, receberArquivo };

export function iniciarPlataforma(porta = 4777) {
  PORTA = porta;
  instalarProntos();
  carregarJobs();
  iniciarAgenda();
  // erro solto (ex.: o navegador fecha o vídeo no meio do envio) só vai para o log
  process.on("uncaughtException", (e) => console.error("erro:", e));
  // erro numa requisição nunca derruba o servidor (e a montagem que ele estiver rodando)
  createServer((req, res) => rota(req, res).catch((e) => (res.headersSent ? res.end() : json(res, { erro: String(e.message ?? e) }, 500)))).listen(porta, "127.0.0.1", () =>
    console.log(`AINCRAD em http://localhost:${porta}`),
  );
}
