// Vídeos sintéticos com resposta conhecida. Gerados pelo ffmpeg na primeira rodada dos testes.
import { join } from "node:path";

export const PASTA = join(import.meta.dirname, ".fixtures");
export const FPS = 30;
const S = "640x360";
const yuv = "format=yuv420p";

export interface Sintetico {
  arquivo: string;
  /** argumentos do ffmpeg depois de -y */
  args: string[];
}

const video = (nome: string, filtro: string, extra: string[] = []): Sintetico => ({
  arquivo: join(PASTA, nome),
  args: ["-filter_complex", filtro, ...extra, "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", join(PASTA, nome)],
});

/** Cortes secos nos quadros 60, 105, 180 e 246 (2,0 s · 3,5 s · 6,0 s · 8,2 s). */
export const CORTES_ESPERADOS = [60, 105, 180, 246];
export const cortes = video(
  "cortes.mp4",
  [
    `testsrc2=s=${S}:r=${FPS}:d=2,${yuv}[a]`,
    `smptebars=s=${S}:r=${FPS}:d=1.5,${yuv}[b]`,
    `mandelbrot=s=${S}:r=${FPS},trim=duration=2.5,setpts=PTS-STARTPTS,${yuv}[c]`,
    `rgbtestsrc=s=${S}:r=${FPS}:d=2.2,${yuv}[d]`,
    `testsrc2=s=${S}:r=${FPS}:d=1.8,hue=h=180,${yuv}[e]`,
    `[a][b][c][d][e]concat=n=5:v=1:a=0`,
  ].join(";"),
);

/** Sem corte. Uma caixa entra no quadro 60 e sai no 121; outra entra no 150 e sai no 211. */
export const MUDANCAS_ESPERADAS = [60, 121, 150, 211];
export const mudancas = video(
  "mudancas.mp4",
  `color=c=0x303030:s=${S}:r=${FPS}:d=8,` +
    `drawbox=x=60:y=60:w=200:h=120:color=white:t=fill:enable='between(t,2,4)',` +
    `drawbox=x=300:y=240:w=300:h=80:color=0xC0C0C0:t=fill:enable='between(t,5,7)',${yuv}`,
);

/** Câmera andando para o lado, sem corte e sem nada entrando. */
export const pan = video("pan.mp4", `smptehdbars=s=1920x360:r=${FPS}:d=8,crop=640:360:x='t*100':y=0,${yuv}`);

/** Vídeo em pé dentro do 16:9 com faixas pretas dos lados. */
export const pilar = video("pilar.mp4", `testsrc2=s=${S}:r=${FPS}:d=3,scale=202:360,pad=640:360:(ow-iw)/2:0:black,${yuv}`);
/** Faixas pretas em cima e embaixo. */
export const tarja = video("tarja.mp4", `testsrc2=s=${S}:r=${FPS}:d=3,scale=640:268,pad=640:360:0:(oh-ih)/2:black,${yuv}`);
/** Tela cheia. */
export const cheio = video("cheio.mp4", `testsrc2=s=${S}:r=${FPS}:d=3,${yuv}`);
/** Print flutuando sobre fundo escuro com vinheta, encostando só embaixo. */
export const flutuante = video(
  "flutuante.mp4",
  `color=c=0x141414:s=${S}:r=${FPS}:d=3,vignette[f];testsrc2=s=480x300:r=${FPS}:d=3[p];[f][p]overlay=80:60,${yuv}`,
);
/** Fundo preto com tarjas de texto vermelhas (máquina de escrever). */
export const textoNoPreto = video(
  "texto_no_preto.mp4",
  `color=c=black:s=${S}:r=${FPS}:d=3,` +
    `drawbox=x=100:y=150:w=100:h=20:color=red:t=fill,drawbox=x=250:y=150:w=100:h=20:color=red:t=fill,` +
    `drawbox=x=400:y=190:w=100:h=20:color=red:t=fill,${yuv}`,
);

/** Metade vermelha, metade azul. */
export const vermelhoAzul = video("vermelho_azul.mp4", `color=c=red:s=320x360:r=${FPS}:d=3[v];color=c=blue:s=320x360:r=${FPS}:d=3[a];[v][a]hstack,${yuv}`);
/** Cinza liso, sem e com vinheta. */
export const cinza = video("cinza.mp4", `color=c=0x808080:s=${S}:r=${FPS}:d=3,${yuv}`);
export const cinzaVinheta = video("cinza_vinheta.mp4", `color=c=0x808080:s=${S}:r=${FPS}:d=3,vignette,${yuv}`);

/** Tom de 1 kHz e o mesmo tom 6 dB mais alto. */
const tom = (nome: string, ganho: string): Sintetico => ({
  arquivo: join(PASTA, nome),
  args: ["-f", "lavfi", "-i", `sine=f=1000:d=5,volume=${ganho}`, "-c:a", "pcm_s16le", join(PASTA, nome)],
});
export const tomBase = tom("tom_base.wav", "0dB");
export const tomMais6 = tom("tom_mais6.wav", "6dB");

/** Vídeo em pé (202x360) com faixas pretas dos lados, com corte em 2 s e som: entrada da Etapa 2. */
export const pilarComSom: Sintetico = {
  arquivo: join(PASTA, "pilar_com_som.mp4"),
  args: [
    "-f", "lavfi", "-i", "sine=f=440:d=4",
    "-filter_complex",
    `testsrc2=s=${S}:r=${FPS}:d=2,${yuv}[a];smptebars=s=${S}:r=${FPS}:d=2,${yuv}[b];[a][b]concat=n=2:v=1:a=0,scale=202:360,pad=640:360:(ow-iw)/2:0:black,${yuv}[v]`,
    "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
    join(PASTA, "pilar_com_som.mp4"),
  ],
};

export const TODOS = [cortes, mudancas, pan, pilar, tarja, cheio, flutuante, textoNoPreto, vermelhoAzul, cinza, cinzaVinheta, tomBase, tomMais6, pilarComSom];
