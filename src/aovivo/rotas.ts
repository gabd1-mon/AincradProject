// Rotas do agente ao vivo (/api/aovivo): começar a assistir uma live, parar, e o estado de cada uma (gravação e cortes).
// O agente roda num processo à parte (pode ficar horas), solto do painel: fechar o painel não para a live.
import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { rodar } from "../ferramentas.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join, resolve } from "node:path";
import { frases, lerEstado, matarArvore, raizAoVivo } from "./agente.ts";
import { EsquemaTranscricao, palavrasDe } from "../fala/transcrever.ts";
import { lerCamera, lerJ, lerMomentos, raizCortes } from "../cortes/projeto.ts";

const RAIZ_APP = resolve(import.meta.dirname, "..", "..");
const limpar = (s: unknown) => String(s ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
const vivo = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

export function estadoDe(nome: string) {
  const e = lerEstado(nome);
  if (!e) return null;
  const rodando = vivo(e.pid) && !["terminou", "parado", "erro"].includes(e.estado);
  // processo morreu no meio (PC desligou, painel fechado à força): mostra como parado
  return { ...e, rodando, estado: rodando ? e.estado : ["terminou", "parado", "erro"].includes(e.estado) ? e.estado : "parado" };
}

export async function rotaAoVivo(req: IncomingMessage, res: ServerResponse, nome: string | undefined, acao: string | undefined, ctx: { json: (res: ServerResponse, d: unknown, s?: number) => void; corpo: (req: IncomingMessage) => Promise<any> }) {
  const { json, corpo } = ctx;
  if (!nome) {
    if (req.method === "POST") {
      const b = await corpo(req);
      const n = limpar(b.nome) || `live-${new Date().toISOString().slice(0, 10)}`;
      const link = String(b.link ?? "").trim();
      if (!/^https?:\/\/\S+$/i.test(link) && !existsSync(link)) return json(res, { erro: "cole o link da live (YouTube, Twitch, Kick...)" }, 400);
      const atual = estadoDe(n);
      if (atual?.rodando) return json(res, { erro: "essa live já está sendo assistida" }, 409);
      const pasta = join(raizAoVivo(), n);
      mkdirSync(pasta, { recursive: true });
      const args = ["src/cli.ts", "aovivo", "--link", link, "--nome", n, "--forca", String(Number(b.forca) || 6), "--nota-min", String(Math.min(10, Math.max(1, Number(b.nota_min) || 8))), "--janela", String(Number(b.janela) || 120), "--max", String(Number(b.max) || 20)];
      if (b.texto) args.push("--texto", String(b.texto).slice(0, 300));
      if (b.nomes) args.push("--nomes", String(b.nomes).slice(0, 200));
      if (b.brolls === false) args.push("--sem-brolls");
      if (b.internet === false) args.push("--sem-internet");
      if (b.musica) args.push("--musica", String(b.musica));
      if (Number(b.min_dur) > 0) args.push("--min-dur", String(Math.min(170, Number(b.min_dur))));
      if (b.postar) args.push("--postar", String(b.postar));
      if (b.postar_ig) args.push("--postar-ig", String(b.postar_ig));
      if (b.postar || b.postar_ig) args.push("--por-dia", String(Number(b.por_dia) || 3));
      const saida = openSync(join(pasta, "agente.log"), "a");
      const k = spawn(process.execPath, args, { cwd: RAIZ_APP, detached: true, stdio: ["ignore", saida, saida], windowsHide: true });
      k.unref();
      closeSync(saida);
      // o estado já nasce para a tela não piscar vazio
      if (!lerEstado(n)) writeFileSync(join(pasta, "estado.json"), JSON.stringify({ nome: n, link, pid: k.pid, inicio: new Date().toISOString(), estado: "conectando", gravado_s: 0, transcrito_s: 0, procurado_ate_s: 0, clipes: [], opcoes: {}, log: ["começando…"] }));
      return json(res, estadoDe(n));
    }
    const pasta = raizAoVivo();
    const lista = existsSync(pasta) ? readdirSync(pasta).map(estadoDe).filter(Boolean) : [];
    // as que estão rodando sempre em cima; depois, da mais recente para a mais antiga
    const ligada = (v: { estado?: string }) => ["conectando", "gravando", "terminando"].includes(String(v.estado));
    return json(res, lista.sort((a, b) => Number(ligada(b!)) - Number(ligada(a!)) || String(b!.inicio).localeCompare(String(a!.inicio))));
  }
  const n = limpar(nome);
  // os dados de verdade de um corte sendo montado (a mesa de edição mostra cada etapa com eles): a câmera achada,
  // a fala do trecho e o que o agente diretor decidiu, tudo no tempo do corte
  if (acao === "clipe") {
    const num = Number(new URL(req.url ?? "/", "http://x").searchParams.get("n"));
    const c = lerEstado(n)?.clipes.find((x) => x.n === num);
    if (!c) return json(res, { erro: "corte não encontrado" }, 404);
    const p = join(raizCortes(), limpar(c.projeto));
    const corte = lerMomentos(p)?.cortes[0];
    const ini = corte?.trechos[0]?.de ?? Math.max(0, c.de - (c.base ?? c.de));
    const fim = corte?.trechos.at(-1)?.ate ?? ini + (c.ate - c.de);
    const t = lerJ(join(p, "transcricao.json"), EsquemaTranscricao);
    const fala = t ? frases(palavrasDe(t).filter((w) => w.fim > ini && w.inicio < fim)).map((f) => ({ t: Math.max(0, f.de - ini), texto: f.texto })) : [];
    const rel = <T extends { de: number; ate: number }>(xs: T[] = []) => xs.map((x) => ({ ...x, de: Math.max(0, x.de - ini), ate: Math.max(0, x.ate - ini) }));
    const cam = lerCamera(p);
    return json(res, {
      dur: fim - ini, fala, estilo: corte?.estilo ?? null,
      camera: cam?.caixa ? { ...cam.caixa, largura: cam.largura, altura: cam.altura } : null,
      planos: rel(corte?.planos), brolls: rel(corte?.cenas).map((b) => ({ de: b.de, ate: b.ate, onde: b.onde })),
      motions: rel(corte?.motions), baloes: rel(corte?.baloes),
    });
  }
  // o quadro de agora da live (o que o agente está vendo)
  if (acao === "quadro") {
    let f = join(raizAoVivo(), n, "agora.jpg");
    // sem o quadro da gravação (agente de antes da prévia, ou a imagem parou): tira o último quadro do pedaço que está
    // sendo gravado agora (no máximo um a cada 2 s)
    if (!existsSync(f) || Date.now() - statSync(f).mtimeMs > 8000) {
      const reserva = join(raizAoVivo(), n, "agora-reserva.jpg");
      if (!existsSync(reserva) || Date.now() - statSync(reserva).mtimeMs > 2000) {
        const ped = join(raizAoVivo(), n, "pedacos");
        // o pedaço que está sendo gravado agora; se ele acabou de nascer (vazio), o anterior
        const ultimos = existsSync(ped) ? readdirSync(ped).filter((x) => x.endsWith(".ts")).sort().slice(-2).reverse() : [];
        for (const u of ultimos) {
          const ok = await rodar("ffmpeg", ["-y", "-v", "error", "-sseof", "-1.5", "-i", join(ped, u), "-frames:v", "1", "-vf", "scale=640:-2,format=yuvj420p", "-q:v", "6", reserva]).then(() => true, (e) => { console.error(`prévia ao vivo (${n}/${u}): ${(e as Error).message.slice(0, 300)}`); return false; });
          if (ok && existsSync(reserva)) break;
        }
      }
      if (existsSync(reserva)) f = reserva;
    }
    try {
      const b = readFileSync(f);
      res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "no-store", "content-length": b.length });
      return void res.end(b);
    } catch { return json(res, { erro: "sem imagem ainda" }, 404); }
  }
  // apagar uma live já assistida: a gravação e o histórico saem; os cortes que ela fez ficam na lista da aba Cortes
  // excluir tudo de uma vez: para a live se ela estiver rodando (derruba o agente e o que ele abriu), apaga a gravação,
  // o histórico e os cortes que ela fez (os projetos na aba Cortes)
  if (!acao && req.method === "DELETE") {
    const pasta = join(raizAoVivo(), n);
    if (!existsSync(pasta)) return json(res, { erro: "não achei essa live" }, 404);
    const e = lerEstado(n);
    if (e?.pid && vivo(e.pid)) {
      writeFileSync(join(pasta, "parar"), new Date().toISOString());
      matarArvore(e.pid);
      await new Promise((r) => setTimeout(r, 2500));
    }
    let cortes = 0;
    for (const c of e?.clipes ?? []) {
      const p = join(raizCortes(), limpar(c.projeto));
      if (c.projeto && existsSync(p)) { rmSync(p, { recursive: true, force: true }); cortes++; }
    }
    // a gravação pode ficar presa por um instante (FFmpeg fechando): tenta de novo
    for (let k = 0; k < 5 && existsSync(pasta); k++) {
      try { rmSync(pasta, { recursive: true, force: true }); } catch { await new Promise((r) => setTimeout(r, 1000)); }
    }
    return json(res, { ok: true, cortes });
  }
  // mudar a exigência no meio da live: o agente lê o arquivo em 2 s (sem reiniciar). Live parada: fica guardada no estado.
  if (acao === "exigencia" && req.method === "POST") {
    const pasta = join(raizAoVivo(), n);
    const e = estadoDe(n);
    if (!e) return json(res, { erro: "não achei essa live" }, 404);
    const b = await corpo(req);
    const val = (x: unknown) => { const v = Math.round(Number(x)); return v >= 1 && v <= 10 ? v : NaN; };
    const muda: { forca?: number; notaMinima?: number } = {};
    if (b.forca != null) muda.forca = val(b.forca);
    if (b.nota_min != null) muda.notaMinima = val(b.nota_min);
    if (!Object.keys(muda).length || Object.values(muda).some((x) => Number.isNaN(x))) return json(res, { erro: "as notas vão de 1 a 10" }, 400);
    // junta com o que já foi pedido e o agente ainda não leu (exigência e nota mínima mudadas uma atrás da outra)
    let ja: any = {}; try { ja = JSON.parse(readFileSync(join(pasta, "exigencia.json"), "utf8")); } catch { /* primeira vez */ }
    writeFileSync(join(pasta, "exigencia.json"), JSON.stringify({ ...ja, ...muda, em: new Date().toISOString() }));
    const forca = muda.forca;
    if (!e.rodando) {
      const atual = lerEstado(n)!;
      atual.opcoes = { ...atual.opcoes, ...muda };
      writeFileSync(join(pasta, "estado.json"), JSON.stringify(atual, null, 1));
    }
    return json(res, { ok: true, ...muda, forca, rodando: e.rodando });
  }
  if (acao === "parar" && req.method === "POST") {
    const pasta = join(raizAoVivo(), n);
    if (!existsSync(pasta)) return json(res, { erro: "não achei essa live" }, 404);
    writeFileSync(join(pasta, "parar"), new Date().toISOString());
    // o agente para sozinho em segundos; se ele estiver travado (esperando a IA, por exemplo), em 15 s o painel
    // derruba ele e tudo que ele abriu, e marca a fila como cancelada
    const e = lerEstado(n);
    if (e?.pid) setTimeout(() => {
      if (!vivo(e.pid)) return;
      matarArvore(e.pid);
      const atual = lerEstado(n);
      if (atual) {
        for (const c of atual.clipes) if (c.estado === "na fila" || c.estado === "montando") c.estado = "cancelado";
        Object.assign(atual, { estado: "parado", analisando: false, log: [...atual.log, `${new Date().toLocaleTimeString("pt-BR")} parado à força (o agente não respondeu)`] });
        writeFileSync(join(pasta, "estado.json"), JSON.stringify(atual, null, 1));
      }
    }, 15_000);
    return json(res, estadoDe(n));
  }
  const e = estadoDe(n);
  return e ? json(res, e) : json(res, { erro: "não achei essa live" }, 404);
}
