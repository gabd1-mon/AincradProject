// Efeitos sonoros do canal, sintetizados (ruído e senoides pelo ffmpeg): sem licença de terceiros.
// Grava em graficos/public/sons/. O plano de cenas pede pelo nome (whoosh, teclado, impacto, grave, flash).
//
// uso: node scripts/gerar-sons.ts
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { rodar } from "../src/ferramentas.ts";

const PASTA = join(import.meta.dirname, "..", "graficos", "public", "sons");
mkdirSync(PASTA, { recursive: true });

export const SONS: Record<string, { args: string[]; descricao: string }> = {
  whoosh: {
    descricao: "passagem de ar curta, para troca de imagem",
    args: ["-f", "lavfi", "-i", "anoisesrc=c=pink:d=0.5:a=0.8:r=48000", "-af", "highpass=f=250,lowpass=f=5000,afade=t=in:curve=exp:d=0.3,afade=t=out:st=0.3:d=0.2,volume=0.9"],
  },
  impacto: {
    descricao: "pancada grave com estalo, para entrada forte",
    args: ["-f", "lavfi", "-i", "aevalsrc='0.9*sin(2*PI*52*t)*exp(-7*t)+0.35*sin(2*PI*104*t)*exp(-14*t)+0.25*(random(0)*2-1)*exp(-60*t)':d=0.7:s=48000", "-af", "lowpass=f=6000"],
  },
  grave: {
    descricao: "queda de grave (sub drop), para fechar uma ideia",
    args: ["-f", "lavfi", "-i", "aevalsrc='0.85*sin(2*PI*(110*t-45*t*t))*exp(-2.2*t)':d=1.2:s=48000"],
  },
  teclado: {
    descricao: "teclas de máquina de escrever, ~14 por segundo",
    args: ["-f", "lavfi", "-i", "aevalsrc='(random(0)*2-1)*0.7*exp(-500*mod(t+0.013*sin(37*t)\\,0.071))':d=3:s=48000", "-af", "highpass=f=1800,lowpass=f=9000,volume=0.8"],
  },
  flash: {
    descricao: "brilho agudo curto, para o flash branco",
    args: ["-f", "lavfi", "-i", "anoisesrc=c=white:d=0.35:a=0.5:r=48000", "-af", "highpass=f=4000,afade=t=in:d=0.02,afade=t=out:st=0.05:d=0.3,volume=0.7"],
  },
  subida: {
    descricao: "subida de tensão (riser) de 2 s que estoura no corte: ruído e tom subindo, para antes de uma revelação",
    args: ["-f", "lavfi", "-i", "aevalsrc='(0.35*sin(2*PI*(80*t+90*t*t))+0.25*(random(0)*2-1)*t/2)*pow(t/2\,2)':d=2:s=48000", "-af", "highpass=f=60,lowpass=f=7000,afade=t=out:st=1.95:d=0.05"],
  },
  // ---- comédia (agente de humor): sintetizados aqui, sem direito autoral
  fracasso: {
    descricao: "trombone triste (quatro notas descendo, a última tremendo), para plano que deu errado",
    args: ["-f", "lavfi", "-i", "aevalsrc='0.45*(sin(2*PI*311*t)+0.5*sin(2*PI*622*t)+0.25*sin(2*PI*933*t))*between(t\\,0\\,0.3)+0.45*(sin(2*PI*294*t)+0.5*sin(2*PI*588*t)+0.25*sin(2*PI*882*t))*between(t\\,0.36\\,0.66)+0.45*(sin(2*PI*277*t)+0.5*sin(2*PI*554*t)+0.25*sin(2*PI*831*t))*between(t\\,0.72\\,1.02)+0.45*(sin(2*PI*(262*t+1.2*sin(2*PI*6*t)))+0.5*sin(2*PI*(524*t+2.4*sin(2*PI*6*t)))+0.25*sin(2*PI*(786*t+3.6*sin(2*PI*6*t))))*between(t\\,1.08\\,2.3)*exp(-1.1*(t-1.08))':d=2.4:s=48000", "-af", "lowpass=f=2500,afade=t=in:d=0.02,volume=0.8"],
  },
  boing: {
    descricao: "mola (boing), para coisa boba ou personagem caindo de jeito ridículo",
    args: ["-f", "lavfi", "-i", "aevalsrc='0.7*sin(2*PI*(170*t+9*sin(2*PI*11*t)*exp(-2.5*t)))*exp(-3.2*t)':d=0.9:s=48000", "-af", "lowpass=f=3000"],
  },
  arranhao: {
    descricao: "arranhão de disco, para quebrar o clima quando algo sai do nada",
    args: ["-f", "lavfi", "-i", "aevalsrc='(random(0)*2-1)*abs(sin(2*PI*5*t))*exp(-3*t)+0.4*sin(2*PI*(600*t-500*t*t))*exp(-5*t)':d=0.6:s=48000", "-af", "highpass=f=500,lowpass=f=4500,volume=0.8"],
  },
  grilos: {
    descricao: "grilos no silêncio, para piada que ninguém riu ou silêncio constrangedor",
    args: ["-f", "lavfi", "-i", "aevalsrc='0.25*sin(2*PI*4600*t)*gt(sin(2*PI*38*t)\\,0)*lt(mod(t\\,0.62)\\,0.22)':d=2.5:s=48000", "-af", "highpass=f=3000,afade=t=in:d=0.2,afade=t=out:st=2.1:d=0.4"],
  },
  ding: {
    descricao: "sino curto (ding), para ideia genial ou acerto inesperado",
    args: ["-f", "lavfi", "-i", "aevalsrc='0.55*sin(2*PI*1320*t)*exp(-4*t)+0.25*sin(2*PI*2640*t)*exp(-7*t)+0.12*sin(2*PI*3960*t)*exp(-10*t)':d=1.2:s=48000"],
  },
  bonk: {
    descricao: "pancada oca (bonk) na cabeça, para burrice ou erro bobo",
    args: ["-f", "lavfi", "-i", "aevalsrc='0.9*sin(2*PI*(210*t-160*t*t))*exp(-22*t)+0.3*(random(0)*2-1)*exp(-90*t)':d=0.4:s=48000", "-af", "lowpass=f=2500"],
  },
  coracao: {
    descricao: "batida de coração (duas pancadas graves), para suspense",
    args: ["-f", "lavfi", "-i", "aevalsrc='0.9*sin(2*PI*48*t)*exp(-14*t)+0.7*sin(2*PI*44*(t-0.28))*exp(-14*(t-0.28))*gte(t\,0.28)':d=1:s=48000", "-af", "lowpass=f=300"],
  },
};

if (import.meta.main) {
  for (const [nome, s] of Object.entries(SONS)) {
    await rodar("ffmpeg", ["-v", "error", "-nostdin", "-y", ...s.args, "-ac", "2", "-c:a", "pcm_s16le", join(PASTA, `${nome}.wav`)]);
    console.log(`${nome}.wav: ${s.descricao}`);
  }
}
