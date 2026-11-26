// Envio do vídeo para cada rede, pela API oficial: YouTube (upload retomável + capa + legenda .srt), Instagram
// (Reels, upload retomável do arquivo) e TikTok (Content Posting API, em pedaços). O arquivo sai do PC direto para a
// rede, sem passar por nenhum outro servidor.
import { closeSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { pedirJson, tokenDe, type Conta } from "./contas.ts";

export interface DadosYoutube { titulo: string; descricao: string; tags: string[]; privacidade?: "public" | "unlisted" | "private"; categoria?: string; publicarEm?: string | null }
export interface DadosLegenda { legenda: string }
export interface Resultado { link?: string; aviso?: string }

/** Lê um pedaço do arquivo (sem carregar o vídeo inteiro na memória). */
function pedaco(arquivo: string, ini: number, tam: number): Uint8Array<ArrayBuffer> {
  const fd = openSync(arquivo, "r");
  try {
    const b = new Uint8Array(tam);
    const lidos = readSync(fd, b, 0, tam, ini);
    return b.subarray(0, lidos);
  } finally { closeSync(fd); }
}

const PEDACO_YT = 32 * 1024 * 1024; // múltiplo de 256 KB

export async function publicarYoutube(c: Conta, arquivo: string, d: DadosYoutube, extras: { capa?: string; srt?: string; idioma?: string } = {}, aviso: (m: string) => void = () => {}): Promise<Resultado> {
  const token = await tokenDe(c);
  const tam = statSync(arquivo).size;
  const status: Record<string, unknown> = { privacyStatus: d.publicarEm ? "private" : (d.privacidade ?? "public"), selfDeclaredMadeForKids: false };
  // agendado: o próprio YouTube publica na hora marcada (o PC pode estar desligado)
  if (d.publicarEm) status.publishAt = new Date(d.publicarEm).toISOString();
  const ini = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json; charset=UTF-8", "x-upload-content-length": String(tam), "x-upload-content-type": "video/mp4" },
    body: JSON.stringify({ snippet: { title: d.titulo.slice(0, 100), description: d.descricao.slice(0, 5000), tags: d.tags, categoryId: d.categoria ?? "22", defaultLanguage: extras.idioma ?? "pt-BR", defaultAudioLanguage: extras.idioma ?? "pt-BR" }, status }),
  });
  if (!ini.ok) throw new Error(`YouTube: ${(await ini.text()).slice(0, 300)}`);
  const destino = ini.headers.get("location")!;
  let video: any = null;
  for (let pos = 0; pos < tam; pos += PEDACO_YT) {
    const b = pedaco(arquivo, pos, Math.min(PEDACO_YT, tam - pos));
    aviso(`YouTube: enviando ${Math.round((pos / tam) * 100)}%`);
    const r = await fetch(destino, { method: "PUT", headers: { authorization: `Bearer ${token}`, "content-length": String(b.length), "content-range": `bytes ${pos}-${pos + b.length - 1}/${tam}` }, body: b });
    if (r.status === 308) continue;
    if (!r.ok) throw new Error(`YouTube (envio): ${(await r.text()).slice(0, 300)}`);
    video = await r.json();
  }
  if (!video?.id) throw new Error("YouTube não devolveu o vídeo");
  const avisos: string[] = [];
  if (extras.capa) {
    const r = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${video.id}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "image/jpeg" }, body: readFileSync(extras.capa) });
    // capa própria só em canal verificado (o YouTube pede o telefone uma vez)
    if (!r.ok) avisos.push("a capa não entrou (o canal precisa estar verificado no YouTube)");
  }
  if (extras.srt) {
    const limite = "sharingan" + Date.now();
    const corpo = `--${limite}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ snippet: { videoId: video.id, language: extras.idioma ?? "pt-BR", name: "Português" } })}\r\n--${limite}\r\ncontent-type: application/octet-stream\r\n\r\n${readFileSync(extras.srt, "utf8")}\r\n--${limite}--`;
    const r = await fetch("https://www.googleapis.com/upload/youtube/v3/captions?uploadType=multipart&part=snippet", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": `multipart/related; boundary=${limite}` }, body: corpo });
    if (!r.ok) avisos.push("a legenda .srt não entrou");
  }
  return { link: `https://youtu.be/${video.id}`, aviso: avisos.join("; ") || undefined };
}

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** Troca a capa de um vídeo que já subiu (o id sai do link youtu.be/<id>). */
export async function trocarCapaYoutube(c: Conta, link: string, capa: string): Promise<void> {
  const id = link.match(/(?:youtu\.be\/|v=|shorts\/)([\w-]{6,})/)?.[1];
  if (!id) throw new Error("não achei o id do vídeo no link");
  const token = await tokenDe(c);
  const r = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${id}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "image/jpeg" }, body: readFileSync(capa) });
  if (!r.ok) throw new Error(r.status === 403 ? "o YouTube recusou a capa (o canal precisa estar verificado pelo telefone)" : `YouTube (capa): ${(await r.text()).slice(0, 200)}`);
}

export async function publicarInstagram(c: Conta, arquivo: string, d: DadosLegenda, aviso: (m: string) => void = () => {}): Promise<Resultado> {
  const token = await tokenDe(c);
  const g = "https://graph.instagram.com/v21.0";
  const q = (o: Record<string, string>) => new URLSearchParams({ ...o, access_token: token }).toString();
  // 1. o contêiner do Reels, com envio retomável do arquivo (não precisa de link público)
  const cont = await pedirJson(`${g}/${c.usuario}/media?${q({ media_type: "REELS", upload_type: "resumable", caption: d.legenda.slice(0, 2200), share_to_feed: "true" })}`, { method: "POST" });
  aviso("Instagram: enviando o vídeo");
  const tam = statSync(arquivo).size;
  const r = await fetch(cont.uri ?? `https://rupload.facebook.com/ig-api-upload/v21.0/${cont.id}`, { method: "POST", headers: { authorization: `OAuth ${token}`, offset: "0", file_size: String(tam) }, body: readFileSync(arquivo) });
  if (!r.ok) throw new Error(`Instagram (envio): ${(await r.text()).slice(0, 300)}`);
  // 2. espera o Instagram processar (até ~10 min)
  for (let i = 0; i < 120; i++) {
    const s = await pedirJson(`${g}/${cont.id}?${q({ fields: "status_code,status" })}`);
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram recusou o vídeo: ${s.status ?? s.status_code}`);
    aviso("Instagram: processando o vídeo");
    await esperar(5000);
  }
  // 3. publica
  const pub = await pedirJson(`${g}/${c.usuario}/media_publish?${q({ creation_id: cont.id })}`, { method: "POST" });
  const link = await pedirJson(`${g}/${pub.id}?${q({ fields: "permalink" })}`).then((x) => x.permalink as string).catch(() => undefined);
  return { link };
}

const MB = 1024 * 1024;
/** Pedaços do TikTok: de 5 a 64 MB (o último pode ter até 128 MB); vídeo pequeno vai de uma vez. */
export function pedacosTiktok(tam: number) {
  if (tam <= 64 * MB) return { chunk_size: tam, total_chunk_count: 1 };
  const chunk_size = 32 * MB;
  return { chunk_size, total_chunk_count: Math.floor(tam / chunk_size) };
}

export async function publicarTiktok(c: Conta, arquivo: string, d: DadosLegenda, aviso: (m: string) => void = () => {}): Promise<Resultado> {
  const token = await tokenDe(c);
  const h = { authorization: `Bearer ${token}`, "content-type": "application/json; charset=UTF-8" };
  // privacidade que a conta permite: app ainda não auditado pelo TikTok só posta como "só eu"
  const info = (await pedirJson("https://open.tiktokapis.com/v2/post/publish/creator_info/query/", { method: "POST", headers: h })).data;
  const opcoes: string[] = info.privacy_level_options ?? [];
  const privacidade = opcoes.includes("PUBLIC_TO_EVERYONE") ? "PUBLIC_TO_EVERYONE" : opcoes[0] ?? "SELF_ONLY";
  const tam = statSync(arquivo).size;
  const p = pedacosTiktok(tam);
  const ini = (await pedirJson("https://open.tiktokapis.com/v2/post/publish/video/init/", {
    method: "POST", headers: h,
    body: JSON.stringify({ post_info: { title: d.legenda.slice(0, 2200), privacy_level: privacidade, disable_comment: false, disable_duet: false, disable_stitch: false }, source_info: { source: "FILE_UPLOAD", video_size: tam, ...p } }),
  })).data;
  for (let i = 0; i < p.total_chunk_count; i++) {
    const de = i * p.chunk_size, ate = i === p.total_chunk_count - 1 ? tam : de + p.chunk_size;
    aviso(`TikTok: enviando ${Math.round((de / tam) * 100)}%`);
    const r = await fetch(ini.upload_url, { method: "PUT", headers: { "content-type": "video/mp4", "content-length": String(ate - de), "content-range": `bytes ${de}-${ate - 1}/${tam}` }, body: pedaco(arquivo, de, ate - de) });
    if (!r.ok) throw new Error(`TikTok (envio): ${(await r.text()).slice(0, 300)}`);
  }
  return { aviso: privacidade === "SELF_ONLY" ? "no TikTok saiu como “só eu” (o app ainda não foi aprovado pelo TikTok para postar público): mude a privacidade no app" : undefined };
}
