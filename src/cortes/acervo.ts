// Aba "Meus cortes": todos os vídeos prontos de todas as lives num lugar só, com onde e quando cada um foi (ou vai ser)
// postado (a fila da aba Uploads), e o botão de excluir o corte que a pessoa não quer mais.
import { createReadStream, existsSync, readdirSync, rmSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join, resolve } from "node:path";
import { lerAgenda, mudarItens, type Item } from "../uploads/rotas.ts";
import { lerContas } from "../uploads/contas.ts";
import { trocarCapaYoutube } from "../uploads/redes.ts";
import { capaDoCorte, fazerThumbCorte, temCapa } from "./thumb.ts";
import { gravarJ, lerMomentos, raizCortes } from "./projeto.ts";

const mesmo = (a?: string, b?: string) => !!a && !!b && resolve(a).toLowerCase() === resolve(b).toLowerCase();
/** Os itens da fila que são deste corte (pelo arquivo, ou pelo nome "projeto · id" de versões antigas do arquivo). */
const daFila = (fila: Item[], proj: string, id: string, arquivo?: string) => fila.filter((i) => mesmo(i.arquivo, arquivo) || i.video === `${proj} · ${id}`);

export function listarAcervo() {
  const raiz = raizCortes(), fila = lerAgenda(), out = [];
  if (!existsSync(raiz)) return [];
  for (const proj of readdirSync(raiz)) {
    const m = lerMomentos(join(raiz, proj));
    for (const c of m?.cortes ?? []) {
      if (!c.arquivo || !existsSync(c.arquivo)) continue;
      const dur = c.trechos.reduce((s, t) => s + t.ate - t.de, 0) / (c.ajustes?.velocidade ?? 1);
      const posts = daFila(fila, proj, c.id, c.arquivo).filter((i) => i.estado !== "cancelado").map((i) => ({
        id: i.id, rede: i.rede, conta: i.nome_conta, estado: i.estado, quando: i.quando, link: i.link ?? null, erro: i.erro ?? null,
        // YouTube agendado na própria rede: já subiu, a rede publica sozinha na hora marcada
        naRede: !!i.naRede, titulo: i.dados?.titulo ?? String(i.dados?.legenda ?? "").split("\n")[0],
      })).sort((a, b) => String(a.quando).localeCompare(String(b.quando)));
      out.push({ projeto: proj, id: c.id, tipo: c.tipo, titulo: c.titulo, headline: c.headline, nota: c.revisao?.nota_final ?? c.revisao?.nota ?? c.forca ?? null,
        duracao: Math.round(dur), criado: statSync(c.arquivo).mtime.toISOString(), posts,
        capa: temCapa(c) ? statSync(capaDoCorte(c)).mtimeMs : null, capaTexto: daFila(fila, proj, c.id, c.arquivo).filter((i) => i.rede === "youtube" && i.dados?.capa_texto).at(-1)?.dados?.capa_texto ?? c.headline ?? "" });
    }
  }
  return out.sort((a, b) => b.criado.localeCompare(a.criado));
}

/** Exclui o corte: cancela o que ainda ia ser postado, apaga o vídeo do PC e tira o corte da live. */
export function excluirDoAcervo(proj: string, id: string) {
  const p = join(raizCortes(), proj), m = lerMomentos(p);
  const c = m?.cortes.find((x) => x.id === id);
  if (!m || !c) throw new Error("corte não encontrado");
  const fila = daFila(lerAgenda(), proj, id, c.arquivo);
  if (fila.some((i) => i.estado === "enviando")) throw new Error("esse corte está sendo enviado agora; espere terminar");
  const cancelados = mudarItens(fila.filter((i) => i.estado === "esperando").map((i) => i.id), { estado: "cancelado" });
  const postados = fila.filter((i) => i.estado === "feito").length;
  if (c.arquivo) for (const f of [c.arquivo, c.arquivo.replace(/\.mp4$/, ".jpg"), c.arquivo.replace(/\.mp4$/, ".capa.jpg")]) rmSync(f, { force: true });
  m.cortes = m.cortes.filter((x) => x.id !== id);
  gravarJ(join(p, "momentos.json"), m);
  return { ok: true, cancelados, postados };
}

/** Refaz a capa com outro texto e põe nos posts do YouTube: o que ainda vai subir leva a nova; o que já subiu é trocado lá. */
export async function refazerCapa(proj: string, id: string, texto: string) {
  const p = join(raizCortes(), proj), c = lerMomentos(p)?.cortes.find((x) => x.id === id);
  if (!c?.arquivo) throw new Error("corte não encontrado");
  const capa = await fazerThumbCorte(p, c, texto || c.headline || c.titulo);
  const fila = daFila(lerAgenda(), proj, id, c.arquivo).filter((i) => i.rede === "youtube" && i.estado !== "cancelado");
  mudarItens(fila.filter((i) => i.estado === "esperando").map((i) => i.id), { capa });
  for (const i of fila.filter((x) => x.estado === "esperando")) mudarItens([i.id], { dados: { ...i.dados, capa_texto: texto } });
  const avisos: string[] = [];
  for (const i of fila.filter((x) => x.estado === "feito" && x.link)) {
    const conta = lerContas().find((x) => x.id === i.conta);
    if (!conta) continue;
    await trocarCapaYoutube(conta, i.link!, capa).catch((e) => avisos.push((e as Error).message));
  }
  return { ok: true, aviso: avisos.join("; ") || undefined, trocados: fila.filter((x) => x.estado === "feito").length };
}

type Ctx = { json: (res: ServerResponse, d: unknown, s?: number) => void; servirVideo: (req: IncomingMessage, res: ServerResponse, f: string) => void; corpo?: (req: IncomingMessage) => Promise<Record<string, unknown>> };
export function rotaAcervo(req: IncomingMessage, res: ServerResponse, url: URL, proj: string | undefined, acao: string | undefined, ctx: Ctx) {
  if (!proj) return ctx.json(res, listarAcervo());
  if (!/^[\w.-]+$/.test(proj)) return ctx.json(res, { erro: "live inválida" }, 400);
  const id = String(url.searchParams.get("id") ?? "");
  if (!/^[\w-]+$/.test(id)) return ctx.json(res, { erro: "corte inválido" }, 400);
  if (acao === "video") {
    const c = lerMomentos(join(raizCortes(), proj))?.cortes.find((x) => x.id === id);
    if (!c?.arquivo || !existsSync(c.arquivo)) return ctx.json(res, { erro: "vídeo não encontrado" }, 404);
    return ctx.servirVideo(req, res, c.arquivo);
  }
  if (acao === "capa" && req.method === "GET") {
    const c = lerMomentos(join(raizCortes(), proj))?.cortes.find((x) => x.id === id);
    if (!c || !temCapa(c)) return ctx.json(res, { erro: "sem capa" }, 404);
    res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "no-cache" });
    createReadStream(capaDoCorte(c)).pipe(res);
    return;
  }
  if (acao === "capa" && req.method === "POST") {
    return (ctx.corpo ? ctx.corpo(req) : Promise.resolve({} as Record<string, unknown>))
      .then((b) => refazerCapa(proj, id, String(b.texto ?? "").slice(0, 60)))
      .then((r) => ctx.json(res, r), (e) => ctx.json(res, { erro: (e as Error).message }, 409));
  }
  if (req.method === "DELETE") {
    try { return ctx.json(res, excluirDoAcervo(proj, id)); } catch (e) { return ctx.json(res, { erro: (e as Error).message }, 409); }
  }
  return ctx.json(res, { erro: "não achei" }, 404);
}
