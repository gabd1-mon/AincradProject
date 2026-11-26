// Agente estagiário: estuda cortes virais de OUTROS canais do mesmo jogo e anota o que faz eles prenderem (gancho,
// ritmo, legenda, enquadramento, headline). Roda UMA vez por projeto (economia de tokens) e guarda as lições num
// caderno que só cresce em qualidade: a cada projeto ele junta o que já sabia com o que viu e reescreve a lista
// (no máximo ~25 lições curtas). O agente que escolhe os momentos e o diretor leem esse caderno.
// Custo: busca e quadros saem do yt-dlp/FFmpeg (de graça); a IA recebe UMA imagem pequena (os quadros dos 3 vídeos
// mais vistos lado a lado) e responde só a lista nova.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pastaProjetos } from "../config.ts";
import { rodar } from "../ferramentas.ts";
import type { Chamador } from "../produzir/claude.ts";
import { extrairJson } from "../produzir/produzir.ts";
import { gravarJ } from "./projeto.ts";

const yt = () => { const l = join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".local", "bin", process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp"); return existsSync(l) ? l : "yt-dlp"; };
const caderno = () => join(pastaProjetos(), "_estagiario", "aprendizados.md");

const licoesRevisor = () => join(pastaProjetos(), "_estagiario", "licoes-do-revisor.md");

/** As lições (curtas) para entrar no pedido da IA: o que os virais ensinaram + os erros que o revisor pegou nos
 *  últimos cortes (o time evolui a cada vídeo). "" se ainda não tem nada. */
export function aprendizados(max = 1800): string {
  let virais = "", erros = "";
  try { virais = readFileSync(caderno(), "utf8").trim(); } catch { try { virais = readFileSync(join(import.meta.dirname, "..", "..", "cerebro-base", "virais.md"), "utf8").trim(); } catch { /* ainda não estudou */ } }
  try { erros = readFileSync(licoesRevisor(), "utf8").trim(); } catch { try { erros = readFileSync(join(import.meta.dirname, "..", "..", "cerebro-base", "licoes-do-revisor.md"), "utf8").trim(); } catch { /* ainda não revisou nada */ } }
  const partes = [virais && virais.slice(0, Math.round(max * 0.6)), erros && `Erros que o revisor pegou nos últimos cortes (não repita):\n${erros}`.slice(0, Math.round(max * 0.4))].filter(Boolean);
  return partes.join("\n").slice(0, max);
}

/** Guarda a lição que o revisor tirou de um corte (as 15 mais novas, sem repetir). Custo zero: vem na resposta dele. */
export function anotarLicao(licao: string) {
  const t = licao.replace(/\s+/g, " ").trim().slice(0, 200);
  if (t.length < 12) return;
  let atuais: string[] = [];
  try { atuais = readFileSync(licoesRevisor(), "utf8").split(/\r?\n/).map((x) => x.replace(/^- /, "").trim()).filter(Boolean); } catch { /* primeira */ }
  const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "").slice(0, 60);
  if (atuais.some((x) => norm(x) === norm(t))) return;
  const lista = [...atuais, t].slice(-15);
  mkdirSync(join(pastaProjetos(), "_estagiario"), { recursive: true });
  writeFileSync(licoesRevisor(), lista.map((x) => `- ${x}`).join("\n") + "\n", "utf8");
}

function baixarYt(args: string[]): Promise<void> {
  return new Promise((ok) => { const k = spawn(yt(), args, { windowsHide: true, stdio: "ignore" }); k.on("error", () => ok()); k.on("close", () => ok()); });
}
function json(args: string[]): Promise<any> {
  return new Promise((ok, falha) => {
    let out = "", err = "";
    const k = spawn(yt(), args, { windowsHide: true });
    k.stdout.on("data", (d) => (out += d));
    k.stderr.on("data", (d) => (err = (err + d).slice(-600)));
    k.on("error", falha);
    k.on("close", (c) => { if (c) return falha(new Error(err.trim().split("\n").pop() || `yt-dlp saiu com ${c}`)); try { ok(JSON.parse(out)); } catch (e) { falha(e as Error); } });
  });
}

/** Estuda os virais do jogo da live, uma vez por projeto. Nunca derruba a geração dos cortes (erro só vira aviso). */
export async function estagiario(p: string, chamar: Chamador, jogo: string, aviso: (m: string) => void = console.log) {
  const marca = join(p, "estagiario.json");
  if (existsSync(marca)) return;
  const tema = jogo || "GTA";
  aviso(`estagiário: estudando cortes virais de ${tema} de outros canais (uma vez por projeto)`);
  const pasta = join(p, "cortes", "tmp", "estagiario");
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(pasta, { recursive: true });
  try {
    // os curtos mais vistos de outros canais (busca de graça; nada de IA aqui)
    const r = await json(["--flat-playlist", "-J", "--no-warnings", `ytsearch25:${tema} cortes shorts`]);
    const vistos = new Set<string>();
    const lista = (r.entries ?? [])
      .filter((e: any) => e?.id && (e.duration ?? 0) > 8 && (e.duration ?? 999) <= 90 && (e.view_count ?? 0) > 0)
      .sort((a: any, b: any) => (b.view_count ?? 0) - (a.view_count ?? 0))
      .filter((e: any) => { const c = e.channel_id ?? e.channel ?? e.uploader ?? e.id; if (vistos.has(c)) return false; vistos.add(c); return true; })
      .slice(0, 3);
    if (!lista.length) throw new Error("não achei cortes virais para estudar");
    const tiras: string[] = [];
    for (const [i, e] of lista.entries()) {
      const arq = join(pasta, `v${i}.mp4`);
      await baixarYt(["-f", "bv*[height<=360][vcodec^=avc1]/bv*[height<=480]/worst", "--no-playlist", "--no-warnings", "-o", arq, `https://www.youtube.com/watch?v=${e.id}`]).catch(() => null);
      if (!existsSync(arq)) continue;
      // 8 quadros do vídeo numa tira (o começo pesa mais: o gancho)
      const tira = join(pasta, `t${i}.jpg`);
      const d = Number(e.duration) || 30;
      const tempos = [0.3, 1, 2, 3.5, d * 0.35, d * 0.55, d * 0.75, d * 0.95].map((t) => Math.min(d - 0.2, t));
      const quadros: string[] = [];
      for (const [k, t] of tempos.entries()) {
        const q = join(pasta, `q${i}-${k}.jpg`);
        await rodar("ffmpeg", ["-y", "-v", "error", "-ss", t.toFixed(2), "-i", arq, "-frames:v", "1", "-vf", "scale=120:-2", q]).catch(() => null);
        if (existsSync(q)) quadros.push(q);
      }
      if (quadros.length < 4) continue;
      await rodar("ffmpeg", ["-y", "-v", "error", ...quadros.flatMap((q) => ["-i", q]), "-filter_complex", `${quadros.map((_, k) => `[${k}:v]scale=120:213:force_original_aspect_ratio=decrease,pad=120:213:(ow-iw)/2:(oh-ih)/2[q${k}]`).join(";")};${quadros.map((_, k) => `[q${k}]`).join("")}hstack=inputs=${quadros.length}`, tira]);
      if (existsSync(tira)) tiras.push(tira);
    }
    if (!tiras.length) throw new Error("não consegui baixar os virais");
    const folha = join(pasta, "folha.jpg");
    await rodar("ffmpeg", ["-y", "-v", "error", ...tiras.flatMap((t) => ["-i", t]), "-filter_complex", tiras.length > 1 ? `${tiras.map((_, k) => `[${k}:v]`).join("")}vstack=inputs=${tiras.length}` : "[0:v]null", "-q:v", "5", folha]);
    const antes = aprendizados(4000);
    const resp = await chamar({
      ponto: "cortes-estagiario", modelo: "sonnet", imagem: folha,
      regras: "Você é um estagiário de edição de cortes virais que estuda a concorrência para o time editar melhor. Seja concreto e prático (o que fazer, não teoria). Responda só um JSON.",
      tarefa: `Jogo: ${tema}. A imagem tem ${tiras.length} cortes virais de outros canais, um por linha; cada linha mostra 8 quadros em ordem (os 4 primeiros são os segundos 0,3 / 1 / 2 / 3,5: o gancho).
${lista.map((e: any, i: number) => `Linha ${i + 1}: "${e.title}" · ${Math.round((e.view_count ?? 0) / 1000)} mil views · ${Math.round(e.duration ?? 0)} s`).join("\n")}

O que você já sabia (caderno atual):
${antes || "(vazio)"}

Olhe o que esses virais fazem para prender: gancho dos primeiros segundos, texto/headline na tela, legenda (tamanho, cor, posição), enquadramento (streamer x jogo), zoom e ritmo de cortes, duração, título.
Reescreva o caderno: junte o que já sabia com o que viu agora, tire repetição e o que se mostrou fraco, e deixe só as lições que mais fazem diferença.

JSON: {"licoes": ["lição curta e prática", ...] (no máximo 25)}`,
    });
    const licoes: string[] = (extrairJson(resp.texto)?.licoes ?? []).map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 25);
    if (licoes.length) {
      mkdirSync(join(pastaProjetos(), "_estagiario"), { recursive: true });
      writeFileSync(caderno(), licoes.map((x) => `- ${x}`).join("\n") + "\n", "utf8");
      aviso(`estagiário: caderno atualizado (${licoes.length} lições, estudou ${tiras.length} virais)`);
    }
    gravarJ(marca, { em: new Date().toISOString(), jogo: tema, estudados: lista.map((e: any) => ({ id: e.id, titulo: e.title, views: e.view_count })) });
  } catch (er) {
    aviso(`estagiário: não estudou desta vez (${(er as Error).message.slice(0, 120)})`);
    gravarJ(marca, { em: new Date().toISOString(), erro: (er as Error).message.slice(0, 200) });
  } finally {
    for (const f of existsSync(pasta) ? readdirSync(pasta) : []) if (f.endsWith(".mp4")) rmSync(join(pasta, f), { force: true });
  }
}
