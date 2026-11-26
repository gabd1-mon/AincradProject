// Linha de produção: o código roda a sequência e chama o Claude só nos 4 pontos de decisão (fala, clipes,
// plano, briefing). A 1ª parte para no briefing; só com --aprovado monta e avalia.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { terrenosDoPlano } from "./terreno.ts";
import { lerTratamento, pedidoTratamento, trilhaDoArco, tratamentoMd, type Tratamento } from "./tratamento.ts";
import { briefingCinema, montarCinema } from "../cinema/producao.ts";
import { aprendizadoNoPedido } from "./aprendizado.ts";
import { join, resolve } from "node:path";
import { EsquemaCatalogo, type Catalogo } from "../catalogo/catalogar.ts";
import { dividirEmFrases } from "../fala/frases.ts";
import { EsquemaTranscricao, palavrasDe, type Palavra } from "../fala/transcrever.ts";
import { carregarModo } from "../modos.ts";
import { briefing } from "../plano/briefing.ts";
import { EsquemaPlano, type Plano } from "../plano/esquema.ts";
import { validarPlano } from "../plano/validar.ts";
import type { Perfil } from "../perfil.ts";
import { blocoFixo, blocoMolde } from "./regras.ts";
import { expandir, ajustarClipes, ajustarRitmo, ritmoPorFrase } from "./compacto.ts";
import { totalTokens, type Chamador, type Uso } from "./claude.ts";
import { aplicarRemendo, consertar, consertarLista, numerarLista, reaproveitar } from "./economia.ts";
import { createHash } from "node:crypto";
import { rmSync } from "node:fs";
import { analisarPedidos, lerPedidos, pedidosNoBriefing, pedidosNoPedido } from "./pedidos.ts";
import { elencoDoVideo, elencoNoBriefing, elencoNoPedido, idsDoElenco, type Elenco } from "../modelos3d/elenco.ts";
import { cerebroPara } from "../cerebro/cerebro.ts";

const CLI = join(import.meta.dirname, "..", "cli.ts");
const json = (o: unknown) => JSON.stringify(o, null, 1);

/** Pega o 1º JSON (objeto ou lista) da resposta, mesmo com cerca de código em volta. */
export const extrairJson = (t: string) => {
  const ini = t.search(/[[{]/);
  if (ini < 0) throw new Error(`a resposta não tem JSON: ${t.slice(0, 200)}`);
  // o 1º JSON fechado (a IA às vezes escreve mais coisa depois dele): conta chaves fora de string
  let nivel = 0, str = false, esc = false;
  for (let i = ini; i < t.length; i++) {
    const ch = t[i];
    if (str) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') str = false; continue; }
    if (ch === '"') str = true;
    else if (ch === "{" || ch === "[") nivel++;
    else if ((ch === "}" || ch === "]") && --nivel === 0) return JSON.parse(t.slice(ini, i + 1));
  }
  return JSON.parse(t.slice(ini, Math.max(t.lastIndexOf("}"), t.lastIndexOf("]")) + 1));
};

export interface Opcoes {
  projeto: string;
  clipes?: string;
  chamar: Chamador;
  aprovado?: boolean;
  /** pede um plano novo mesmo se o plano guardado ainda serve */
  novoPlano?: boolean;
  aviso?: (m: string) => void;
  /** troca em teste; por padrão roda o comando de verdade */
  rodar?: (cmd: string, args: string[]) => void;
}

/** Narração em partes (narracao_1.m4a, narracao_2.m4a...) ou em outro formato vira um narracao.wav só. */
export function juntarAudio(projeto: string, rodar: (c: string, a: string[]) => void) {
  const saida = join(projeto, "narracao.wav");
  if (existsSync(saida)) return;
  const arquivos = readdirSync(projeto);
  const partes = arquivos.filter((f) => /^narracao[-_ ]?\d+\.(m4a|mp3|wav|aac)$/i.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (partes.length) {
    const lista = join(projeto, "partes.txt");
    writeFileSync(lista, partes.map((p) => `file '${resolve(projeto, p).replace(/\\/g, "/")}'`).join("\n"));
    return rodar("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", lista, "-ar", "48000", "-ac", "1", saida]);
  }
  const unico = arquivos.find((f) => /^narracao\.(m4a|mp3|aac)$/i.test(f));
  if (!unico) throw new Error(`sem áudio de narração em ${projeto}`);
  rodar("ffmpeg", ["-y", "-i", join(projeto, unico), "-ar", "48000", "-ac", "1", saida]);
}

/** Fala numerada: marcador [n] antes da 1ª palavra de cada frase e a cada 3 palavras (onde uma cena pode começar). */
export function falaNumerada(palavras: Palavra[]): string {
  return dividirEmFrases(palavras)
    .map((f) => {
      const out: string[] = [];
      for (let i = f.primeira; i <= f.ultima; i++) out.push(((i - f.primeira) % 3 === 0 ? `[${i}]` : "") + palavras[i].palavra);
      return out.join(" ");
    })
    .join("\n");
}

export const catalogoCompacto = (c: Catalogo) => c.clipes.map((x, n) => `${n}|${Math.round(x.duracao_s)}s|${x.descricao}|${x.etiquetas.join(",")}`).join("\n");

export async function produzir(o: Opcoes): Promise<Record<string, Uso>> {
  const { projeto, chamar } = o;
  const av = o.aviso ?? (() => {});
  const arq = (n: string) => join(projeto, n);
  const rodar = o.rodar ?? ((c, a) => void execFileSync(c, a, { stdio: ["ignore", "ignore", "inherit"], windowsHide: true }));
  const cli = (cmd: string, ...a: string[]) => rodar("node", [CLI, cmd, ...a, "--projeto", projeto]);
  const usos: Record<string, Uso> = {};
  // molde escolhido na plataforma AINCRAD: com o kit dele (campo "modo"), o Claude planeja só com as peças e as
  // regras do molde, sem nada do estilo de futebol; sem molde, é o documentário de futebol
  const escolhido = existsSync(arq("molde.json")) ? JSON.parse(readFileSync(arq("molde.json"), "utf8")) : null;
  const molde = escolhido?.pasta && existsSync(join(escolhido.pasta, "molde.json")) ? JSON.parse(readFileSync(join(escolhido.pasta, "molde.json"), "utf8")) : null;
  // o molde pode limitar as peças do kit (ex.: 3D Poly só usa o animal 3D): o plano e o validador só aceitam essas
  const base = carregarModo(molde?.modo ?? "fut");
  const so: string[] | undefined = Array.isArray(molde?.pecas) && molde.pecas.length ? molde.pecas : undefined;
  const modo = so
    ? { ...base, graficos: { modelos: base.graficos.modelos.filter((m) => so.includes(m)) }, pecas: Object.fromEntries(Object.entries(base.pecas ?? {}).filter(([m]) => so.includes(m))) }
    : base;
  let regras = molde?.modo ? blocoMolde(modo, molde) : blocoFixo();
  // cérebro do AINCRAD (a fatia dos vídeos narrados: regras validadas + o que ele aprendeu)
  { const cb = cerebroPara("narrado", 1600); if (cb) regras += `\n\nCÉREBRO DO AINCRAD (siga; [aprendido] vence o resto)\n${cb}`; }
  // kit dos moldes de referência: a ficha de estilo e se a narração tem o vídeo da pessoa (aí ela é a base)
  const extraLivre = () => {
    const ficha = escolhido?.pasta && existsSync(join(escolhido.pasta, "tema.json")) ? JSON.parse(readFileSync(join(escolhido.pasta, "tema.json"), "utf8")) : null;
    const dir = arq("narracao-partes");
    const partes = existsSync(dir) ? readdirSync(dir) : [];
    const temVideo = partes.length === 1 && /\.(mp4|mov|mkv|webm|m4v)$/i.test(partes[0]);
    return `ESTILO DA REFERÊNCIA: ${ficha?.descricao ?? "(sem ficha)"}\nVÍDEO DA PESSOA: ${temVideo ? "sim. Use lv_pessoa como base (cerca de metade das cenas), intercalando com os motions de texto nas frases fortes." : "não. Não use lv_pessoa; só motions de texto e número."}`;
  };
  const decidir = async (ponto: string, tarefa: string, ler?: string[]) => {
    const r = await chamar({ ponto, regras, tarefa, ler, novo: o.novoPlano && ponto === "plano" });
    usos[ponto] = r.uso;
    av(`${ponto}: ${totalTokens(r.uso)} tokens`);
    return r.texto;
  };

  if (o.aprovado) {
    if (!existsSync(arq("briefing.md"))) throw new Error("sem briefing.md: rode produzir sem --aprovado primeiro (briefing antes de qualquer render)");
    // estilo de cinema: o render é o do motor dele (build.sh), não o do Remotion
    if (existsSync(arq("estilo.json"))) {
      await montarCinema(projeto, av);
      return usos;
    }
    cli("montar");
    cli("avaliar");
    return usos;
  }

  // 1. áudio → transcrição → erros da fala (decisão 1) → decupagem
  juntarAudio(projeto, rodar);
  if (!existsSync(arq("transcricao.json"))) rodar("node", [CLI, "transcrever", arq("narracao.wav"), "--projeto", projeto]);
  if (!existsSync(arq("narracao_decupada.wav"))) {
    const r = extrairJson(await decidir("fala", `Fala transcrita (tempo mm:ss,d). Aponte só erros certos: nome ou número mal ouvido, tomada repetida, frase errada, teste de microfone.\nResponda JSON: {"correcoes":{"errado":"certo"},"cortes":[{"de":seg,"ate":seg,"motivo":""}]} (cortes no tempo do áudio original; fica a última tomada limpa).\n\n${readFileSync(arq("fala.md"), "utf8")}`));
    writeFileSync(arq("correcoes.json"), json(r.correcoes ?? {}));
    writeFileSync(arq("edl.json"), json({ cortes: r.cortes ?? [] }));
    cli("decupar");
  }

  // 2. clipes → descrição (decisão 2): só os sem descrição, em lotes de 8 folhas
  if (o.clipes) cli("catalogar", resolve(o.clipes));
  // sem clipes, o catálogo fica vazio (vídeo só de gráficos)
  const cat = existsSync(arq("catalogo.json")) ? EsquemaCatalogo.parse(JSON.parse(readFileSync(arq("catalogo.json"), "utf8"))) : { versao: 1 as const, pasta: resolve(arq("clipes")), clipes: [] };
  const sem = cat.clipes.map((c, n) => ({ c, n })).filter((x) => !x.c.descricao);
  for (let i = 0; i < sem.length; i += 8) {
    const lote = sem.slice(i, i + 8);
    const t = await decidir("clipes", `Olhe cada folha de quadros (Read) e descreva o clipe. Texto de outro canal gravado no clipe: avise na descrição.\nResponda JSON: [{"n":número,"descricao":"Assunto curto: o que aparece","etiquetas":["quem","o quê"]}]\n\n${lote.map((x) => `${x.n}: ${resolve(x.c.folha)}`).join("\n")}`, [resolve(arq("folhas-clipes"))]);
    for (const d of extrairJson(t)) Object.assign(cat.clipes[d.n], { descricao: d.descricao, etiquetas: d.etiquetas ?? [] });
  }
  writeFileSync(arq("catalogo.json"), json(cat));

  // 3. plano compacto (decisão 3) → expande → valida (1 correção se der erro)
  const t = EsquemaTranscricao.parse(JSON.parse(readFileSync(arq("transcricao_decupada.json"), "utf8")));
  const palavras = palavrasDe(t);
  const perfil = modo.perfil_estilo && existsSync(modo.perfil_estilo) ? (JSON.parse(readFileSync(modo.perfil_estilo, "utf8")) as Perfil) : null;
  const nomes = cat.clipes.map((c) => c.arquivo);
  // ritmo e transições do molde (ex.: 3D Poly: cena de 1,6 s ou mais, só corte e zoom) valem no código, sem depender do Claude
  // molde com kit: troca de cena só na troca de frase, com o ritmo do molde; sem kit, só as transições e o mínimo
  // início de frase = palavra depois de ponto, ! ou ? (pausa ou vírgula no meio não conta: a ideia continua)
  // molde com corte por oração (3D Explicativo): também depois de vírgula/; e antes de "que", "mas", "quando"...
  const porOracao = (molde?.ritmo as { corte?: string } | undefined)?.corte === "oracao";
  const ORACAO = /^(que|mas|quando|enquanto|porque|pois|porém|como|onde|já|e)$/i;
  const frasesFala = palavras.filter((p, i) => i === 0 || /[.!?…]$/.test(palavras[i - 1].palavra.trim())).map((p) => ({ de_s: p.inicio }));
  // a troca é na frase; a oração só entra para partir uma frase maior que o máximo do molde
  const oracoesFala = porOracao ? palavras.filter((p, i) => i > 1 && (/[,;:]$/.test(palavras[i - 1].palavra.trim()) || ORACAO.test(p.palavra.trim().replace(/[^\p{L}]/gu, "")))).map((p) => ({ de_s: p.inicio })) : [];
  // o elenco (definido mais abaixo, antes do plano) entra no conserto das cenas e no validador
  const reNomes = (nomes: string[]) => new RegExp(nomes.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/-/g, "[- ]?")).join("|"), "i");
  const consertoDoElenco = () => (elenco ? {
    principal: elenco.personagens.find((e) => e.principal)?.id,
    objetos: Object.fromEntries(elenco.personagens.filter((e) => e.tipo === "objeto").map((e) => [e.id, reNomes(e.nomes)])),
    habitat: Object.fromEntries(elenco.personagens.filter((e) => e.habitat).map((e) => [e.id, e.habitat!])),
    acoes: Object.fromEntries(elenco.personagens.filter((e) => e.tipo === "animal").map((e) => [e.id, e.acoes ?? ["parado"]])),
    // personagem que não é o principal e a fala chama pelo nome ("seu amigo"): entra como companheiro
    animais: Object.fromEntries(elenco.personagens.filter((e) => e.tipo === "animal" && !e.principal).map((e) => [e.id, reNomes(e.nomes)])),
  } : undefined);
  const elencoValidar = () => (elenco ? { ...idsDoElenco(elenco), nomes: Object.fromEntries(elenco.personagens.map((e) => [e.id, e.nomes])) } : undefined);
  const expandirLista = (lista: string): Plano => {
    const max = modo.avaliacao.max_plano_clipe_s ?? 3;
    // erros mecânicos (nome de peça quase certo, clipe que acaba antes da cena) o código conserta sem chamar o Claude
    const p = consertar(ajustarClipes(expandir(consertarLista(lista, modo.graficos.modelos), palavras, nomes, t.duracao_s, "narracao_decupada.wav", modo.nome), cat, max), modo.graficos.modelos, (a) => cat.clipes.find((c) => c.arquivo === a)?.duracao_s, max);
    // todo molde com kit troca na frase e tem ritmo mínimo de 2 s / máximo de 8 s (lição geral), se o molde não disser outro
    return molde?.modo ? ritmoPorFrase(p, frasesFala, palavras, { ...molde, ritmo: { cena_min_s: 2, cena_max_s: 8, ...molde.ritmo } }, oracoesFala, consertoDoElenco()) : ajustarRitmo(p, molde ?? {});
  };
  // tratamento (direção) antes do plano, nos moldes com kit: uma vez por fala (guardado); o plano, a trilha e os
  // efeitos seguem o arco, o clímax e as batidas dele
  // pedidos da pessoa (conselhos marcados e texto livre, do vídeo e do molde): o texto livre vira um jeito de fazer
  // com o que o editor tem (e, se for o vídeo inteiro, um acabamento na montagem)
  const pedidos = lerPedidos(projeto, molde);
  if (!pedidos.texto) rmSync(arq("pedidos-analise.json"), { force: true });
  const analise = await analisarPedidos(projeto, pedidos, Object.entries(modo.pecas ?? {}).map(([n, p]) => `- ${n}: ${p.descricao}`).join("\n") || modo.graficos.modelos.join(", "), chamar, (u) => (usos.pedidos = u));
  const blocoPedidos = pedidosNoPedido(pedidos, analise);
  const pedidosMd = pedidosNoBriefing(pedidos, analise);
  let trat: Tratamento | null = null;
  if (molde?.modo || molde?.cinema) {
    const chaveFala = createHash("sha256").update(falaNumerada(palavras)).digest("hex").slice(0, 16);
    const velho = existsSync(arq("tratamento.json")) ? JSON.parse(readFileSync(arq("tratamento.json"), "utf8")) : null;
    if (velho?.chave === chaveFala && !o.novoPlano) trat = velho.tratamento as Tratamento;
    else {
      trat = lerTratamento(extrairJson(await decidir("tratamento", `${pedidoTratamento()}${blocoPedidos}\n\nFALA (marcador [n] = número da palavra):\n${falaNumerada(palavras)}`)), palavras);
      writeFileSync(arq("tratamento.json"), json({ chave: chaveFala, tratamento: trat }));
    }
    writeFileSync(arq("tratamento.md"), tratamentoMd(trat, palavras) + "\n");
  }
  // ELENCO 3D (moldes com animal 3D): a IA lista o bicho do vídeo e o que a fala cita; cada um ganha um modelo baixado
  // só para este vídeo (exato ou parecido de verdade, nunca outro bicho). A lista de animais/objetos/ações das regras
  // passa a ser a do elenco (antes era fixa e o plano punha um gato no lugar do macaco)
  let elenco: Elenco | null = null;
  if (modo.pecas?.lv_animal3d) {
    elenco = await elencoDoVideo(projeto, palavras.map((p) => p.palavra).join(" "), chamar, regras, usos, av, o.novoPlano);
    const ids = idsDoElenco(elenco);
    const principal = elenco.personagens.find((e) => e.principal)!;
    const acoes = [...new Set(elenco.personagens.filter((e) => e.tipo === "animal").flatMap((e) => e.acoes ?? ["parado"]))];
    const peca = modo.pecas.lv_animal3d;
    modo.pecas = { ...modo.pecas, lv_animal3d: { ...peca, dados: { ...peca.dados,
      modelo3d: `${ids.animais.map((a) => `"${a}"`).join("|")} — "${principal.id}" é o bicho do vídeo: ele aparece em TODA cena com animal (os outros só na cena em que a fala cita); pode faltar só nas câmeras sem animal`,
      acao: `${acoes.join("|")} (só as que o bicho da cena sabe fazer, ver ELENCO; bater = segura a pedra com as duas mãos e bate na castanha em cima do tronco)`,
      objeto3d: `${ids.objetos.join("|")} (opcional, SÓ quando a fala nomeia a coisa naquela cena)`,
    } } };
    regras = blocoMolde(modo, molde);
  }
  // molde com motor de cinema: o Claude (agente) adapta o projeto do estilo à fala; o briefing é o TREATMENT dele
  if (molde?.cinema && trat) {
    await briefingCinema(projeto, String(molde.cinema), trat, tratamentoMd(trat, palavras), palavras[palavras.length - 1]?.fim ?? 0, chamar, (u) => (usos.estilo = u), av);
    return usos;
  }
  // pedidos que a pessoa escreveu no briefing anterior (plataforma: ajustes-briefing.json) valem como ordem no plano
  // novo, com a fala da cena antiga (o id da cena muda de um plano para o outro)
  function ajustesNoPedido(): string {
    const aj = existsSync(arq("ajustes-briefing.json")) ? JSON.parse(readFileSync(arq("ajustes-briefing.json"), "utf8")) : null;
    if (!aj) return "";
    const velhas: { id: string; fala?: string }[] = existsSync(arq("cenas.json")) ? JSON.parse(readFileSync(arq("cenas.json"), "utf8")).cenas ?? [] : [];
    const porCena = Object.entries((aj.cenas ?? {}) as Record<string, string>).filter(([, t]) => String(t).trim()).map(([id, t]) => `- na fala "${velhas.find((c) => c.id === id)?.fala ?? id}": ${t}`);
    if (!String(aj.geral ?? "").trim() && !porCena.length) return "";
    return `\n\nPEDIDOS DA PESSOA (ordens; cada um vale para a cena com essa fala):${String(aj.geral ?? "").trim() ? `\n- geral: ${aj.geral}` : ""}${porCena.length ? `\n${porCena.join("\n")}` : ""}`;
  };
  // molde sem kit próprio: as regras dele entram no pedido do plano (no molde com kit, já estão nas regras)
  const resto = `CLIPES (n|duração|descrição|etiquetas):\n${catalogoCompacto(cat) || "(nenhum: use só gráficos)"}` +
    (modo.composicao === "estilo-livre" ? `\n\n${extraLivre()}` : "") +
    (molde?.regras && !molde.modo ? `\n\nMOLDE "${molde.nome}" (estilo de edição; estas regras são ordens):\n${molde.regras}` : "") +
    (trat ? `\n\nTRATAMENTO (o plano segue isto: arco, clímax, eco e as batidas na palavra certa):\n${tratamentoMd(trat, palavras)}` : "") +
    (elenco ? `\n\n${elencoNoPedido(elenco)}` : "") +
    blocoPedidos +
    aprendizadoNoPedido(projeto) +
    ajustesNoPedido();
  const contexto = `FALA (marcador [n] = palavra onde uma cena pode começar):\n${falaNumerada(palavras)}\n\n${resto}`;
  // plano guardado: com as mesmas regras e clipes, as cenas da fala que não mudou ficam; o Claude planeja só o trecho novo
  const chave = createHash("sha256").update(regras + resto).digest("hex").slice(0, 24);
  const guardadoPlano = !o.novoPlano && existsSync(arq("plano_base.json")) ? JSON.parse(readFileSync(arq("plano_base.json"), "utf8")) : null;
  const novas = palavras.map((p) => p.palavra);
  let lista: string;
  // plano feito ou remendado agora (o guardado sem mudança não passa de novo pela revisão)
  let planoMudou = true;
  if (guardadoPlano?.chave === chave) {
    const { manter, faixas } = reaproveitar(guardadoPlano.lista, guardadoPlano.palavras, novas);
    planoMudou = faixas.length > 0;
    av(faixas.length ? `plano guardado: replanejando ${faixas.length} trecho(s)` : "plano guardado: a fala não mudou, 0 token");
    lista = faixas.length
      ? aplicarRemendo(manter, await decidir("plano_trecho", `O plano abaixo já vale. A fala mudou só nas palavras ${faixas.map(([a, b]) => `[${a}]–[${b}]`).join(", ")}.\nResponda só as linhas das cenas desses trechos (1ª coluna dentro deles; cada trecho começa com uma cena na 1ª palavra dele). Não repita as outras linhas.\n\nPLANO QUE FICA:\n${manter}\n\n${contexto}`))
      : manter;
  } else lista = await decidir("plano", `Monte o plano de cenas em lista compacta.\n\n${contexto}`);
  // cena do validador (C05) → número da palavra onde ela começa, para o remendo achar a linha
  const ondeComeca = (pl: Plano) => pl.cenas.map((c) => `${c.id}=[${Math.max(0, palavras.findIndex((p) => p.inicio >= c.de_s - 0.03))}]`).join(" ");
  let plano: Plano;
  try {
    plano = expandirLista(lista);
  } catch (e) {
    // lista que não deu para ler: uma chance de corrigir, com o erro
    lista = await decidir("plano_correcao", `A lista compacta não pôde ser lida: ${e instanceof Error ? e.message : e}\nA 1ª coluna é o NÚMERO da palavra (o n de [n]).\n\nLISTA:\n${lista}\n\n${contexto}\n\nResponda a lista inteira corrigida.`);
    plano = expandirLista(lista);
  }
  let v = validarPlano(plano, palavras, cat, modo, perfil, elencoValidar());
  if (v.erros.length) {
    // remendo: o Claude devolve só as linhas trocadas (saída é o token mais caro), o código encaixa no lugar
    const resposta = await decidir("plano_correcao", `Corrija a lista compacta. Erros do validador:\n${v.erros.slice(0, 15).join("\n")}\nCena → palavra onde começa: ${ondeComeca(plano)}\n\nLISTA:\n${lista}\n\n${contexto}\n\nResponda SÓ as linhas que mudam: linha com o mesmo número de palavra troca a antiga, "-N" apaga a cena da palavra N, linha com número novo entra. Não repita as linhas certas.`);
    // as duas em número de palavra, para a linha do remendo achar a antiga
    lista = aplicarRemendo(numerarLista(lista, novas), numerarLista(resposta, novas));
    plano = expandirLista(lista);
    v = validarPlano(plano, palavras, cat, modo, perfil, elencoValidar());
  }
  // REVISÃO DE CONTEXTO (modelo barato): cada cena mostra o que a frase diz, com o contexto das anteriores? As que
  // não mostram são refeitas antes do briefing; se o remendo quebrar o validador, fica o plano de antes
  if (molde?.modo && !v.erros.length && (planoMudou || o.novoPlano)) {
    const resumo = plano.cenas.map((c) => {
      const d = c.visual.tipo === "grafico" ? Object.fromEntries(Object.entries(c.visual.dados ?? {}).filter(([k]) => !k.startsWith("arquivo"))) : {};
      return `${c.id} [${Math.max(0, palavras.findIndex((p) => p.inicio >= c.de_s - 0.03))}] "${c.fala ?? ""}" → ${c.visual.tipo === "grafico" ? `${c.visual.modelo} ${JSON.stringify(d)}` : c.visual.tipo}`;
    }).join("\n");
    const r = await chamar({ ponto: "revisao", regras, modelo: "haiku", tarefa: `REVISÃO DE CONTEXTO. Para cada cena, pergunte: quem assiste SEM o áudio entende a frase só pela imagem? Confira:\n- o personagem certo, com a cor dele (ELENCO), e os dois juntos (companheiro) quando a frase compara ou fala "os dois", "vocês", "o amigo";\n- a ação da frase acontecendo (tinta → efeito tinta; foto, registro, documentar → pesquisadores com efeito foto; lugar, continente, onde fica → mapa com pino ou efeito gps; raro, único → bando com o personagem diferente no meio e rótulo);\n- o contexto das cenas anteriores (a mesma história continua);\n- os PEDIDOS DA PESSOA, se houver.\nResponda SÓ as linhas da lista compacta que precisam mudar (mesmo número de palavra = troca a linha antiga). Se todas estão boas, responda só OK.\n\nCENAS (id [palavra] "fala" → o que mostra):\n${resumo}\n\nLISTA:\n${numerarLista(lista, novas)}\n\n${contexto}` });
    usos.revisao = r.uso;
    av(`revisão de contexto: ${totalTokens(r.uso)} tokens`);
    const resposta = r.texto.trim();
    if (resposta && !/^ok\.?$/i.test(resposta)) {
      try {
        const nova = aplicarRemendo(numerarLista(lista, novas), numerarLista(resposta, novas));
        const p2 = expandirLista(nova);
        const v2 = validarPlano(p2, palavras, cat, modo, perfil, elencoValidar());
        if (v2.erros.length) av(`revisão de contexto descartada (${v2.erros.length} erro(s) no validador)`);
        else { lista = nova; plano = p2; v = v2; av("revisão de contexto: cenas fracas refeitas"); }
      } catch (e) {
        av(`revisão de contexto descartada (${e instanceof Error ? e.message : e})`);
      }
    }
  }
  writeFileSync(arq("plano_compacto.txt"), lista);
  // guarda até o plano com erro: a próxima rodada só remenda, sem pedir o plano inteiro de novo
  writeFileSync(arq("plano_base.json"), json({ chave, palavras: novas, lista: numerarLista(lista, novas) }));
  // trilha no arco do tratamento (clima e volume de cada parte; a pausa antes do clímax é na montagem)
  if (trat?.arco.length) plano.trilha = trilhaDoArco(trat, ["informativo", "emocional", "epico", "suspense"]) as Plano["trilha"];
  // cenário 3D que ainda não existe (ex.: polo_norte): baixa o chão agora e guarda no banco
  await terrenosDoPlano(plano.cenas);
  writeFileSync(arq("cenas.json"), json(EsquemaPlano.parse(plano)));
  if (v.erros.length) throw new Error(`plano com ${v.erros.length} erro(s) depois da correção:\n${v.erros.join("\n")}`);

  // 4. briefing: o código monta a tabela; o Claude escreve só as "Imagens para gerar" (decisão 4). No molde com
  // kit, as imagens são as peças dele (feitas em código): não tem o que gerar
  if (molde?.modo) {
    writeFileSync(arq("briefing.md"), briefing(plano, v, cat) + "\n" + (elenco ? `\n${elencoNoBriefing(elenco)}` : "") + (trat ? `\n${tratamentoMd(trat, palavras)}\n` : "") + (pedidosMd ? `\n${pedidosMd}` : ""));
    return usos;
  }
  const resumo = plano.cenas.map((c) => `${c.id} ${c.de_s}s ${c.visual.tipo === "grafico" ? c.visual.modelo : "clipe"} | ${c.fala} | ${c.motivo}`).join("\n");
  const extra = await decidir("briefing", `Escreva só a seção final "## Imagens para gerar" do briefing (Arquivo, Cena, Formato, Prompt em inglês, Explicação em português; 0 a 12 imagens, só as que melhoram a cena; sem rosto de jogador real, escudo ou marca).\n\nCENAS:\n${resumo}`);
  writeFileSync(arq("briefing.md"), briefing(plano, v, cat) + "\n\n" + extra.trim() + "\n" + (pedidosMd ? `\n${pedidosMd}` : ""));
  return usos;
}

export function tabelaDeCusto(usos: Record<string, Uso>): string {
  const us = Object.entries(usos);
  const linhas = us.map(([p, u]) => `${p.padEnd(15)} entrada ${u.entrada} · cache ${u.cache_lido}+${u.cache_criado} · saída ${u.saida} · ${totalTokens(u)} tokens`);
  const total = us.reduce((s, [, u]) => s + totalTokens(u), 0);
  return [...linhas, `TOTAL ${total} tokens`].join("\n");
}
