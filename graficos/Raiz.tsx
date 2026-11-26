// Uma composição do Remotion por peça. A duração vem de props.duracao_s (o plano de cenas manda).
import React from "react";
import { Composition } from "remotion";
import { COMPONENTES, type PropsPeca } from "./pecas.tsx";
import { TELA } from "./tema.ts";
import { Documentario, type PropsDocumentario } from "./Documentario.tsx";
import { PixelArte, type PropsPixel } from "./moldes/pixel-art/PixelArte.tsx";
import { EstiloLivre, type PropsLivre } from "./moldes/livre/EstiloLivre.tsx";
import { Promo } from "./sharingan-promo/Promo.tsx";
import { Previas } from "./previas/Previas.tsx";

// amostra do kit dos moldes de referência (tema padrão: papel, serifa itálica no destaque)
const AMOSTRA_LIVRE: PropsLivre = {
  narracao: "sons/grave.wav", duracao_s: 10, largura: 1080, altura: 1920,
  cenas: [
    ["lv_tipografia", { texto: "pra *pensar*|o cérebro não *evoluiu*" }, "flash"], ["lv_palavra", { texto: "a mesma" }, "zoom"],
    ["lv_neon", { texto: "com certeza a *rodovia*|é mais *fácil*" }, "fade"], ["lv_pessoa", { texto: "" }, "corte"], ["lv_numero", { numero: "86 bilhões", legenda: "de *neurônios*" }, "zoom"],
  ].map(([modelo, dados, transicao], i) => ({ id: `C${i + 1}`, de_s: i * 2, ate_s: i * 2 + 2, tipo: "grafico" as const, modelo: modelo as string, dados: dados as Record<string, unknown>, transicao: transicao as string, sons: [], fala: "e o seu cérebro sabe disso" })),
};

// amostra do molde pixel art: uma cena de cada peça (para a folha de miniaturas)
const AMOSTRA_PIXEL: PropsPixel = {
  narracao: "sons/grave.wav", duracao_s: 16, largura: 1080, altura: 1920,
  cenas: [
    ["px_titulo", { texto: "Oi, bom dia!" }], ["px_dialogo", { texto: "Hoje eu vou te mostrar um truque de edição", nome: "Ninja" }],
    ["px_heroi", { acao: "pula", texto: "Bora começar" }], ["px_icone", { icone: "coracao", texto: "Deixa o like" }],
    ["px_barra", { texto: "Seu nível de edição", valor: 100 }], ["px_placar", { itens: [{ nome: "Você", valor: 9999 }, { nome: "Fulano", valor: 4200 }, { nome: "Ciclano", valor: 1300 }] }],
    ["px_inscreva", {}], ["px_numero", { numero: "2.908", legenda: "inscritos novos" }],
  ].map(([modelo, dados], i) => ({ id: `C${i + 1}`, de_s: i * 2, ate_s: i * 2 + 2, tipo: "grafico" as const, modelo: modelo as string, dados: dados as Record<string, unknown>, transicao: ["fade", "glitch", "flash", "zoom"][i % 4], sons: [] })),
};

const EXEMPLOS: Record<keyof typeof COMPONENTES, Record<string, unknown>> = {
  maquina_de_escrever: { texto: "Sabe o que me incomoda?" },
  numero_grande: { numero: "2.908", legenda: "dias sem derrota" },
  nome_gigante: { nome: "Erling Haaland" },
  quadro_vermelho: { legenda: "Japão 2 x 1 Espanha" },
  print_materia: { veiculo: "Jornal esportivo", titulo: "Com plano de 50 anos, federação japonesa quer ganhar a Copa do Mundo até 2050", destaque: "ganhar a Copa do Mundo" },
  placar: { time_a: "Japão", gols_a: 2, time_b: "Espanha", gols_b: 1, competicao: "Copa do Mundo 2022" },
  ranking: { titulo: "Artilheiros", destaque: "Messi", itens: [{ nome: "Messi", valor: 8 }, { nome: "Mbappé", valor: 7 }, { nome: "Haaland", valor: 7 }, { nome: "Kane", valor: 6 }] },
  trofeus: { titulo: "Tríplice coroa nacional", itens: ["Supercopa", "Copa do Rei", "LaLiga"] },
  foto: { legenda: "17 anos" },
  recorte: { titulo: "O moleque de 17 anos", texto: "que decidiu uma final contra o Real Madrid" },
  palavra_impacto: { palavra: "Herói", cor: "vermelho", apoio: "11 dias depois" },
  mapa: { lugar: "Mataró", lat: 41.54, lon: 2.44, pais: "ESP", legenda: "Onde tudo começou" },
  lado_a_lado: { esquerda: "Muito bom", direita: "Muito ruim", nome_esquerda: "Yamal", nome_direita: "???" },
  ilustracao: { cena: "joelho", titulo: "Só de joelho" },
};

export const Raiz: React.FC = () => (
  <>
    {(Object.keys(COMPONENTES) as (keyof typeof COMPONENTES)[]).map((id) => (
      <Composition
        key={id}
        id={id.replace(/_/g, "-")}
        component={COMPONENTES[id] as unknown as React.FC<Record<string, unknown>>}
        width={TELA.largura}
        height={TELA.altura}
        fps={TELA.fps}
        durationInFrames={90}
        defaultProps={{ dados: EXEMPLOS[id], duracao_s: 3 }}
        calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, Math.round(((props as unknown as PropsPeca<unknown>).duracao_s ?? 3) * TELA.fps)) })}
      />
    ))}
    <Composition
      id="documentario"
      component={Documentario as unknown as React.FC<Record<string, unknown>>}
      width={TELA.largura}
      height={TELA.altura}
      fps={TELA.fps}
      durationInFrames={300}
      defaultProps={{ narracao: "sons/grave.wav", duracao_s: 10, cenas: [] }}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, Math.round((props as unknown as PropsDocumentario).duracao_s * TELA.fps)) })}
    />
    <Composition
      id="pixel-art"
      component={PixelArte as unknown as React.FC<Record<string, unknown>>}
      width={1080}
      height={1920}
      fps={TELA.fps}
      durationInFrames={480}
      defaultProps={AMOSTRA_PIXEL as unknown as Record<string, unknown>}
      calculateMetadata={({ props }) => {
        const p = props as unknown as PropsPixel;
        return { durationInFrames: Math.max(1, Math.round(p.duracao_s * TELA.fps)), width: p.largura ?? 1080, height: p.altura ?? 1920 };
      }}
    />
    <Previas />
    <Composition id="sharingan-promo" component={Promo} width={1080} height={1920} fps={30} durationInFrames={900} />
    <Composition
      id="estilo-livre"
      component={EstiloLivre as unknown as React.FC<Record<string, unknown>>}
      width={1080}
      height={1920}
      fps={TELA.fps}
      durationInFrames={300}
      defaultProps={AMOSTRA_LIVRE as unknown as Record<string, unknown>}
      calculateMetadata={({ props }) => {
        const p = props as unknown as PropsLivre;
        return { durationInFrames: Math.max(1, Math.round(p.duracao_s * TELA.fps)), width: p.largura ?? 1080, height: p.altura ?? 1920 };
      }}
    />
  </>
);
