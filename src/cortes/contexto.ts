// Agente de contexto: o revisor-chefe de cada corte pronto. Olha o vídeo final como quem assiste no feed e caça os
// erros que fazem a pessoa rolar: gancho fraco, falta de contexto (quem nunca viu a live não entende), o streamer
// sumido atrás de um B-roll, B-roll que não tem nada a ver com a fala, começo morto, final cortado no meio da reação,
// headline que mente, legenda traduzida duplicando a legenda do próprio jogo.
// Exigência: nota mínima 8. Abaixo disso ele TEM que corrigir (ou descartar o corte, se não tem salvação).
// Economia de tokens: UMA chamada por corte, com UMA imagem pequena (6 quadros numa tira) e a fala resumida; resposta
// em JSON curto. Corrige o próprio corte e a montagem roda de novo UMA vez só.
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { rodar } from "../ferramentas.ts";
import { chamarClaude, medido } from "../produzir/claude.ts";
import { extrairJson } from "../produzir/produzir.ts";
import { LAYOUTS, acharMoldeCorte } from "./moldes.ts";
import type { Corte } from "./projeto.ts";
import { anotarLicao } from "./estagiario.ts";
import { cerebroPara } from "../cerebro/cerebro.ts";

export interface Revisao { nota: number; historia: string; problemas: { t: number; tipo: string; detalhe: string }[]; corrigido: string[]; em: string; descartado?: boolean; nota_final?: number }

/** Pode ir para a fila de postagem: nota final (depois das correções) na nota mínima ou mais (padrão 8), e não descartado. */
export const aprovado = (r: { nota: number; nota_final?: number; descartado?: boolean } | undefined, min = NOTA_MINIMA) => !!r && !r.descartado && (r.nota_final ?? r.nota) >= min;

export const NOTA_MINIMA = 8;

const REGRAS = `Você é o revisor-chefe de cortes virais (Shorts/Reels/TikTok) de lives de jogo. Olho afiado, exigente, sem frescura: seu trabalho é achar o que faz a pessoa rolar o feed e mandar consertar.
Confira, nesta ordem:
1. GANCHO: os primeiros 3 a 5 s têm o pico (grito, ação louca, frase chocante, pergunta que dá curiosidade)? Se o começo é morno, é "gancho_fraco" e você escolhe o trecho mais forte do vídeo (segundos do vídeo final) para virar um flash-forward no começo, com uma PERGUNTA curta na tela.
2. CONTEXTO: alguém que NUNCA viu a live entende o que está acontecendo e por quê? Se não, é "sem_contexto": peça para puxar o começo para trás (até 15 s) e/ou escreva uma frase de contexto curtíssima. Se não tem como entender de jeito nenhum, "descartar": true.
3. CÂMERA: se o molde mostra o streamer, ele precisa aparecer (rosto de gente real, webcam). Cena do jogo ou B-roll no lugar dele é "camera_coberta".
4. B-ROLL: cada imagem por cima precisa ilustrar o que está sendo falado. Sem relação com a fala é "broll_sem_contexto".
5. RITMO: começo morto é "comeco_morto"; acabar antes da reação/resposta é "fim_cortado".
6. HEADLINE: fiel ao vídeo e dá vontade de assistir? Se mente ou é fraca, "headline" + uma melhor (CAIXA ALTA, até 8 palavras, PT-BR).
Dê a nota de 1 a 10 pelo quanto o vídeo prende do primeiro ao último segundo. Nota abaixo de ${NOTA_MINIMA} OBRIGA pelo menos uma correção (ou descartar).
Só aponte o que você VÊ na tira ou LÊ na fala. Responda só o JSON.`;

const seg = (x: unknown, max: number) => Math.max(0, Math.min(max, Number(x) || 0));

/**
 * Revisa um corte pronto. `inicio` = segundo do vídeo final em que a história começa (depois do gancho e da transição).
 * Devolve a revisão e o corte corrigido (ou null se não precisa mudar nada).
 */
export async function revisarCorte(p: string, c: Corte, video: string, fala: string, dur: number, inicio = 0, temTraducao = false, revisaoLicao = true): Promise<{ revisao: Revisao; corrigido: Corte | null }> {
  const mo = acharMoldeCorte(c.molde), lay = LAYOUTS[mo.layout];
  const tmp = join(p, "cortes", "tmp");
  mkdirSync(tmp, { recursive: true });
  // a tira: 6 quadros espalhados pelo vídeo, pequenos (barato de mandar)
  const folha = join(tmp, `revisao-${c.id}.jpg`);
  const vertical = lay.formato === "9:16";
  await rodar("ffmpeg", ["-y", "-v", "error", "-i", video, "-vf", `fps=${(6 / Math.max(1, dur)).toFixed(4)},scale=${vertical ? 200 : 320}:-2,tile=${vertical ? "6x1" : "3x2"}`, "-frames:v", "1", "-q:v", "6", folha]);
  if (!existsSync(folha)) throw new Error("não consegui tirar os quadros do corte");
  const tempos = Array.from({ length: 6 }, (_, i) => ((i + 0.5) * dur) / 6);
  const chamar = medido(p, chamarClaude);
  const r = await chamar({
    ponto: "cortes-contexto", modelo: "sonnet", imagem: folha,
    regras: REGRAS,
    tarefa: `Molde: ${lay.nome}${lay.usaCamera ? " (o streamer TEM que aparecer)" : " (sem câmera do streamer)"}. Duração: ${Math.round(dur)} s.${c.gancho ? ` Já abre com um flash-forward de ${Math.round(inicio)} s ("${c.gancho.texto}"); a história começa no segundo ${Math.round(inicio)}.` : ""}
Headline: ${c.headline || "(sem)"}${c.contexto ? `\nFrase de contexto na tela: ${c.contexto}` : ""}
O que o corte deveria contar: ${c.por_que || "-"}
REGRAS DO CÉREBRO (cobre também estas): ${cerebroPara("revisor", 1200).replace(/\n/g, " ")}
A tira tem 6 quadros, da esquerda para a direita, nos segundos ${tempos.map((t) => t.toFixed(0)).join(", ")}.${temTraducao ? "\nO vídeo tem legenda traduzida nossa (fala do jogo em inglês)." : ""}
FALA (segundo do vídeo final):
${fala.slice(0, 2500)}

JSON: {"nota": 1-10, "historia": "gancho → contexto → clímax → desfecho, como está", "problemas": [{"t": segundo, "tipo": "gancho_fraco|sem_contexto|camera_coberta|broll_sem_contexto|comeco_morto|fim_cortado|headline", "detalhe": "curto"}],
 "gancho_novo": {"de_s": 0, "ate_s": 0, "texto": "PERGUNTA CURIOSA", "transicao": "rebobinar|flash|corte"} (só com gancho_fraco), "contexto_texto": "" (só com sem_contexto),
 "puxar_comeco_s": 0-15, "cortar_comeco_s": 0-8, "estender_fim_s": 0-8, "headline_nova": "", "descartar": false,
 "licao": "o erro principal deste corte, como regra curta para os próximos (ex.: 'mostre por que ele está fugindo antes da perseguição')"}`,
  });
  const j = extrairJson(r.texto) ?? {};
  const problemas: Revisao["problemas"] = (Array.isArray(j.problemas) ? j.problemas : []).slice(0, 8).map((x: any) => ({ t: Number(x?.t) || 0, tipo: String(x?.tipo ?? ""), detalhe: String(x?.detalhe ?? "").slice(0, 160) }));
  // o time evolui a cada vídeo: a lição deste corte entra no caderno que o roteirista lê no próximo
  if (revisaoLicao && typeof j.licao === "string") anotarLicao(j.licao);
  const revisao: Revisao = { nota: Math.max(1, Math.min(10, Number(j.nota) || 5)), historia: String(j.historia ?? "").slice(0, 300), problemas, corrigido: [], em: new Date().toISOString() };
  if (j.descartar === true && revisao.nota < NOTA_MINIMA) {
    revisao.descartado = true;
    revisao.corrigido.push("descartado: sem contexto que dê para consertar");
    return { revisao, corrigido: null };
  }
  const novo: Corte = structuredClone(c);
  const tem = (tipo: string) => problemas.some((x) => x.tipo === tipo);
  // segundo do vídeo final → segundo da live (a história começa em `inicio`, depois do gancho)
  const vel = novo.ajustes?.velocidade ?? 1;
  const live = (t: number) => { let off = 0; const h = Math.max(0, t - inicio) * vel; for (const x of novo.trechos) { if (h < off + (x.ate - x.de)) return x.de + h - off; off += x.ate - x.de; } return novo.trechos.at(-1)!.ate; };
  if (tem("camera_coberta")) {
    novo.ajustes = { ...novo.ajustes, broll_camera: false };
    novo.cenas = novo.cenas.filter((x) => x.onde !== "metade");
    revisao.corrigido.push("tirei o B-roll que cobria o streamer");
  }
  if (tem("broll_sem_contexto")) {
    const ts = problemas.filter((x) => x.tipo === "broll_sem_contexto").map((x) => live(x.t));
    const antes = novo.cenas.length;
    novo.cenas = novo.cenas.filter((x) => !ts.some((t) => t >= x.de - 1.5 && t <= x.ate + 1.5));
    if (novo.cenas.length < antes) revisao.corrigido.push(`tirei ${antes - novo.cenas.length} B-roll(s) sem contexto`);
    // o B-roll que entra no lugar da câmera "vazia" também pode ser o sem contexto
    if (lay.usaCamera && novo.ajustes.broll_camera !== false) { novo.ajustes = { ...novo.ajustes, broll_camera: false }; revisao.corrigido.push("sem B-roll no lugar do streamer"); }
  }
  const t0 = novo.trechos[0], tN = novo.trechos.at(-1)!;
  const puxa = tem("sem_contexto") ? seg(j.puxar_comeco_s, 15) : 0;
  if (puxa >= 1) { t0.de = Math.max(0, t0.de - puxa); revisao.corrigido.push(`puxei ${puxa.toFixed(0)} s antes para dar contexto`); }
  const ctx = String(j.contexto_texto ?? "").trim();
  if (tem("sem_contexto") && ctx && ctx.length <= 60) { novo.contexto = ctx.toUpperCase(); revisao.corrigido.push(`contexto na tela: ${novo.contexto}`); }
  const corta = tem("comeco_morto") && !puxa ? seg(j.cortar_comeco_s, 8) : 0, estende = tem("fim_cortado") ? seg(j.estender_fim_s, 8) : 0;
  if (corta >= 0.5 && t0.ate - t0.de - corta > 4) { t0.de += corta; revisao.corrigido.push(`cortei ${corta.toFixed(1)} s de começo morto`); }
  if (estende >= 0.5) { tN.ate += estende; revisao.corrigido.push(`estendi o fim em ${estende.toFixed(1)} s para a reação caber`); }
  // gancho fraco: flash-forward com o trecho mais forte que o revisor apontou (dentro da história)
  const gn = j.gancho_novo;
  if (tem("gancho_fraco") && gn && typeof gn === "object") {
    const a = live(Number(gn.de_s) || 0), b = live(Number(gn.ate_s) || 0);
    if (b - a >= 1 && b - a <= 6) {
      novo.gancho = { de: a, ate: b, texto: String(gn.texto ?? "").trim().toUpperCase().slice(0, 60), transicao: ["rebobinar", "flash", "corte"].includes(gn.transicao) ? gn.transicao : "rebobinar", volta_texto: "" };
      revisao.corrigido.push(`gancho novo: ${(b - a).toFixed(1)} s do pico primeiro ("${novo.gancho.texto}")`);
    }
  }
  const hl = String(j.headline_nova ?? "").trim();
  if (tem("headline") && hl && hl.length <= 70 && hl !== c.headline) { novo.headline = hl.toUpperCase(); revisao.corrigido.push(`headline nova: ${novo.headline}`); }
  const mudou = JSON.stringify([novo.ajustes, novo.cenas, novo.trechos, novo.headline, novo.gancho, novo.contexto]) !== JSON.stringify([c.ajustes, c.cenas, c.trechos, c.headline, c.gancho, c.contexto]);
  return { revisao, corrigido: mudou ? novo : null };
}
