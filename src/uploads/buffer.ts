// Conector do Buffer: manda o vídeo para os canais que a pessoa ligou no Buffer (YouTube, Instagram, TikTok) pela API
// oficial do Buffer (GraphQL em api.buffer.com, token Bearer). O token fica em .contas/buffer.json, fora do git.
// O Buffer baixa o vídeo pela internet: por isso o vídeo precisa de um endereço público (http/https). Arquivo do PC
// não serve: o link local é recusado antes de qualquer envio.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PASTA_CONTAS } from "./contas.ts";

export const API_BUFFER = "https://api.buffer.com";
export type Servico = "youtube" | "instagram" | "tiktok";

const ARQ_TOKEN = () => join(PASTA_CONTAS(), "buffer.json");

export function lerTokenBuffer(): string | null {
  if (!existsSync(ARQ_TOKEN())) return null;
  const t = JSON.parse(readFileSync(ARQ_TOKEN(), "utf8")).token;
  return typeof t === "string" && t.trim() ? t.trim() : null;
}

export function gravarTokenBuffer(token: string) {
  if (!token?.trim()) throw new Error("cole o token da API do Buffer");
  mkdirSync(PASTA_CONTAS(), { recursive: true });
  writeFileSync(ARQ_TOKEN(), JSON.stringify({ token: token.trim() }, null, 1));
}

/** Só endereço público: http(s), sem localhost, IP privado ou arquivo do PC. */
export function urlPublica(url: string): string {
  let u: URL;
  try { u = new URL(url); } catch { throw new Error("o vídeo precisa de um endereço (http/https) que o Buffer consiga baixar"); }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("o vídeo precisa ser http ou https");
  const h = u.hostname.toLowerCase();
  const privado = h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h === "::1" || h === "[::1]" ||
    /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^0\./.test(h);
  if (privado) throw new Error("esse endereço é local (do seu PC): o Buffer não alcança. Suba o vídeo num lugar público e use o link");
  return u.toString();
}

export interface PedidoBuffer {
  /** id do canal no Buffer (24 caracteres hexadecimais, de list_channels) */
  canal: string;
  servico: Servico;
  videoUrl: string;
  /** legenda / texto do post */
  texto: string;
  /** título (YouTube e TikTok) */
  titulo?: string;
  /** vertical de até 3 min vira Short no YouTube; senão regularVideo */
  formato?: "vertical" | "horizontal";
  /** "YouTube categoryId": 22 = People & Blogs (padrão do app) */
  categoriaYoutube?: string;
  /**
   * addToQueue (padrão: entra na fila do Buffer), shareNow (publica já), customScheduled (usa dataAgendada),
   * saveToDraft = true guarda como rascunho sem publicar.
   */
  modo?: "addToQueue" | "shareNow" | "customScheduled";
  dataAgendada?: string;
  rascunho?: boolean;
}

const ID_CANAL = /^[a-f\d]{24}$/;

/** Monta o input do createPost (sem chamar a rede): testável sem token. */
export function montarPost(p: PedidoBuffer) {
  if (!ID_CANAL.test(p.canal)) throw new Error("id de canal inválido (use list_channels do Buffer)");
  const url = urlPublica(p.videoUrl);
  if (!p.texto?.trim() && p.servico !== "youtube") throw new Error("escreva o texto do post");
  const titulo = (p.titulo ?? p.texto ?? "").slice(0, 100);
  const metadata: Record<string, unknown> = {};
  if (p.servico === "youtube") {
    metadata.youtube = {
      type: p.formato === "horizontal" ? "regularVideo" : "short",
      title: titulo || "Vídeo",
      categoryId: p.categoriaYoutube ?? "22",
    };
  } else if (p.servico === "instagram") {
    metadata.instagram = { type: "reel", shouldShareToFeed: true };
  } else {
    metadata.tiktok = { title: titulo };
  }
  if (p.modo === "customScheduled" && !p.dataAgendada) throw new Error("agendar pede a data (dueAt)");
  return {
    channelId: p.canal,
    text: p.texto ?? "",
    assets: [{ video: { url } }],
    metadata,
    schedulingType: "automatic",
    mode: p.modo ?? "addToQueue",
    ...(p.dataAgendada ? { dueAt: p.dataAgendada } : {}),
    ...(p.rascunho ? { saveToDraft: true } : {}),
  };
}

const MUTACAO = `mutation CriarPost($input: CreatePostInput!) {
  createPost(input: $input) {
    ... on PostActionSuccess { post { id status } }
    ... on MutationError { message }
  }
}`;

export interface ResultadoBuffer { id: string; status: string }

/** Envia um vídeo para um canal do Buffer. `fetchImpl` deixa testar sem rede. */
export async function publicarNoBuffer(p: PedidoBuffer, token = lerTokenBuffer(), fetchImpl: typeof fetch = fetch): Promise<ResultadoBuffer> {
  if (!token) throw new Error("cadastre o token da API do Buffer antes (gravarTokenBuffer)");
  const input = montarPost(p);
  const r = await fetchImpl(API_BUFFER, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ query: MUTACAO, variables: { input } }),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Buffer: erro ${r.status}`);
  if (j.errors?.length) throw new Error(`Buffer: ${j.errors[0].message}`);
  const res = j.data?.createPost;
  if (!res || res.message) throw new Error(`Buffer: ${res?.message ?? "sem resposta"}`);
  return { id: res.post.id, status: res.post.status };
}
