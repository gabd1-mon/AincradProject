// A IA lê a live inteira (transcrição com o tempo de cada frase e os picos de volume) e escolhe os momentos que a
// pessoa pediu. Regra principal: não forçar. Tipo de momento que não existe na live fica de fora, com aviso.
// Os tempos que a IA devolve são encaixados no começo e no fim das frases (o corte nunca corta uma palavra).
import { join } from "node:path";
import { EsquemaTranscricao, palavrasDe } from "../fala/transcrever.ts";
import { dividirEmFrases, type Frase } from "../fala/frases.ts";
import { extrairJson } from "../produzir/produzir.ts";
import type { Chamador, Pedido as PedidoIA } from "../produzir/claude.ts";
import { picos } from "./analisar.ts";
import { CATEGORIAS, LAYOUTS, acharMoldeCorte, listarMoldesCortes } from "./moldes.ts";
import { cenasEmTexto, descreverCenas, type Cena } from "./cenas.ts";
import { cameraGrande, jogoDaLive } from "./render.ts";
import { estagiario } from "./estagiario.ts";
import { aprenderDoYouTube, cerebroPara, lerAjustes } from "../cerebro/cerebro.ts";
import { existsSync, readFileSync } from "node:fs";
import { EsquemaAjustes, deslocamento, duracaoDe, gravarJ, janelaPedida, lerCamera, lerJ, lerPedido, mmss, segundos, type Corte, type Momentos, type Pedido } from "./projeto.ts";

export function frasesDaLive(p: string): Frase[] {
  const t = lerJ(join(p, "transcricao.json"), EsquemaTranscricao);
  if (!t) throw new Error("a live ainda não foi transcrita");
  return dividirEmFrases(palavrasDe(t));
}

/** A live em texto, uma frase por linha, com [tempo] e 🔊 nos picos de volume; trechos longos sem fala aparecem. */
export function liveEmTexto(frases: Frase[], db: number[], desl = 0): string {
  const z = picos(db);
  const pico = (de: number, ate: number) => { let m = -9; for (let s = Math.floor(de); s <= Math.ceil(ate) && s < z.length; s++) m = Math.max(m, z[s]); return m; };
  const linhas: string[] = [];
  let fim = 0;
  for (const f of frases) {
    if (f.de_s - fim > 25) {
      const pz = pico(fim, f.de_s);
      linhas.push(`[${mmss(fim + desl)}–${mmss(f.de_s + desl)}] (sem fala${pz >= 2 ? "; barulho forte do jogo em algum ponto 🔊" : ""})`);
    }
    const pz = pico(f.de_s, f.ate_s);
    linhas.push(`[${mmss(f.de_s + desl)}] ${f.texto}${pz >= 2.5 ? " 🔊🔊" : pz >= 1.5 ? " 🔊" : ""}`);
    fim = f.ate_s;
  }
  return linhas.join("\n");
}

export const REGRAS_ESCOLHER = `Você é editor de cortes de lives de jogos (GTA, Minecraft, Valorant, qualquer jogo) para YouTube, Shorts, Reels e TikTok.
Você recebe a transcrição da live com o tempo de cada frase. 🔊 marca pico de volume (grito, comemoração, susto, tiro alto); 🔊🔊 é pico muito forte.
Regras:
- Escolha só momentos que EXISTEM na transcrição. Nunca invente nem force: se um tipo de momento pedido não aparece, não ponha nenhum e explique em "sem_momentos".
- GANCHO ABSURDAMENTE FORTE (a regra nº 1): os primeiros 3 a 5 s decidem se a pessoa fica. Eles TÊM que ter o pico: o grito, a explosão, a frase chocante, a cena mais louca. Nunca abra com "bom dia chat", silêncio, menu, loading ou conversa morta.
  Se o começo da história é fraco, use um FLASH-FORWARD no campo "gancho": 1,5 a 5 s do momento mais forte (do meio ou do fim do corte) passam primeiro, com uma PERGUNTA de curiosidade na tela ("COMO ELE FOI PARAR AQUI?", "POR QUE ELE GRITOU ASSIM?"), e aí o vídeo volta para o começo e conta a história. Se o começo já é forte, não ponha "gancho".
  "transicao" do gancho para a história: "rebobinar" (fita voltando + "volta_texto" tipo "MINUTOS ANTES..."), "flash" (piscada branca com impacto) ou "corte" (seco). Escolha a que combina com o clima.
- CONTEXTO (a regra nº 2): quem NUNCA viu a live tem que entender o que está acontecendo. Logo depois do gancho, em até 5 s, a pessoa precisa saber QUEM (o personagem/o streamer), O QUÊ (o que ele está tentando fazer) e POR QUÊ importa. Se a fala desse trecho não diz isso com clareza, "contexto" é OBRIGATÓRIO. Inclua a preparação do momento (puxe o começo para trás se precisar). Se mesmo assim faltar uma informação, escreva em "contexto" UMA frase curtíssima (até 8 palavras, caixa alta) que aparece na tela no começo da história ("ELE ESTAVA FUGINDO DA POLÍCIA HÁ 5 MIN"). Momento que não se entende de jeito nenhum NÃO vira corte (ex.: personagem caído no chão sem saber por quê, tela de menu, ação solta sem antes nem depois).
- STORYTELLING: cada corte vertical é uma história que prende do primeiro ao último segundo:
  1. GANCHO (0–3/5 s): o pico ou o flash-forward, como acima.
  2. CONTEXTO: o mínimo para quem nunca viu a live entender o que está em jogo (quem, o quê, por quê).
  3. CLÍMAX: o momento forte (a jogada, a revelação, o grito, a piada).
  4. DESFECHO: a reação/consequência, e o vídeo acaba logo depois (sem enrolar).
- Você pode montar um corte com 2 ou 3 TRECHOS da live em ordem (campo "trechos"): pular uma parte morta no meio, ou juntar a preparação de um momento com a consequência dele minutos depois. Só junte o que conta UMA história só, que se entende sem a parte que ficou de fora. Os trechos ficam sempre na ordem da live.
- Quem joga em cena de filme (personagem falando) também conta a história: use a fala do jogo quando ela explica o que está acontecendo.
- Comece 1 a 3 s antes do gancho e termine logo depois da reação.
- Prefira momentos que fazem sentido sozinhos, para quem nunca viu a live.
- Cortes diferentes não podem repetir o mesmo trecho.
- Sem tipos de momento marcados: escolha você o que daria os melhores vídeos (história completa, opinião forte, revelação, humor, emoção, jogada).
- Live de conversa (talking head, a pessoa falando com a câmera): prefira trechos em que ela conta ou opina algo completo, com começo, meio e fim, como um vídeo de YouTube.
- Cenas do banco: quando a fala de um corte cita algo que uma cena mostra (ex.: ela fala do Jason roubando um carro e há uma cena dele roubando um carro), ponha a cena no trecho dessa fala (2 a 8 s). Só quando bater de verdade; nunca force.
- Headline do gancho: português do Brasil, em caixa alta, até 8 palavras, fiel ao que acontece (sem mentir sobre o que rola no vídeo). Pode ser curiosa ou exagerar no tom, nunca no fato.
- Responda só um JSON, sem explicação.`;

export interface ExtraEscolher { moldes?: string; moldesLongo?: string; cenas?: string; live?: string }
export function pedidoEscolher(pd: Pedido, texto: string, duracao: number, janela?: [number, number], extra: ExtraEscolher = {}): PedidoIA {
  const cats = CATEGORIAS.filter((c) => pd.categorias.includes(c.id)).map((c) => `- ${c.id}: ${c.nome} (${c.dica})`);
  const longos = pd.longos > 0
    ? `${pd.longos} vídeo(s) longo(s) horizontal(is) de cerca de ${pd.minutos_longo} min cada. ${
        pd.tipo_longo === "missao" ? "Cada um é um trecho CONTÍNUO da live (uma missão, uma partida ou uma sequência inteira), só tirando partes mortas grandes." :
        pd.tipo_longo === "melhores" ? "Cada um junta os melhores momentos da live em ordem, com um rótulo curto para cada trecho." :
        `Do jeito que a pessoa pediu: ${pd.texto_longo || "melhores momentos"}.`
      } Longos diferentes não repetem trechos.`
    : "Nenhum vídeo longo.";
  return {
    ponto: "cortes-escolher",
    regras: REGRAS_ESCOLHER,
    // o roteiro (escolher o momento e o gancho) é onde a inteligência mais rende: Opus; o resto fica no Sonnet/Haiku
    modelo: "opus",
    tarefa: `A live tem ${mmss(duracao)}.${janela ? ` A pessoa quer cortes SÓ da parte de ${mmss(janela[0])} até ${mmss(janela[1])} (a transcrição abaixo já é só essa parte; os tempos são do relógio da live).` : ""}

PEDIDO DA PESSOA
- ${pd.verticais} corte(s) vertical(is), ${pd.duracao_auto ? "cada um O MAIS CURTO POSSÍVEL que ainda conte uma história completa, com começo, meio e FIM (15 s é ótimo se a história cabe; só passa de 1 min se a história precisar de verdade). Corte tudo que não leva ao fim: espera, menu, repetição. Nunca termine antes do desfecho" + (lerAjustes().corte_max_s ? `. No canal desta pessoa, prefira até ${lerAjustes().corte_max_s} s` : "") : `cada um de ${pd.min_vertical} a ${pd.max_vertical} s`}.
- ${longos}
${cats.length || pd.texto.trim() ? `- Tipos de momento que ela quer:\n${cats.join("\n")}` : "- Ela não marcou tipos: ache você os melhores momentos do vídeo inteiro (o que daria os vídeos mais assistidos)."}
${pd.texto.trim() ? `- E também, nas palavras dela: "${pd.texto.trim()}" (trate como mais um tipo, id "pedido")` : ""}

Se não houver momentos suficientes, devolva menos cortes. Nunca preencha com momento fraco só para bater o número.
${extra.live ? `\nSOBRE A LIVE: ${extra.live}` : ""}${cerebroPara("roteirista") ? `\n\nCÉREBRO DO AINCRAD (regras validadas e o que ele aprendeu: siga; [aprendido] vence o resto)\n${cerebroPara("roteirista")}` : ""}${extra.moldes ? `\n\nMOLDES VERTICAIS (escolha o melhor para cada corte no campo "molde": talking head quando é a pessoa falando, os de jogo quando o que importa é a jogada)\n${extra.moldes}` : ""}${extra.moldesLongo ? `\n\nMOLDES DOS LONGOS (campo "molde" de cada longo)\n${extra.moldesLongo}` : ""}${extra.cenas ? `\n\nCENAS DO BANCO DA PESSOA (campo "cenas": entram por cima enquanto a fala cita o que a cena mostra)\n${extra.cenas}` : ""}

JSON:
{"verticais": [{"de": "m:ss", "ate": "m:ss", "trechos": [{"de": "m:ss", "ate": "m:ss"}] (opcional, 2 ou 3 trechos em ordem; sem ele vale de/ate), "gancho": {"de": "m:ss", "ate": "m:ss", "texto": "PERGUNTA CURIOSA", "transicao": "rebobinar|flash|corte", "volta_texto": "MINUTOS ANTES..."} (opcional: só quando o começo é fraco), "contexto": "FRASE CURTA" (opcional), "arco": "gancho → contexto → clímax → desfecho, numa frase", "tipo": "id do tipo (ou \"melhor\")", "headline": "HEADLINE", "titulo": "título curto para a pessoa achar o corte", "por_que": "o que acontece, em uma frase", "forca": 1-10${extra.moldes ? `, "molde": "id"` : ""}${extra.cenas ? `, "cenas": [{"de": "m:ss", "ate": "m:ss", "cena": "arquivo"}]` : ""}}],
 "longos": [{"titulo": "título do vídeo", "headline": "TÍTULO NA TELA", "trechos": [{"de": "m:ss", "ate": "m:ss", "rotulo": "nome curto da parte"}]${extra.moldesLongo ? `, "molde": "id"` : ""}${extra.cenas ? `, "cenas": [{"de": "m:ss", "ate": "m:ss", "cena": "arquivo"}]` : ""}}],
 "sem_momentos": [{"tipo": "id do tipo", "motivo": "por que não achei"}]}

LIVE
${texto}`,
  };
}

/** Encaixa um trecho nas frases: começa no início de uma frase e termina no fim de uma. */
export function encaixar(de: number, ate: number, frases: Frase[], min: number, max: number, duracao: number): { de: number; ate: number } | null {
  if (!(ate > de)) return null;
  const comeco = [...frases].reverse().find((f) => f.de_s <= de + 0.3);
  let d = comeco && de - comeco.de_s < 6 ? comeco.de_s : de;
  // termina no fim da frase em andamento; se ela ainda vai longe, volta para o fim da frase anterior (nunca no meio da fala)
  const fimF = frases.find((f) => f.ate_s >= ate - 0.3);
  const antes = [...frases].reverse().find((f) => f.ate_s < ate - 0.3 && f.ate_s >= d + min);
  let a = fimF && fimF.ate_s - ate <= 8 ? fimF.ate_s : antes ? antes.ate_s : ate;
  d = Math.max(0, d - 0.15);
  a = Math.min(duracao, a + 0.35);
  if (a - d > max) {
    const dentro = frases.filter((f) => f.ate_s > d && f.ate_s <= d + max);
    a = dentro.length ? dentro.at(-1)!.ate_s + 0.35 : d + max;
  }
  if (a - d < min) {
    const depois = frases.find((f) => f.ate_s >= d + min);
    a = Math.min(duracao, depois ? depois.ate_s + 0.35 : d + min);
  }
  return a - d >= Math.min(min, 5) ? { de: Math.round(d * 100) / 100, ate: Math.round(a * 100) / 100 } : null;
}

const sobrepoe = (a: { de: number; ate: number }, b: { de: number; ate: number }) => Math.max(0, Math.min(a.ate, b.ate) - Math.max(a.de, b.de)) / Math.min(a.ate - a.de, b.ate - b.de) > 0.4;

/** Lê a resposta da IA e monta os cortes (com molde, id e avisos). */
export interface OpcoesMomentos { autoV?: string[]; autoL?: string[]; padraoV?: string; padraoL?: string; cenas?: string[] }
export function montarMomentos(resposta: any, pd: Pedido, frases: Frase[], duracao: number, desl = 0, janela: [number, number] = [0, duracao], op: OpcoesMomentos = {}): Momentos {
  // cenas do banco que a IA pôs: dentro dos trechos do corte, com arquivo que existe
  const cenasDe = (lista: unknown, trechos: { de: number; ate: number }[]) => (Array.isArray(lista) ? lista : []).map((s: any) => {
    const arquivo = String(s?.cena ?? s?.arquivo ?? "");
    if (!op.cenas?.includes(arquivo)) return null;
    const de = noVideo(s.de), ate = noVideo(s.ate);
    const t = trechos.find((x) => de < x.ate && ate > x.de);
    if (!t || !(ate > de)) return null;
    const a = Math.max(de, t.de), b = Math.min(ate, t.ate, a + 10);
    return b - a >= 0.5 ? { de: Math.round(a * 100) / 100, ate: Math.round(b * 100) / 100, arquivo, desde: 0 } : null;
  }).filter(Boolean) as Corte["cenas"];
  // a IA fala no relógio da live; aqui volta para o tempo do vídeo no PC e fica dentro da parte pedida
  const noVideo = (x: unknown) => segundos(x) - desl;
  const dentro = (t: { de: number; ate: number } | null) => t && t.de >= janela[0] - 1 && t.ate <= janela[1] + 1 ? t : null;
  const avisos: string[] = [];
  const brutos = (Array.isArray(resposta.verticais) ? resposta.verticais : []).map((v: any) => {
    // história em 2 ou 3 trechos da live (em ordem, sem se cruzar); senão um trecho só
    const partes = (Array.isArray(v.trechos) && v.trechos.length >= 2 ? v.trechos.slice(0, 3) : [])
      .map((x: any) => dentro(encaixar(noVideo(x.de), noVideo(x.ate), frases, 2, pd.duracao_auto ? 120 : pd.max_vertical, duracao)))
      .filter(Boolean).sort((a: any, b: any) => a.de - b.de)
      .filter((x: any, k: number, xs: any[]) => k === 0 || x.de >= xs[k - 1].ate - 0.2) as { de: number; ate: number }[];
    const soma = partes.reduce((s, x) => s + x.ate - x.de, 0);
    const multi = partes.length >= 2 && soma >= (pd.duracao_auto ? 6 : pd.min_vertical) && soma <= (pd.duracao_auto ? 180 : pd.max_vertical) + 5;
    const t = multi ? { de: partes[0].de, ate: partes.at(-1)!.ate } : dentro(encaixar(noVideo(v.de), noVideo(v.ate), frases, pd.duracao_auto ? 6 : pd.min_vertical, pd.duracao_auto ? 180 : pd.max_vertical, duracao));
    const arco = String(v.arco ?? "").trim();
    // flash-forward: 1,5 a 5 s do pico (da live), com a pergunta na tela; só vale dentro da parte pedida
    const g = v.gancho && typeof v.gancho === "object" ? v.gancho : null;
    const gd = g ? noVideo(g.de) : NaN, ga = g ? noVideo(g.ate) : NaN;
    const gancho = g && Number.isFinite(gd) && Number.isFinite(ga) && ga - gd >= 1 && ga - gd <= 6 && gd >= janela[0] - 1 && ga <= janela[1] + 1
      ? { de: Math.max(0, gd), ate: Math.min(duracao, ga), texto: String(g.texto ?? "").trim().toUpperCase().slice(0, 60), transicao: (["rebobinar", "flash", "corte"].includes(g.transicao) ? g.transicao : "rebobinar") as "rebobinar" | "flash" | "corte", volta_texto: String(g.volta_texto ?? "").trim().toUpperCase().slice(0, 30) }
      : undefined;
    const contexto = String(v.contexto ?? "").trim().toUpperCase().slice(0, 60);
    return t && { ...t, gancho, contexto, partes: multi ? partes : [t], tipo: String(v.tipo ?? ""), headline: String(v.headline ?? "").trim(), titulo: String(v.titulo ?? v.headline ?? "").trim(), por_que: [String(v.por_que ?? ""), arco && `História: ${arco}`].filter(Boolean).join(" "), forca: Number(v.forca) || 5, molde: String(v.molde ?? ""), cenas: v.cenas };
  }).filter(Boolean) as { de: number; ate: number; gancho?: Corte["gancho"]; contexto: string; partes: { de: number; ate: number }[]; tipo: string; headline: string; titulo: string; por_que: string; forca: number; molde: string; cenas: unknown }[];
  const escolhidos: typeof brutos = [];
  for (const v of brutos.sort((a, b) => b.forca - a.forca)) if (escolhidos.length < pd.verticais && !escolhidos.some((x) => sobrepoe(x, v))) escolhidos.push(v);
  escolhidos.sort((a, b) => a.de - b.de);
  if (pd.verticais && escolhidos.length < pd.verticais) avisos.push(`Você pediu ${pd.verticais} cortes verticais e eu achei ${escolhidos.length} momento(s) bons de verdade. Não forcei o resto.`);
  for (const s of Array.isArray(resposta.sem_momentos) ? resposta.sem_momentos : []) {
    const nome = CATEGORIAS.find((c) => c.id === s.tipo)?.nome ?? (s.tipo === "pedido" ? `"${pd.texto.trim()}"` : String(s.tipo));
    avisos.push(`Sem momentos de ${nome}: ${String(s.motivo ?? "não aparece na live")}`);
  }
  // "auto": o molde que a IA escolheu para o corte (entre os candidatos), senão o padrão pelo tipo da live
  const auto = pd.moldes_verticais.includes("auto");
  const fixos = pd.moldes_verticais.filter((x) => x !== "auto");
  const moldes = auto ? ["auto"] : fixos.length ? fixos : ["streamer-em-cima"];
  const resolver = (pedido: string, cand: string[] | undefined, padrao: string) => (pedido === "auto" ? "" : pedido) || padrao;
  const doAuto = (escolha: string, cand: string[] | undefined, padrao: string) => (cand?.includes(escolha) ? escolha : padrao);
  const cortes: Corte[] = [];
  escolhidos.forEach((v, i) => {
    const id = `v${String(i + 1).padStart(2, "0")}`;
    const lista = auto ? [doAuto(v.molde, op.autoV, op.padraoV ?? "streamer-em-cima")] : pd.todos_moldes ? moldes : [moldes[i % moldes.length]];
    const trechos = v.partes.map((x) => ({ de: x.de, ate: x.ate, rotulo: "" }));
    for (const molde of lista) {
      cortes.push({ id: lista.length > 1 ? `${id}-${molde}` : id, tipo: "vertical", titulo: v.titulo || v.headline, headline: v.headline, ...(v.gancho ? { gancho: v.gancho } : {}), ...(v.contexto ? { contexto: v.contexto } : {}), categoria: v.tipo, por_que: v.por_que, forca: v.forca, trechos, molde: resolver(molde, op.autoV, op.padraoV ?? "streamer-em-cima"), pedidos: [], ajustes: EsquemaAjustes.parse({}), cenas: cenasDe(v.cenas, trechos), planos: [], motions: [], baloes: [], efeitos: [] });
    }
  });
  const longos = (Array.isArray(resposta.longos) ? resposta.longos : []).slice(0, pd.longos);
  longos.forEach((l: any, i: number) => {
    const trechos = (Array.isArray(l.trechos) ? l.trechos : []).map((t: any) => {
      const x = dentro(encaixar(noVideo(t.de), noVideo(t.ate), frases, 3, 60 * 60, duracao));
      return x && { ...x, rotulo: String(t.rotulo ?? "") };
    }).filter(Boolean).sort((a: any, b: any) => a.de - b.de);
    // tira trechos que se repetem
    const limpos = trechos.filter((t: any, k: number) => !trechos.slice(0, k).some((o: any) => sobrepoe(o, t)));
    if (!limpos.length) return;
    const c: Corte = { id: `l${String(i + 1).padStart(2, "0")}`, tipo: "longo", titulo: String(l.titulo ?? `Vídeo longo ${i + 1}`), headline: String(l.headline ?? l.titulo ?? "").trim(), categoria: pd.tipo_longo, por_que: "", forca: 5, trechos: limpos, molde: pd.molde_longo === "auto" ? doAuto(String(l.molde ?? ""), op.autoL, op.padraoL ?? "longo-legendado") : pd.molde_longo, pedidos: [], ajustes: EsquemaAjustes.parse({}), cenas: cenasDe(l.cenas, limpos), planos: [], motions: [], baloes: [], efeitos: [] };
    const min = duracaoDe(c) / 60;
    if (min < pd.minutos_longo * 0.6) avisos.push(`O vídeo longo "${c.titulo}" ficou com ${Math.round(min)} min (você pediu ${pd.minutos_longo}): a live não tinha mais conteúdo bom desse tipo.`);
    cortes.push(c);
  });
  if (pd.longos && !cortes.some((c) => c.tipo === "longo")) avisos.push("Não montei vídeo longo: a IA não achou trechos que valessem.");
  return { criado: new Date().toISOString(), cortes, avisos };
}

export async function escolherMomentos(p: string, chamar: Chamador, db: number[], duracao: number): Promise<Momentos> {
  const pd = lerPedido(p);
  for (const id of [...pd.moldes_verticais, pd.molde_longo]) if (id !== "auto") acharMoldeCorte(id);
  const desl = deslocamento(p);
  const janela = janelaPedida(p, duracao);
  const parte = janela[0] > 0 || janela[1] < duracao;
  const frases = frasesDaLive(p).filter((f) => f.de_s >= janela[0] && f.ate_s <= janela[1]);
  if (frases.length < 3) throw new Error(parte ? "quase não tem fala nessa parte da live: aumente a minutagem" : "quase não tem fala nessa live: não dá para achar os momentos pela conversa");
  console.log(`a IA está lendo ${parte ? `a parte de ${mmss(janela[0] + desl)} a ${mmss(janela[1] + desl)}` : "a live inteira"} (${frases.length} frases) e escolhendo os momentos`);
  // molde automático: a IA escolhe entre os moldes (os marcados junto com "auto", ou todos); o padrão sai da câmera
  const cam = lerCamera(p);
  const todos = listarMoldesCortes();
  const fixosV = pd.moldes_verticais.filter((x) => x !== "auto");
  // a pessoa já aparece grande na live: sem moldes que põem a webcam por cima de novo
  const repete = (l: string) => cameraGrande(cam) && ["horizontal-cam-destaque", "jogo-cheio-cam-flutuando"].includes(l);
  const candV = pd.moldes_verticais.includes("auto") ? (fixosV.length ? fixosV : todos.filter((x) => LAYOUTS[x.layout].formato === "9:16" && !repete(x.layout)).map((x) => x.id)) : undefined;
  const candL = pd.molde_longo === "auto" ? todos.filter((x) => LAYOUTS[x.layout].formato === "16:9" && !repete(x.layout)).map((x) => x.id) : undefined;
  const linha = (id: string) => { const x = todos.find((y) => y.id === id); return x ? `- ${x.id}: ${x.nome} (${x.descricao})` : ""; };
  const padraoV = !cam?.caixa ? "noticia" : cam.tipo === "cheia" ? "talking-head" : "streamer-em-cima";
  const padraoL = !cam?.caixa ? "longo-legendado" : cam.tipo === "cheia" ? "longo-talking-head" : cameraGrande(cam) ? "longo-legendado" : "longo-cam-destaque";
  // cérebro: mede as views dos cortes já postados (yt-dlp, sem tokens) e aprende o que funciona no canal
  await aprenderDoYouTube((m) => console.log(m)).catch(() => {});
  // estagiário: estuda os virais do jogo uma vez por projeto; as lições dele entram no pedido (curtas)
  const tit = existsSync(join(p, "titulo.txt")) ? readFileSync(join(p, "titulo.txt"), "utf8") : "";
  await estagiario(p, chamar, jogoDaLive(tit)).catch(() => {});
  // banco de cenas: descreve as novas e manda a lista para a IA
  let cenas: Cena[] = [];
  try { cenas = (await descreverCenas(chamar, (m) => console.log(m))).filter((c) => c.descricao); } catch (er) { console.log(`aviso: não consegui olhar o banco de cenas (${(er as Error).message}); sigo sem elas`); }
  const live = !cam?.caixa ? "não achei câmera do streamer (só a tela do jogo ou da live)" : cam.tipo === "cheia" ? "é a pessoa falando com a câmera na tela toda (talking head, sem jogo)" : "tem a câmera do streamer num canto da tela; confira na fala se é gameplay ou só conversa";
  const r = await chamar(pedidoEscolher(pd, liveEmTexto(frases, db, desl), duracao + desl, parte || desl ? [janela[0] + desl, janela[1] + desl] : undefined, {
    live, moldes: candV?.map(linha).filter(Boolean).join("\n"), moldesLongo: pd.longos ? candL?.map(linha).filter(Boolean).join("\n") : undefined, cenas: cenas.length ? cenasEmTexto(cenas) : undefined,
  }));
  const m = montarMomentos(extrairJson(r.texto), pd, frases, duracao, desl, janela, { autoV: candV, autoL: candL, padraoV, padraoL, cenas: cenas.map((c) => c.arquivo) });
  const comCenas = m.cortes.filter((c) => c.cenas.length).length;
  if (comCenas) console.log(`${comCenas} vídeo(s) com cenas do seu banco entrando na fala`);
  gravarJ(join(p, "momentos.json"), m);
  console.log(`${m.cortes.length} vídeo(s) para montar`);
  for (const a of m.avisos) console.log(`aviso: ${a}`);
  return m;
}
