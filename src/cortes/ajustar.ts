// Pedido de mudança num corte pronto ("começa antes", "troca a headline", "põe no molde do satisfatório") e molde do
// canal criado conversando com a IA. Uma chamada curta cada; o corte é montado de novo só depois.
import { join } from "node:path";
import { extrairJson } from "../produzir/produzir.ts";
import type { Chamador } from "../produzir/claude.ts";
import { frasesDaLive } from "./escolher.ts";
import { ESTILOS_LEGENDA, LAYOUTS, SATISFATORIOS, EsquemaMoldeCorte, acharMoldeCorte, idDoNome, listarMoldesCortes, salvarMoldeCorte, type MoldeCorte } from "./moldes.ts";
import { EsquemaAjustes, EsquemaEdicao, deslocamento, gravarJ, lerJ, lerMomentos, mmss, segundos, type Corte, type Edicao } from "./projeto.ts";
import { ensinar, pedidoQueEnsina } from "../cerebro/cerebro.ts";

const REGRAS_AJUSTE = `Você é editor de cortes de lives. A pessoa viu um corte pronto e pediu uma mudança.
Mude só o que ela pediu. Tempos em m:ss da live. Responda só um JSON, sem explicação.`;

export async function ajustarCorte(p: string, id: string, texto: string, chamar: Chamador): Promise<Corte> {
  // pedido que vale para sempre ("sempre…", "nunca…", "daqui pra frente…") vira regra do cérebro
  if (pedidoQueEnsina(texto)) ensinar(texto, "pedido");
  const m = lerMomentos(p);
  const c = m?.cortes.find((x) => x.id === id);
  if (!m || !c) throw new Error("corte não existe");
  if (!texto.trim()) throw new Error("escreva o que mudar");
  const de = c.trechos[0].de, ate = c.trechos.at(-1)!.ate;
  // a IA vê e responde no relógio da live (o vídeo no PC pode ser só uma parte dela)
  const desl = deslocamento(p);
  const perto = frasesDaLive(p).filter((f) => f.ate_s > de - 90 && f.de_s < ate + 90).map((f) => `[${mmss(f.de_s + desl)}] ${f.texto}`).join("\n");
  const moldes = listarMoldesCortes().filter((x) => (LAYOUTS[x.layout].formato === "16:9") === (c.tipo === "longo")).map((x) => `${x.id}: ${x.nome}`).join("\n");
  const r = await chamar({
    ponto: "cortes-ajustar",
    regras: REGRAS_AJUSTE,
    modelo: "sonnet",
    tarefa: `CORTE ATUAL
${JSON.stringify({ headline: c.headline, molde: c.molde, trechos: c.trechos.map((t) => ({ de: mmss(t.de + desl), ate: mmss(t.ate + desl), rotulo: t.rotulo })) })}

MOLDES POSSÍVEIS
${moldes}

A LIVE PERTO DO CORTE
${perto}

PEDIDO DA PESSOA: "${texto.trim()}"

JSON (mesmo formato; mande todos os campos): {"headline": "...", "molde": "id", "trechos": [{"de": "m:ss", "ate": "m:ss", "rotulo": "..."}], "resposta": "o que você mudou, em uma frase para a pessoa"}`,
  });
  const j = extrairJson(r.texto);
  const trechos = (Array.isArray(j.trechos) ? j.trechos : []).map((t: any) => ({ de: Math.max(0, segundos(t.de) - desl), ate: segundos(t.ate) - desl, rotulo: String(t.rotulo ?? "") })).filter((t: any) => t.ate > t.de);
  if (trechos.length) c.trechos = trechos;
  if (typeof j.headline === "string") c.headline = j.headline.trim();
  sincronizarEdicao(c, !!trechos.length);
  if (typeof j.molde === "string") { try { acharMoldeCorte(j.molde); c.molde = j.molde; } catch { /* molde inventado: mantém */ } }
  c.pedidos.push({ texto: texto.trim(), em: new Date().toISOString(), resposta: String(j.resposta ?? "") });
  delete c.arquivo;
  gravarJ(join(p, "momentos.json"), m);
  return c;
}

/** Edição à mão (editor da galeria): headline, molde, os pedaços da live (cortes) e os ajustes (ritmo, volume...). */
export function editarCorte(p: string, id: string, mudar: { headline?: string; molde?: string; trechos?: unknown; ajustes?: unknown }): Corte {
  const m = lerMomentos(p);
  const c = m?.cortes.find((x) => x.id === id);
  if (!m || !c) throw new Error("corte não existe");
  if (mudar.headline !== undefined) c.headline = String(mudar.headline).trim().slice(0, 200);
  if (mudar.molde) { acharMoldeCorte(mudar.molde); c.molde = mudar.molde; }
  if (mudar.trechos !== undefined) {
    const dur = lerJ<{ duracao: number }>(join(p, "info.json"))?.duracao ?? Infinity;
    const lista = (Array.isArray(mudar.trechos) ? mudar.trechos : []).map((t: any) => ({ de: Math.max(0, Number(t.de)), ate: Math.min(dur, Number(t.ate)), rotulo: String(t.rotulo ?? "").slice(0, 80) }));
    if (!lista.length || lista.some((t) => !Number.isFinite(t.de) || !Number.isFinite(t.ate) || t.ate - t.de < 0.3)) throw new Error("cada pedaço precisa ter pelo menos 0,3 s, com o fim depois do começo");
    // vertical: os pedaços ficam na ordem da live e sem se cruzar
    if (c.tipo === "vertical") {
      lista.sort((a, b) => a.de - b.de);
      for (let i = 1; i < lista.length; i++) if (lista[i].de < lista[i - 1].ate) throw new Error("dois pedaços estão se cruzando: ajuste o começo ou o fim");
    }
    c.trechos = lista;
  }
  sincronizarEdicao(c, mudar.trechos !== undefined);
  if (mudar.ajustes !== undefined) {
    // null ou vazio = volta ao que o molde manda
    const junto: Record<string, unknown> = { ...c.ajustes, ...(mudar.ajustes as object) };
    for (const k of Object.keys(junto)) if (junto[k] === null || junto[k] === "") delete junto[k];
    c.ajustes = EsquemaAjustes.parse(junto);
  }
  delete c.arquivo;
  gravarJ(join(p, "momentos.json"), m);
  return c;
}

/**
 * Corte já editado no editor: a headline e os pedaços mudados por fora (galeria, IA) entram na edição, sem perder o
 * resto (textos, sons, legenda). Pedaços novos viram clipes novos (velocidade e volume normais).
 */
function sincronizarEdicao(c: Corte, trechosMudaram: boolean) {
  if (!c.edicao) return;
  const hl = c.edicao.textos.find((x) => x.papel === "headline");
  if (hl) hl.texto = c.headline;
  if (trechosMudaram) c.edicao.clipes = c.trechos.map((t, i) => ({ id: `c${Date.now().toString(36)}${i}`, de: t.de, ate: t.ate, velocidade: 1, volume: 1 }));
}

const REGRAS_MOLDE = `Você cria moldes de edição de cortes de live para o canal de uma pessoa. Um molde é um JSON fixo.
Escolha só valores da lista. Responda só o JSON, sem explicação.`;

export async function moldePelaIa(pedido: string, baseId: string | undefined, chamar: Chamador): Promise<MoldeCorte> {
  if (!pedido.trim()) throw new Error("descreva o estilo do seu canal");
  const base = baseId ? acharMoldeCorte(baseId) : acharMoldeCorte("streamer-em-cima");
  const r = await chamar({
    ponto: "cortes-molde",
    regras: REGRAS_MOLDE,
    modelo: "sonnet",
    tarefa: `CAMPOS
- nome: nome curto do molde
- descricao: uma frase do que ele faz
- layout: ${Object.entries(LAYOUTS).map(([k, v]) => `${k} (${v.nome})`).join("; ")}
- divisao: 0.25 a 0.75 (altura da parte de cima nos layouts empilhados)
- headline: {mostrar, segundos (0 = o vídeo todo), cor "#RRGGBB", fundo "#RRGGBB", fonte "Anton"|"Bebas Neue"|"Barlow"}
- legenda: {mostrar, estilo ${Object.keys(ESTILOS_LEGENDA).map((x) => `"${x}"`).join("|")}, fonte, posicao 0.1 a 0.9 (altura na tela), caixa_alta}
- satisfatorio: ${Object.keys(SATISFATORIOS).map((x) => `"${x}"`).join("|")}
- borda: "#RRGGBB" (borda da câmera flutuante)

MOLDE DE PARTIDA
${JSON.stringify(base)}

O QUE A PESSOA QUER PARA O CANAL DELA: "${pedido.trim()}"`,
  });
  const j = extrairJson(r.texto);
  const nome = String(j.nome ?? "Meu molde").trim();
  const ok = EsquemaMoldeCorte.safeParse({ ...base, ...j, headline: { ...base.headline, ...(j.headline ?? {}) }, legenda: { ...base.legenda, ...(j.legenda ?? {}) }, nome, id: idDoNome(nome), proprio: true });
  if (!ok.success) throw new Error(`a IA devolveu um molde que não fecha: ${ok.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; ")}`);
  return salvarMoldeCorte(ok.data);
}


// ---------- IA dentro do editor: a pessoa pede em palavras ("legenda mais para baixo", "corta o começo", "põe música
// épica") e a IA devolve a edição inteira mexida (o editor mostra na hora e dá para desfazer)
const REGRAS_EDITOR_IA = `Você é o editor de vídeo dentro do AINCRAD (um editor tipo CapCut). A pessoa pediu uma mudança na edição.
Mude SÓ o que ela pediu, do jeito que um editor profissional faria, e mantenha o resto igual (mesmos ids).
Responda só um JSON {"edicao": {...a edição inteira...}, "resposta": "uma frase dizendo o que você mudou"}.`;

export async function editarComIa(edicao: Edicao, pedido: string, ctx: { fala: { t: string; de: number; ate: number }[]; sons: { id: string; nome: string; tipo: string }[]; camadas: string[]; formato: string; titulo: string }, chamar: Chamador): Promise<{ edicao: Edicao; resposta: string }> {
  if (pedidoQueEnsina(pedido)) ensinar(pedido, "pedido");
  if (!pedido.trim()) throw new Error("escreva o que a IA deve mudar");
  const r = await chamar({
    ponto: "editor-ia",
    modelo: "sonnet",
    regras: REGRAS_EDITOR_IA,
    tarefa: `VÍDEO: ${ctx.titulo} (${ctx.formato})
PEDIDO DA PESSOA: ${pedido.slice(0, 1500)}

COMO A EDIÇÃO FUNCIONA
- clipes: pedaços da live na ordem; "de"/"ate" em segundos DA LIVE; velocidade 0,25 a 4; volume 0 a 3.
- textos: ini/fim em segundos do VÍDEO FINAL; x/y = centro (0 a 1 da largura/altura); tam 20 a 260; cor e fundo "#RRGGBB" (fundo "" = sem tarja, só contorno); fonte Anton | Bebas Neue | Barlow; papel headline | titulo | texto.
- legenda: mostrar; estilo amarela | branca-contorno | branca-caixa | karaoke-verde; posicao 0,05 a 0,95 (altura); trocas = palavra trocada pela chave dela ("" some com ela).
- audios: arquivo SÓ da lista abaixo; ini em segundos do vídeo final; dur (null = inteiro); volume; fundo = música de fundo.
- camadas: ${ctx.camadas.join(", ")}; cada uma {dx, dy (fração da tela), escala, oculta}.

FALA NO VÍDEO FINAL (segundo: palavra)
${ctx.fala.slice(0, 400).map((w) => `${w.de.toFixed(1)} ${w.t}`).join(" | ")}

SONS E MÚSICAS DISPONÍVEIS (id: nome)
${ctx.sons.slice(0, 80).map((s) => `${s.id}: ${s.nome} (${s.tipo})`).join("\n")}

EDIÇÃO ATUAL
${JSON.stringify(edicao)}`,
  });
  const j = extrairJson(r.texto);
  const v = EsquemaEdicao.safeParse(j.edicao);
  if (!v.success) throw new Error(`a IA devolveu uma edição que não fecha (${v.error.issues.slice(0, 2).map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}); tente pedir de outro jeito`);
  const ids = new Set(ctx.sons.map((s) => s.id));
  v.data.audios = v.data.audios.filter((x) => ids.has(x.arquivo));
  return { edicao: v.data, resposta: String(j.resposta ?? "Pronto.").slice(0, 300) };
}
