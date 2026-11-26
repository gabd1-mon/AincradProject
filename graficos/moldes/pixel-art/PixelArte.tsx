// Molde pixel art: as peças e a composição que monta o vídeo (modos/pixel-art.json). Tudo desenhado em código,
// em qualquer formato (9:16, 16:9, 1:1, 4:5): as medidas saem da largura e altura do vídeo.
import { areaSegura } from "../../areaSegura.tsx";
import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { caber, PixelTexto } from "./fonte.tsx";
import { Cenario, ICONES, moeda, ninja, Sprite, type NomeCenario, type PoseNinja } from "./sprites.tsx";

type Dados = Record<string, unknown>;
type Peca = React.FC<{ dados: Dados; duracao_s: number }>;

/** Tamanho do pixel: 1080 de largura (ou de altura, no horizontal) dá 8 px. */
const usePixel = () => {
  const { width, height, fps } = useVideoConfig();
  return { w: width, h: height, fps, u: Math.max(4, Math.round(Math.min(width, height) / 135)), vertical: height > width, seg: areaSegura(width, height) };
};
const str = (v: unknown, padrao = "") => (v === undefined || v === null ? padrao : String(v));
/** Posição em degraus de u (movimento de videogame, sem meio pixel). */
const passo = (v: number, u: number) => Math.round(v / u) * u;
/** Entrada com quique em degraus: 0 → 1 em `quadros`, passando um pouco do alvo. */
const quique = (f: number, quadros = 10) => {
  if (f <= 0) return 0;
  if (f >= quadros) return 1;
  const t = f / quadros;
  return Math.round((1 - Math.cos(t * Math.PI * 2.5) * Math.exp(-t * 4)) * 8) / 8;
};
const SOM = (nome: string, de = 0, volume = 0.5, dur?: number) => (
  <Sequence from={de} durationInFrames={dur} name={`som ${nome}`}><Audio src={staticFile(`pixel/sons/${nome}.wav`)} volume={volume} /></Sequence>
);
const cenarioDe = (d: Dados, padrao: NomeCenario): NomeCenario => (["dia", "noite", "rosa"].includes(str(d.cenario)) ? (str(d.cenario) as NomeCenario) : padrao);

/** Faíscas quadradas saindo de um ponto (estouro de videogame). */
const Faiscas: React.FC<{ f: number; x: number; y: number; u: number; n?: number; cores?: string[] }> = ({ f, x, y, u, n = 12, cores = ["#FFE14D", "#FFFFFF", "#FF8A1A"] }) =>
  f < 0 || f > 18 ? null : (
    <>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + random(`a${i}`) * 0.4, r = f * u * (2.2 + random(`r${i}`));
        return <div key={i} style={{ position: "absolute", left: passo(x + Math.cos(a) * r, u), top: passo(y + Math.sin(a) * r, u), width: 2 * u, height: 2 * u, background: cores[i % cores.length], opacity: f > 12 ? 0.5 : 1 }} />;
      })}
    </>
  );

// ---------- peças
/** Título grande que cai do céu e quica, em cima do cenário. */
const Titulo: Peca = ({ dados }) => {
  const f = useCurrentFrame();
  const { w, h, u } = usePixel();
  const { u: tu, linhas } = caber(str(dados.texto, "TÍTULO"), w * 0.86, u * 2.4, 3);
  return (
    <AbsoluteFill>
      <Cenario f={f} w={w} h={h} u={u} tema={cenarioDe(dados, "dia")} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingBottom: h * 0.12 }}>
        {linhas.map((l, i) => {
          const e = quique(f - i * 4, 12);
          return <div key={i} style={{ transform: `translateY(${passo((1 - e) * -h * 0.6, u)}px)` }}><PixelTexto linhas={[l]} u={tu} cor="#FFE14D" contorno="#111" sombra="#EB1D20" /></div>;
        })}
      </AbsoluteFill>
      <Faiscas f={f - 12} x={w / 2} y={h * 0.4} u={u} n={16} />
      {SOM("powerup", 2, 0.4)}
    </AbsoluteFill>
  );
};

/** Caixa de diálogo de RPG: o ninja na janelinha, o texto sendo digitado e a setinha piscando. */
const Dialogo: Peca = ({ dados, duracao_s }) => {
  const f = useCurrentFrame();
  const { w, h, u, fps, vertical, seg } = usePixel();
  const texto = str(dados.texto, "...");
  const nome = str(dados.nome);
  const bx = passo(Math.max(w * 0.05, seg.x0 + 2 * u), u), bw = passo(Math.min(w * 0.9, seg.x1 - seg.x0 - 4 * u), u), bh = passo(h * (vertical ? 0.22 : 0.36), u), by = passo(Math.min(h * 0.9, seg.y1 - 2 * u) - bh, u);
  const retrato = passo(Math.min(bh * 0.72, bw * 0.24), u);
  const { u: tu, linhas } = caber(texto, bw - retrato - 10 * u, u * 1.4, Math.max(2, Math.floor((bh - 6 * u) / (12 * u * 1.1))));
  const porQuadro = Math.max(1, texto.length / (fps * Math.min(duracao_s * 0.6, 1.6)));
  const mostrar = Math.floor(f * porQuadro);
  const fim = mostrar >= texto.length;
  const borda = (x: number, y: number, ww: number, hh: number, fundo: string) => (
    <div style={{ position: "absolute", left: x, top: y, width: ww, height: hh, background: fundo, boxShadow: `0 0 0 ${u}px #FFFFFF, 0 0 0 ${2 * u}px #111111, ${u}px ${2 * u}px 0 ${2 * u}px rgba(0,0,0,.5)` }} />
  );
  const entra = quique(f, 8);
  return (
    <AbsoluteFill>
      <Cenario f={f} w={w} h={h} u={u} tema={cenarioDe(dados, "noite")} />
      <div style={{ position: "absolute", inset: 0, transform: `translateY(${passo((1 - entra) * h * 0.4, u)}px)` }}>
        {/* o ninja fica em pé em cima da caixa, acenando */}
        <div style={{ position: "absolute", left: passo(w * 0.62, u), top: by - 2 * u - 16 * passo(Math.min(w, h) * 0.018, 1) }}><Sprite linhas={ninja("acena", f)} cel={passo(Math.min(w, h) * 0.018, 1)} /></div>
        {borda(bx, by, bw, bh, "#1B1F4A")}
        {borda(bx + 3 * u, by + 3 * u, retrato, retrato, "#3B8CFF")}
        <div style={{ position: "absolute", left: bx + 3 * u + (retrato - 14 * Math.floor(retrato / 16)) / 2, top: by + 3 * u + 2 * u }}><Sprite linhas={ninja("parado", f).slice(0, 12)} cel={Math.floor(retrato / 16)} /></div>
        {nome ? <div style={{ position: "absolute", left: bx + 2 * u, top: by - 9 * u }}><PixelTexto linhas={[nome.slice(0, 14)]} u={Math.max(3, Math.round(u * 0.8))} cor="#FFE14D" contorno="#111" alinhar="esquerda" /></div> : null}
        <div style={{ position: "absolute", left: bx + retrato + 7 * u, top: by + 3 * u }}><PixelTexto linhas={linhas} u={tu} cor="#FFFFFF" contorno="" mostrar={mostrar} alinhar="esquerda" /></div>
        {fim && Math.floor(f / 8) % 2 ? <div style={{ position: "absolute", left: bx + bw - 9 * u, top: by + bh - 9 * u }}><PixelTexto linhas={["▼"]} u={u} cor="#FFE14D" contorno="" /></div> : null}
      </div>
      {SOM("texto", 0, 0.25, Math.max(1, Math.ceil(texto.length / porQuadro)))}
    </AbsoluteFill>
  );
};

/** O ninja do canal: corre com o cenário rolando, pula batendo no bloco (sai moeda), acena ou comemora. */
const Heroi: Peca = ({ dados, duracao_s }) => {
  const f = useCurrentFrame();
  const { w, h, u, fps } = usePixel();
  const acao = (["corre", "pula", "acena", "comemora"].includes(str(dados.acao)) ? str(dados.acao) : "corre") as "corre" | "pula" | "acena" | "comemora";
  const cel = passo(Math.min(h * 0.012, w * 0.022), 1);
  const altura = 16 * cel, yChao = passo(h * 0.78, u);
  const total = Math.round(duracao_s * fps);
  const t0 = Math.round(total * 0.25);
  let pose: PoseNinja = acao === "corre" ? "corre" : acao === "acena" ? "acena" : acao === "comemora" ? "comemora" : "parado";
  let salto = 0;
  if (acao === "pula") {
    const k = f - t0;
    if (k >= 0 && k < 16) { pose = "pulo"; salto = Math.sin((k / 16) * Math.PI) * altura * 0.9; }
  }
  if (acao === "comemora") salto = Math.abs(Math.sin(f / 5)) * altura * 0.35;
  const xNinja = passo(w * 0.5 - 7 * cel, u);
  const bateu = acao === "pula" ? f - (t0 + 8) : -1;
  // a cabeça encosta no bloco bem no alto do pulo
  const blocoY = yChao - altura * 1.9 - 9 * cel;
  const { u: tu, linhas } = caber(str(dados.texto), w * 0.86, u * 1.8, 2);
  return (
    <AbsoluteFill>
      <Cenario f={f} w={w} h={h} u={u} tema={cenarioDe(dados, "dia")} anda={acao === "corre" ? 2.5 : 0} />
      {acao === "pula" ? (
        <div style={{ position: "absolute", left: passo(w * 0.5 - 5 * cel, u), top: passo(blocoY - (bateu >= 0 && bateu < 6 ? Math.sin((bateu / 6) * Math.PI) * cel * 2 : 0), u) }}><Sprite linhas={ICONES.bloco} cel={cel} /></div>
      ) : null}
      {bateu >= 0 && bateu < 24 ? <div style={{ position: "absolute", left: passo(w * 0.5 - 4 * cel, u), top: passo(blocoY - 9 * cel - bateu * cel * 0.8, u), opacity: bateu > 18 ? 0 : 1 }}><Sprite linhas={moeda(f)} cel={cel} /></div> : null}
      <div style={{ position: "absolute", left: xNinja, top: passo(yChao - altura - salto, u) }}><Sprite linhas={ninja(pose, f)} cel={cel} /></div>
      {acao === "comemora" ? <Faiscas f={f % 20} x={w / 2} y={yChao - altura * 1.5} u={u} cores={["#FF4F8B", "#3B8CFF", "#FFE14D", "#3CB043"]} /> : null}
      {linhas.length && str(dados.texto) ? <div style={{ position: "absolute", left: areaSegura(w, h).x0, right: w - areaSegura(w, h).x1, top: passo(Math.max(h * 0.05, areaSegura(w, h).y0 + 2 * u), u), display: "flex", flexDirection: "column", alignItems: "center", transform: `scale(${quique(f, 8)})` }}><PixelTexto linhas={linhas} u={tu} cor="#FFFFFF" contorno="#111" sombra="#2B2F4A" /></div> : null}
      {acao === "pula" ? <>{SOM("pulo", t0, 0.45)}{SOM("moeda", t0 + 8, 0.5)}</> : acao === "comemora" ? SOM("powerup", 0, 0.4) : null}
    </AbsoluteFill>
  );
};

/** Ícone gigante (coração, estrela, moeda, sino, troféu, raio) com estouro de faíscas e texto embaixo. */
const Icone: Peca = ({ dados }) => {
  const f = useCurrentFrame();
  const { w, h, u } = usePixel();
  const nome = Object.keys(ICONES).includes(str(dados.icone)) ? str(dados.icone) : "estrela";
  const linhasIcone = nome === "moeda" ? moeda(f) : ICONES[nome];
  const cel = passo(Math.min(w, h) * 0.05, 1);
  const larg = Math.max(...linhasIcone.map((l) => l.length)) * cel, alt = linhasIcone.length * cel;
  const e = quique(f, 10);
  const bob = passo(Math.sin(f / 6) * u * 1.5, u);
  const { u: tu, linhas } = caber(str(dados.texto), w * 0.86, u * 2, 2);
  const som = { moeda: "moeda", sino: "sino", coracao: "powerup", estrela: "powerup", trofeu: "powerup", raio: "hit" }[nome] ?? "powerup";
  return (
    <AbsoluteFill>
      <Cenario f={f} w={w} h={h} u={u} tema={cenarioDe(dados, nome === "coracao" ? "rosa" : "noite")} />
      <AbsoluteFill style={{ background: "rgba(0,0,0,.25)" }} />
      <Faiscas f={f - 6} x={w / 2} y={h * 0.42} u={u} n={18} cores={nome === "coracao" ? ["#FF4F8B", "#FFFFFF"] : undefined} />
      <div style={{ position: "absolute", left: (w - larg) / 2, top: passo(h * 0.42 - alt / 2, u) + bob, transform: `scale(${e})` }}><Sprite linhas={linhasIcone} cel={cel} /></div>
      {str(dados.texto) ? <div style={{ position: "absolute", left: 0, right: 0, top: passo(h * 0.42 + alt / 2 + 6 * u, u), display: "flex", justifyContent: "center", opacity: f > 6 ? 1 : 0 }}><PixelTexto linhas={linhas} u={tu} cor="#FFE14D" contorno="#111" sombra="#EB1D20" /></div> : null}
      {SOM(som, 1, 0.45)}
    </AbsoluteFill>
  );
};

/** Barra de vida/XP enchendo em blocos até o valor; em 100, "LEVEL UP!". */
const Barra: Peca = ({ dados }) => {
  const f = useCurrentFrame();
  const { w, h, u } = usePixel();
  const valor = Math.max(0, Math.min(100, Number(dados.valor ?? 100)));
  const rotulo = str(dados.rotulo, "XP").slice(0, 4);
  const blocos = 20, cheios = Math.min(Math.round((valor / 100) * blocos), Math.floor(f / 1.5));
  const bw = passo(w * 0.8, u), bloco = Math.floor((bw - 4 * u) / blocos), bh = 10 * u, bx = (w - bw) / 2, by = passo(h * 0.5, u);
  const cor = valor < 30 ? "#EB1D20" : valor < 70 ? "#FFE14D" : "#3CB043";
  const subiu = valor >= 100 && cheios >= blocos;
  const { u: tu, linhas } = caber(str(dados.texto), w * 0.86, u * 1.8, 2);
  return (
    <AbsoluteFill>
      <Cenario f={f} w={w} h={h} u={u} tema={cenarioDe(dados, "noite")} />
      <AbsoluteFill style={{ background: "rgba(0,0,0,.35)" }} />
      {str(dados.texto) ? <div style={{ position: "absolute", left: 0, right: 0, top: by - 20 * u - linhas.length * 12 * tu, display: "flex", justifyContent: "center" }}><PixelTexto linhas={linhas} u={tu} cor="#FFFFFF" contorno="#111" /></div> : null}
      <div style={{ position: "absolute", left: bx, top: by - 14 * u }}><PixelTexto linhas={[`${rotulo} ${Math.round((cheios / blocos) * 100)}%`]} u={u} cor="#FFE14D" contorno="#111" alinhar="esquerda" /></div>
      <div style={{ position: "absolute", left: bx, top: by, width: bw, height: bh, background: "#111", boxShadow: `0 0 0 ${u}px #FFFFFF` }}>
        {Array.from({ length: cheios }, (_, i) => <div key={i} style={{ position: "absolute", left: 2 * u + i * bloco, top: 2 * u, width: bloco - u, height: bh - 4 * u, background: cor }} />)}
      </div>
      {subiu && Math.floor(f / 5) % 2 ? <div style={{ position: "absolute", left: 0, right: 0, top: by + bh + 6 * u, display: "flex", justifyContent: "center" }}><PixelTexto linhas={["LEVEL UP!"]} u={Math.round(u * 1.6)} cor="#FFE14D" contorno="#111" sombra="#EB1D20" /></div> : null}
      {subiu ? <Faiscas f={f - Math.ceil(blocos * 1.5)} x={w / 2} y={by + bh / 2} u={u} n={18} /> : null}
      {SOM("sobe", 0, 0.35, Math.ceil(Math.round((valor / 100) * blocos) * 1.5))}
      {valor >= 100 ? SOM("powerup", Math.ceil(blocos * 1.5), 0.4) : null}
    </AbsoluteFill>
  );
};

/** Tabela de recordes (HIGH SCORE): as linhas entram uma a uma, a primeira pisca. */
const Placar: Peca = ({ dados }) => {
  const f = useCurrentFrame();
  const { w, h, u } = usePixel();
  const itens = (Array.isArray(dados.itens) ? dados.itens : []).slice(0, 6) as { nome?: unknown; valor?: unknown }[];
  const titulo = str(dados.titulo, "HIGH SCORE");
  const colunas = Math.floor((w * 0.86) / (6 * u));
  const lu = Math.max(4, Math.min(Math.round(u * 1.3), Math.floor((w * 0.86) / (6 * 22))));
  const max = Math.floor((w * 0.86) / (6 * lu));
  const linha = (i: number, it: { nome?: unknown; valor?: unknown }) => {
    const pos = ["1ST", "2ND", "3RD", "4TH", "5TH", "6TH"][i];
    const nome = str(it.nome).toUpperCase().slice(0, Math.max(3, max - pos.length - 9));
    const val = str(it.valor).slice(0, 7);
    const pontos = ".".repeat(Math.max(1, max - pos.length - nome.length - val.length - 2));
    return `${pos} ${nome}${pontos}${val}`.slice(0, max);
  };
  const cores = ["#FFE14D", "#FFFFFF", "#FF8A1A", "#BDE8FF", "#BDE8FF", "#BDE8FF"];
  const { u: tu, linhas: tl } = caber(titulo, w * 0.86, u * 2, 2);
  return (
    <AbsoluteFill style={{ background: "#0B0B1E" }}>
      {Array.from({ length: 40 }, (_, i) => <div key={i} style={{ position: "absolute", left: passo((i * 397) % w, u), top: passo((i * 223) % h, u), width: u, height: u, background: "#FFF", opacity: (f + i * 7) % 30 < 15 ? 0.8 : 0.2 }} />)}
      <div style={{ position: "absolute", left: 0, right: 0, top: passo(h * 0.2, u), display: "flex", justifyContent: "center" }}><PixelTexto linhas={tl} u={tu} cor={["#FF4F8B", "#FFE14D", "#3B8CFF"][Math.floor(f / 6) % 3]} contorno="#111" /></div>
      <div style={{ position: "absolute", left: (w - max * 6 * lu) / 2, top: passo(h * 0.2 + tl.length * 12 * tu + 8 * u, u) }}>
        {itens.map((it, i) => (f >= 4 + i * 5 ? <div key={i} style={{ marginBottom: 2 * u, opacity: i === 0 && Math.floor(f / 6) % 2 ? 0.55 : 1 }}><PixelTexto linhas={[linha(i, it)]} u={lu} cor={cores[i]} contorno="#111" alinhar="esquerda" /></div> : null))}
      </div>
      {itens.map((_, i) => <React.Fragment key={i}>{SOM("select", 4 + i * 5, 0.3)}</React.Fragment>)}
      {colunas ? null : null}
    </AbsoluteFill>
  );
};

/** Chamada para se inscrever: a mãozinha clica no botão, ele vira "INSCRITO ✓" e o sino toca. */
const Inscreva: Peca = ({ dados, duracao_s }) => {
  const f = useCurrentFrame();
  const { w, h, u, fps } = usePixel();
  const clique = Math.round(Math.min(duracao_s * fps * 0.45, fps * 0.9));
  const clicou = f >= clique;
  const texto = clicou ? str(dados.depois, "INSCRITO ✓") : str(dados.texto, "INSCREVA-SE");
  const { u: tu, linhas } = caber(texto, w * 0.62, u * 1.8, 1);
  const bw = passo(Math.max(w * 0.7, linhas[0].length * 6 * tu + 12 * u), u), bh = passo(12 * tu + 10 * u, u);
  const bx = (w - bw) / 2, by = passo(h * 0.5 - bh / 2, u);
  const afunda = f >= clique && f < clique + 4 ? u : 0;
  const ida = Math.min(1, f / Math.max(1, clique - 2));
  const cx = passo(w * 0.85 - (w * 0.85 - (bx + bw * 0.7)) * ida, u), cy = passo(h * 0.85 - (h * 0.85 - (by + bh * 0.6)) * ida, u);
  const cel = passo(Math.min(w, h) * 0.012, 1);
  const tremeSino = clicou ? passo(Math.sin((f - clique) * 1.4) * u * 1.5 * Math.max(0, 1 - (f - clique) / 30), 1) : 0;
  return (
    <AbsoluteFill>
      <Cenario f={f} w={w} h={h} u={u} tema={cenarioDe(dados, "dia")} />
      <div style={{ position: "absolute", left: bx, top: by + bh, width: bw, height: 2 * u - afunda, background: clicou ? "#555" : "#A51216" }} />
      <div style={{ position: "absolute", left: bx, top: by + afunda, width: bw, height: bh, background: clicou ? "#8A8F9E" : "#EB1D20", boxShadow: `0 0 0 ${u}px #111`, display: "flex", justifyContent: "center", alignItems: "center" }}>
        <PixelTexto linhas={linhas} u={tu} cor="#FFFFFF" contorno="#111" />
      </div>
      {clicou ? <div style={{ position: "absolute", left: bx + bw - 4 * cel, top: by - 12 * cel, transform: `translateX(${tremeSino}px) scale(${quique(f - clique, 8)})` }}><Sprite linhas={ICONES.sino} cel={cel * 1.4} /></div> : null}
      <Faiscas f={f - clique} x={bx + bw / 2} y={by + bh / 2} u={u} n={14} />
      <div style={{ position: "absolute", left: cx, top: cy }}><Sprite linhas={ICONES.cursor} cel={cel} /></div>
      {SOM("clique", clique, 0.5)}
      {SOM("sino", clique + 3, 0.4)}
    </AbsoluteFill>
  );
};

/** Número contando como placar de videogame, com moedas subindo e legenda embaixo. */
const Numero: Peca = ({ dados, duracao_s }) => {
  const f = useCurrentFrame();
  const { w, h, u, fps } = usePixel();
  const bruto = str(dados.numero, "0");
  const digitos = bruto.replace(/\D/g, "");
  const alvo = Number(digitos || 0);
  const conta = Math.min(1, f / Math.max(1, Math.round(Math.min(duracao_s * 0.6, 1.2) * fps)));
  const atual = digitos && /^\D*[\d.,\s]+\D*$/.test(bruto) ? bruto.replace(/[\d.,\s]+/, Math.round(alvo * conta).toLocaleString("pt-BR")) : bruto;
  const { u: nu, linhas } = caber(atual, w * 0.86, u * 3, 1);
  const { u: lu, linhas: ll } = caber(str(dados.legenda), w * 0.86, u * 1.6, 2);
  return (
    <AbsoluteFill>
      <Cenario f={f} w={w} h={h} u={u} tema={cenarioDe(dados, "noite")} />
      <AbsoluteFill style={{ background: "rgba(0,0,0,.3)" }} />
      {Array.from({ length: 6 }, (_, i) => {
        const k = (f * 1.2 + i * 17) % 60;
        return <div key={i} style={{ position: "absolute", left: passo(w * (0.12 + i * 0.15), u), top: passo(h * 0.85 - k * u * 1.6, u), opacity: k > 45 ? 0 : 1 }}><Sprite linhas={moeda(f + i * 2)} cel={Math.round(u * 1.2)} /></div>;
      })}
      <div style={{ position: "absolute", left: 0, right: 0, top: passo(h * 0.38, u), display: "flex", justifyContent: "center", transform: `scale(${conta >= 1 && f % 10 < 5 ? 1.04 : 1})` }}><PixelTexto linhas={linhas} u={nu} cor="#FFE14D" contorno="#111" sombra="#EB1D20" /></div>
      {str(dados.legenda) ? <div style={{ position: "absolute", left: 0, right: 0, top: passo(h * 0.38 + 14 * nu, u), display: "flex", justifyContent: "center" }}><PixelTexto linhas={ll} u={lu} cor="#FFFFFF" contorno="#111" /></div> : null}
      {[0, 6, 12, 18].map((q) => <React.Fragment key={q}>{SOM("moeda", q, 0.25)}</React.Fragment>)}
    </AbsoluteFill>
  );
};

export const PECAS_PIXEL: Record<string, Peca> = {
  px_titulo: Titulo, px_dialogo: Dialogo, px_heroi: Heroi, px_icone: Icone, px_barra: Barra, px_placar: Placar, px_inscreva: Inscreva, px_numero: Numero,
};

// ---------- vídeo montado
export interface CenaPixel {
  id: string; de_s: number; ate_s: number; tipo: "clipe" | "grafico"; segmento?: string; modelo?: string; dados?: Dados;
  transicao: string; sons: string[]; texto_na_tela?: string;
}
export interface PropsPixel { narracao: string; trilha?: string; duracao_s: number; cenas: CenaPixel[]; largura?: number; altura?: number }

/** Clipe em pixel art: a imagem é reduzida e ampliada sem suavizar (pixels grandes), com texto em pixel por cima. */
const ClipePixel: React.FC<{ src: string; texto?: string }> = ({ src, texto }) => {
  const { w, h, u } = usePixel();
  const k = Math.max(4, Math.round(u * 0.75));
  const [principal] = (texto ?? "").split("|");
  const { u: tu, linhas } = caber(principal ?? "", w * 0.86, u * 1.6, 2);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      <div style={{ width: w / k, height: h / k, transform: `scale(${k})`, transformOrigin: "0 0" }}>
        <OffthreadVideo src={staticFile(src)} muted style={{ width: "100%", height: "100%", objectFit: "cover", imageRendering: "pixelated", filter: "saturate(1.4) contrast(1.15)" }} />
      </div>
      {principal ? <div style={{ position: "absolute", left: areaSegura(w, h).x0, right: w - areaSegura(w, h).x1, bottom: passo(Math.max(h * 0.14, h - areaSegura(w, h).y1 + 2 * u), u), display: "flex", justifyContent: "center" }}><PixelTexto linhas={linhas} u={tu} cor="#FFE14D" contorno="#111" sombra="#EB1D20" /></div> : null}
    </AbsoluteFill>
  );
};

/** Entrada da cena em estilo videogame: blocos que somem (dissolve), clarão em degraus, zoom em degraus ou faixas tortas. */
const EntradaPixel: React.FC<{ tipo: string; id: string; children: React.ReactNode }> = ({ tipo, id, children }) => {
  const f = useCurrentFrame();
  const { w, h, u } = usePixel();
  if (tipo === "corte" || f > 10) return <AbsoluteFill>{children}</AbsoluteFill>;
  if (tipo === "zoom") return <AbsoluteFill style={{ transform: `scale(${1 + Math.max(0, 4 - Math.floor(f / 2)) * 0.05})` }}>{children}</AbsoluteFill>;
  if (tipo === "flash") return <AbsoluteFill>{children}<AbsoluteFill style={{ background: "#FFF", opacity: Math.max(0, 1 - Math.floor(f / 2) * 0.34) }} /></AbsoluteFill>;
  if (tipo === "glitch") {
    const faixas = 8;
    return (
      <AbsoluteFill>
        {Array.from({ length: faixas }, (_, i) => (
          <div key={i} style={{ position: "absolute", left: 0, right: 0, top: (i * h) / faixas, height: h / faixas + 1, overflow: "hidden" }}>
            <div style={{ position: "absolute", left: f < 6 ? passo((random(`${id}${i}${Math.floor(f / 2)}`) - 0.5) * 12 * u, u) : 0, top: (-i * h) / faixas, width: w, height: h }}>{children}</div>
          </div>
        ))}
      </AbsoluteFill>
    );
  }
  // dissolve em blocos (fade, luz, zoomblur e o resto)
  const b = 12 * u, cols = Math.ceil(w / b), lins = Math.ceil(h / b);
  return (
    <AbsoluteFill>
      {children}
      <svg width={w} height={h} style={{ position: "absolute", inset: 0, shapeRendering: "crispEdges" }}>
        {Array.from({ length: cols * lins }, (_, i) => (random(`${id}-${i}`) * 9 > f ? <rect key={i} x={(i % cols) * b} y={Math.floor(i / cols) * b} width={b} height={b} fill="#111" /> : null))}
      </svg>
    </AbsoluteFill>
  );
};

/** Efeitos que o plano pode pedir: os nomes do modo padrão viram o som de 8 bits mais parecido. */
const SONS_PIXEL = ["moeda", "pulo", "powerup", "select", "hit", "sino", "clique", "sobe", "texto"];
const SOM_PARECIDO: Record<string, string> = { whoosh: "select", flash: "select", impacto: "hit", grave: "hit", teclado: "texto", subida: "sobe", coracao: "moeda", plops: "clique" };

export const PixelArte: React.FC<PropsPixel> = ({ narracao, trilha, cenas }) => {
  const { fps, width, height } = useVideoConfig();
  const u = Math.max(4, Math.round(Math.min(width, height) / 135));
  const q = (s: number) => Math.round(s * fps);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {cenas.map((c) => {
        const de = q(c.de_s), quadros = Math.max(1, q(c.ate_s) - de);
        const P = c.modelo ? PECAS_PIXEL[c.modelo] : null;
        return (
          <Sequence key={c.id} from={de} durationInFrames={quadros} name={`${c.id} ${c.modelo ?? "clipe"}`}>
            <EntradaPixel tipo={c.transicao} id={c.id}>
              {c.tipo === "clipe" && c.segmento ? <ClipePixel src={c.segmento} texto={c.texto_na_tela} /> : null}
              {c.tipo === "grafico" ? (P ? <P dados={c.dados ?? {}} duracao_s={quadros / fps} /> : <Titulo dados={{ texto: c.modelo ?? "" }} duracao_s={quadros / fps} />) : null}
            </EntradaPixel>
          </Sequence>
        );
      })}
      {/* linhas de tubo (TV antiga), bem de leve */}
      <AbsoluteFill style={{ backgroundImage: `repeating-linear-gradient(0deg, rgba(0,0,0,.10) 0 ${Math.max(1, u / 4)}px, transparent ${Math.max(1, u / 4)}px ${u / 2}px)`, pointerEvents: "none" }} />
      {cenas.flatMap((c) =>
        c.sons.map((som) => {
          const nome = SONS_PIXEL.includes(som) ? som : SOM_PARECIDO[som];
          return nome ? <Sequence key={`${c.id}-${som}`} from={q(c.de_s)} name={`som ${nome}`}><Audio src={staticFile(`pixel/sons/${nome}.wav`)} volume={0.4} /></Sequence> : null;
        }),
      )}
      {trilha ? <Audio src={staticFile(trilha)} /> : null}
      <Audio src={staticFile(narracao)} />
    </AbsoluteFill>
  );
};
