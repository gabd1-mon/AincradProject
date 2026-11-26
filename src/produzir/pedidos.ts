// Pedidos da pessoa antes do vídeo: conselhos prontos para marcar e texto livre ("quero tudo em preto e branco").
// Valem só para o vídeo (<projeto>/pedidos.json) ou para sempre no molde (molde.json: conselhos, pedidos).
// O texto livre passa por uma análise (uma chamada, guardada): a IA diz como fazer cada pedido com o que o editor
// tem (peças, cor por cena, transições) e, se for um efeito no vídeo inteiro, escolhe um ACABAMENTO aplicado na
// montagem. Nada fica sem resposta: o briefing mostra o jeito que ela deu em cada pedido.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Chamador, Uso } from "./claude.ts";
import { extrairJson } from "./produzir.ts";

export const CONSELHOS: { id: string; nome: string; texto: string }[] = [
  { id: "gancho", nome: "Gancho forte", texto: "Gancho forte nos 3 primeiros segundos: a imagem mais forte e mais curiosa logo na 1ª frase." },
  { id: "ritmo_rapido", nome: "Ritmo rápido", texto: "Ritmo rápido: troque de cena sempre que puder, nada de imagem parada." },
  { id: "ritmo_calmo", nome: "Ritmo calmo", texto: "Ritmo mais calmo: deixe as cenas respirarem, menos cortes." },
  { id: "humor", nome: "Mais humor", texto: "Mais humor: gags visuais que a própria fala sugere." },
  { id: "emocao", nome: "Mais emoção", texto: "Mais emoção: música subindo antes do clímax e a voz sozinha na frase mais dura." },
  { id: "suspense", nome: "Suspense", texto: "Suspense: revele aos poucos e segure a informação até a virada." },
  { id: "numeros", nome: "Números grandes", texto: "Todo número da fala aparece grande na tela, com contagem." },
  { id: "pouco_texto", nome: "Menos texto", texto: "Menos texto na tela: a imagem conta; texto só na palavra-chave." },
  { id: "mais_texto", nome: "Mais palavras na tela", texto: "Mais palavras-chave animadas na tela." },
  { id: "cta", nome: "Chamada forte no fim", texto: "Chamada no fim com a peça mais forte do molde (seguir, inscrever, comentar)." },
  { id: "loop", nome: "Final em loop", texto: "O final emenda no começo (mesma imagem), para assistirem de novo." },
  { id: "paleta", nome: "Só a paleta do molde", texto: "Só as cores do molde, nada fora da paleta." },
];

/** Efeitos no vídeo inteiro que a montagem sabe aplicar (filtro do ffmpeg na passada final). */
export const ACABAMENTOS: Record<string, { nome: string; filtro: string }> = {
  pb: { nome: "preto e branco", filtro: "hue=s=0" },
  pb_contraste: { nome: "preto e branco com contraste forte", filtro: "hue=s=0,eq=contrast=1.25" },
  sepia: { nome: "sépia", filtro: "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131" },
  filme_antigo: { nome: "filme antigo (sépia, grão e vinheta)", filtro: "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131,noise=alls=18:allf=t,vignette=PI/4" },
  vhs: { nome: "fita VHS (cor deslocada e chiado)", filtro: "rgbashift=rh=-3:bh=3,noise=alls=12:allf=t,eq=saturation=1.3:contrast=1.1,gblur=sigma=0.6" },
  granulado: { nome: "grão de filme", filtro: "noise=alls=10:allf=t" },
  vinheta: { nome: "vinheta (cantos escuros)", filtro: "vignette=PI/5" },
  cores_vivas: { nome: "cores vivas", filtro: "eq=saturation=1.35:contrast=1.08" },
  desbotado: { nome: "cores desbotadas", filtro: "eq=contrast=0.9:saturation=0.7:brightness=0.03" },
  frio: { nome: "tom frio (azulado)", filtro: "colorbalance=bs=0.12:rs=-0.06" },
  quente: { nome: "tom quente (alaranjado)", filtro: "colorbalance=rs=0.12:bs=-0.08" },
  cinema: { nome: "cor de cinema (azul e laranja)", filtro: "eq=contrast=1.1:saturation=0.85,colorbalance=rs=-0.05:bs=0.08:rh=0.08:bh=-0.05" },
};

export interface Pedidos { conselhos: string[]; texto: string }
export interface Analise { chave: string; no_plano: string; acabamento: string[]; jeito: { pedido: string; como: string }[] }

const ler = (f: string) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);

/** Pedidos do molde (para sempre) + os do vídeo. */
export function lerPedidos(projeto: string, molde?: { conselhos?: string[]; pedidos?: string } | null): Pedidos {
  const p = ler(join(projeto, "pedidos.json")) ?? {};
  const conselhos = [...new Set([...(molde?.conselhos ?? []), ...(p.conselhos ?? [])])].filter((c) => CONSELHOS.some((x) => x.id === c));
  const texto = [molde?.pedidos, p.texto].map((t) => String(t ?? "").trim()).filter(Boolean).join("\n");
  return { conselhos, texto };
}

const chaveDe = (p: Pedidos) => createHash("sha256").update(JSON.stringify(p)).digest("hex").slice(0, 16);

/** O que a IA responde, conferido: acabamento só dos que existem. */
export function lerAnalise(cru: any, chave: string): Analise {
  return {
    chave,
    no_plano: String(cru?.no_plano ?? "").trim(),
    acabamento: (Array.isArray(cru?.acabamento) ? cru.acabamento : []).map(String).filter((a: string) => a in ACABAMENTOS).slice(0, 3),
    jeito: (Array.isArray(cru?.jeito) ? cru.jeito : []).map((j: any) => ({ pedido: String(j?.pedido ?? ""), como: String(j?.como ?? "") })).filter((j: { como: string }) => j.como),
  };
}

/** Análise do texto livre (guardada em pedidos-analise.json; pedido igual = 0 token). */
export async function analisarPedidos(projeto: string, p: Pedidos, pecas: string, chamar: Chamador, guardarUso: (u: Uso) => void = () => {}): Promise<Analise | null> {
  if (!p.texto) return null;
  const arq = join(projeto, "pedidos-analise.json");
  const chave = chaveDe(p);
  const velha = ler(arq);
  if (velha?.chave === chave) return velha as Analise;
  const acab = Object.entries(ACABAMENTOS).map(([id, a]) => `- ${id}: ${a.nome}`).join("\n");
  const r = await chamar({
    ponto: "pedidos",
    modelo: "sonnet",
    regras: "Você é o editor de vídeo do AINCRAD. Responda em português, só JSON.",
    tarefa: `A pessoa fez estes pedidos para o vídeo. Nenhum pedido fica sem fazer: para cada um, diga o jeito de fazer com o que o editor tem. Se não existe uma peça pronta, combine as que existem (peças, textos, cor por cena cor=frio|quente|pb|duotone, transições tr=, sons) ou use um acabamento no vídeo inteiro.

PEDIDOS:
${p.texto}

ACABAMENTOS (efeito no vídeo inteiro, aplicado no fim da montagem):
${acab}

PEÇAS DO MOLDE:
${pecas}

Responda só JSON: {"no_plano":"ordens claras e curtas para quem monta o plano de cenas (vazio se o acabamento já resolve)","acabamento":["id"],"jeito":[{"pedido":"o pedido em poucas palavras","como":"como vai ficar no vídeo, em 1 frase simples"}]}`,
  });
  guardarUso(r.uso);
  const a = lerAnalise(extrairJson(r.texto), chave);
  writeFileSync(arq, JSON.stringify(a, null, 1));
  return a;
}

/** Bloco que entra no pedido do tratamento e do plano. */
export function pedidosNoPedido(p: Pedidos, a: Analise | null): string {
  const linhas = [
    ...p.conselhos.map((c) => `- ${CONSELHOS.find((x) => x.id === c)!.texto}`),
    ...(p.texto ? [`- pedido escrito: ${p.texto.replace(/\n/g, " / ")}`] : []),
    ...(a?.no_plano ? [`- como fazer: ${a.no_plano}`] : []),
    ...(a?.acabamento.length ? [`- o vídeo inteiro sai com ${a.acabamento.map((x) => ACABAMENTOS[x].nome).join(" + ")} na montagem (não repita isso cena a cena)`] : []),
  ];
  return linhas.length ? `\n\nPEDIDOS DA PESSOA PARA ESTE VÍDEO (ordens):\n${linhas.join("\n")}` : "";
}

/** Seção do briefing: o jeito que a IA deu em cada pedido. */
export function pedidosNoBriefing(p: Pedidos, a: Analise | null): string {
  if (!p.conselhos.length && !p.texto) return "";
  const l = ["## Seus pedidos", ""];
  for (const c of p.conselhos) l.push(`- ${CONSELHOS.find((x) => x.id === c)!.nome}`);
  for (const j of a?.jeito ?? []) l.push(`- ${j.pedido}: ${j.como}`);
  if (a?.acabamento.length) l.push(`- Acabamento no vídeo inteiro: ${a.acabamento.map((x) => ACABAMENTOS[x].nome).join(" + ")}`);
  return l.join("\n") + "\n";
}

/** Filtro de vídeo do acabamento escolhido para o projeto ("" = nenhum). */
export function filtroDoAcabamento(projeto: string): string {
  const a = ler(join(projeto, "pedidos-analise.json")) as Analise | null;
  return (a?.acabamento ?? []).filter((x) => x in ACABAMENTOS).map((x) => ACABAMENTOS[x].filtro).join(",");
}
