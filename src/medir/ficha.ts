// Ficha técnica (ffprobe), impressão digital do arquivo e volume (EBU R128 pelo loudnorm do ffmpeg).
import { createHash } from "node:crypto";
import { createReadStream, statSync } from "node:fs";
import { basename } from "node:path";
import { rodar } from "../ferramentas.ts";

export interface Ficha {
  duracao_s: number;
  largura: number;
  altura: number;
  fps: number;
  fps_variavel: boolean;
  codec_video: string;
  tem_audio: boolean;
  codec_audio: string | null;
}

const fracao = (s: string | undefined) => {
  if (!s) return 0;
  const [a, b] = s.split("/").map(Number);
  return b ? a / b : a;
};

export async function lerFicha(video: string): Promise<Ficha> {
  const { stdout } = await rodar("ffprobe", ["-v", "error", "-show_format", "-show_streams", "-of", "json", video]);
  const j = JSON.parse(stdout.toString("utf8"));
  const v = j.streams.find((s: { codec_type: string }) => s.codec_type === "video");
  const a = j.streams.find((s: { codec_type: string }) => s.codec_type === "audio");
  if (!v) throw new Error(`sem faixa de vídeo: ${video}`);
  const r = fracao(v.r_frame_rate);
  const media = fracao(v.avg_frame_rate);
  return {
    duracao_s: Math.round(Number(j.format.duration) * 1000) / 1000,
    largura: v.width,
    altura: v.height,
    fps: Math.round((media || r) * 1000) / 1000,
    fps_variavel: media > 0 && Math.abs(media - r) > 0.01,
    codec_video: v.codec_name,
    tem_audio: !!a,
    codec_audio: a ? a.codec_name : null,
  };
}

export function sha256(arquivo: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const h = createHash("sha256");
    createReadStream(arquivo)
      .on("data", (d) => h.update(d))
      .on("error", reject)
      .on("end", () => resolve(h.digest("hex")));
  });
}

export function infoArquivo(arquivo: string) {
  return { nome: basename(arquivo), bytes: statSync(arquivo).size };
}

export interface Volume {
  lufs_integrado: number;
  pico_real_dbtp: number;
  lra: number;
}

/** Volume percebido do áudio inteiro. null quando não há faixa de áudio. */
export async function medirVolume(video: string, temAudio: boolean): Promise<Volume | null> {
  if (!temAudio) return null;
  const { stderr } = await rodar("ffmpeg", ["-hide_banner", "-nostdin", "-i", video, "-vn", "-sn", "-af", "loudnorm=print_format=json", "-f", "null", "-"]);
  const ini = stderr.lastIndexOf("{");
  const j = JSON.parse(stderr.slice(ini, stderr.indexOf("}", ini) + 1));
  return { lufs_integrado: Number(j.input_i), pico_real_dbtp: Number(j.input_tp), lra: Number(j.input_lra) };
}
