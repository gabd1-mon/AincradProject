// Produção num estilo de cinema (motor completo): prepara o projeto do estilo, o Claude em modo agente adapta à fala,
// as imagens do briefing saem de quadros soltos do próprio motor e, depois da aprovação, o build.sh renderiza.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { Script } from "node:vm";
import { usaLocal, type Chamador, type Resposta, type Uso } from "../produzir/claude.ts";
import type { Tratamento } from "../produzir/tratamento.ts";
import { ajustesDoBriefing, aprendizadoNoPedido, colherNotas } from "../produzir/aprendizado.ts";
import { ambiente, BLENDER, estilosCinema, LEMO, MG, pedidoAgente, prepararEstilo, renderizar, stills } from "./cinema.ts";

const REGRAS = "Você é diretor e programador de filmes em código do AINCRAD. Trabalha só dentro da pasta do estilo, segue o tratamento e a técnica do estilo, escreve em PT-BR com acento certo e confere o resultado em quadros soltos antes de terminar.";

// a IA deixa o que aprendeu; o código guarda no aprendizado.md do molde e apaga o arquivo
const NOTAS_DIRETOR = `

ANTES DE RESPONDER OK: escreva NOTAS-DIRETOR.md na pasta do estilo, curto, só com o que for NOVO (não repita o que já está em "O QUE ESTE MOLDE JÁ APRENDEU"):
## LICOES
- uma linha por regra GERAL tirada dos AJUSTES do Paulo (vale para qualquer vídeo deste molde; nada específico deste assunto). Sem ajustes, deixe vazio.
## NOTAS
- até 4 atalhos que economizariam tempo no próximo vídeo (função do motor que resolve tal coisa, armadilha de layout, erro que você cometeu e como evitou).`;

const formatoDe = (projeto: string) => {
  const f = join(projeto, "formato.json");
  const j = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
  return { largura: j?.largura ?? 1080, altura: j?.altura ?? 1920 };
};

/** Adapta o estilo à fala, gera as imagens do briefing e escreve briefing.md e cenas.json (uma cena por parte do arco). */
export async function briefingCinema(projeto: string, id: string, trat: Tratamento, tratMd: string, duracao: number, chamar: Chamador, guardarUso: (u: Uso) => void, aviso: (t: string) => void) {
  const e = estilosCinema()[id];
  if (!e) throw new Error(`estilo de cinema desconhecido: ${id}`);
  if (e.motor === "blender" ? !existsSync(BLENDER) : !existsSync(join(e.motor === "mg" ? MG : LEMO, "node_modules"))) throw new Error(e.motor === "blender" ? `Blender não encontrado (${BLENDER}): instale o Blender 5 ou defina SHARINGAN_BLENDER` : "os motores de cinema não estão instalados: rode node scripts/instalar-motores.ts");
  const fmt = formatoDe(projeto);
  aviso(`preparando o estilo ${e.nome}`);
  const pasta = prepararEstilo(projeto, e);
  // memória do molde: o que o Paulo já corrigiu e os atalhos que a IA anotou nos vídeos anteriores, mais os ajustes
  // pedidos neste vídeo (antes o modo cinema não recebia os ajustes do briefing)
  const ajustes = ajustesDoBriefing(projeto);
  const direcao = tratMd + aprendizadoNoPedido(projeto) + (ajustes ? `\n\nAJUSTES QUE O PAULO PEDIU NO BRIEFING ANTERIOR DESTE VÍDEO (ordens):\n${ajustes}` : "");
  let r: Resposta;
  // IA local no Caderno de Lendas: cenas escritas de uma vez e conferidas pelo código (mais firme que o agente local);
  // os outros estilos vão pelo agente local, como com o Claude
  if (usaLocal() && e.motor === "canvas") {
    aviso("a IA local está escrevendo as cenas no estilo: leva de 5 a 20 minutos");
    r = await cenasLocal(pasta, direcao, duracao, chamar, aviso);
  } else {
    aviso(`${usaLocal() ? "a IA local" : "o Claude"} está dirigindo o vídeo no estilo (tratamento novo e cenas): leva alguns minutos`);
    r = await chamar({ ponto: "estilo", regras: REGRAS, tarefa: pedidoAgente(e, pasta, direcao, fmt, duracao) + NOTAS_DIRETOR, modelo: "opus", agente: { pasta, extras: e.motor === "blender" ? [] : [e.motor === "mg" ? MG : LEMO], comandos: e.motor === "blender" ? [BLENDER, "cd", "ls"] : ["node", "cd", "ls"] } });
  }
  guardarUso(r.uso);
  const aprendeu = colherNotas(projeto, pasta);
  if (aprendeu) aviso(`o molde aprendeu ${aprendeu} coisa(s) nova(s) com este vídeo`);
  // uma cena por parte do arco, para o painel mostrar o briefing com imagem
  const cenas = trat.arco.map((a, i) => {
    const ate = trat.arco[i + 1]?.de_s ?? duracao;
    return { id: `C${String(i + 1).padStart(2, "0")}`, de_s: a.de_s, ate_s: ate, fala: a.mostra, visual: { tipo: "grafico", modelo: "estilo_cinema", dados: { estilo: e.nome, parte: a.parte, mostra: a.mostra } }, transicao: "corte", sons: [], motivo: `${a.parte}: ${a.mostra}` };
  });
  writeFileSync(join(projeto, "cenas.json"), JSON.stringify({ versao: 1, modo: "cinema", narracao: { arquivo: "narracao_decupada.wav", duracao_s: duracao }, cenas, trilha: [] }, null, 2));
  aviso("desenhando uma imagem por parte do vídeo");
  const quadros = join(projeto, "briefing-quadros");
  rmSync(quadros, { recursive: true, force: true });
  mkdirSync(quadros, { recursive: true });
  try {
    const feitos = stills(pasta, e, cenas.map((c) => (c.de_s + c.ate_s) / 2), quadros, fmt);
    feitos.forEach((f, i) => cenas[i] && renameSync(f, join(quadros, `${cenas[i].id}.jpg`)));
  } catch (err) {
    aviso(`aviso: imagens do briefing não saíram (${String(err).slice(0, 120)})`);
  }
  const treatment = existsSync(join(pasta, "TREATMENT.md")) ? readFileSync(join(pasta, "TREATMENT.md"), "utf8") : "";
  writeFileSync(join(projeto, "briefing.md"), `# Briefing — estilo ${e.nome} (motor de cinema)\n\n${r.texto.trim()}\n\n${tratMd}\n\n${treatment}\n`);
}

/** Erro do cenas.js: sintaxe, poucas cenas ou cena que quebra ao desenhar (um quadro de cada cena). "" = ok. */
export function conferirCenas(pasta: string, codigo: string, duracao: number): string {
  try { new Script(codigo); } catch (e) { return `erro de sintaxe: ${(e as Error).message}`; }
  const inicios = [...codigo.matchAll(/^\s*cena\(\s*([\d.]+)/gm)].map((m) => Number(m[1]));
  if (inicios[0] !== 0) return "a primeira cena tem que ser cena(0, ...)";
  if (inicios.length < Math.floor(duracao / 6)) return `só ${inicios.length} cenas para ${duracao.toFixed(0)} s: faça uma cena a cada 2 a 5 s (uns ${Math.round(duracao / 3.5)})`;
  const tempos = inicios.map((t, i) => Math.min(t + 0.6, (inicios[i + 1] ?? duracao) - 0.05));
  try {
    execFileSync("node", ["render.mjs", "stills", tempos.map((t) => t.toFixed(2)).join(","), join(tmpdir(), "sharingan-conferir"), "c_"], { cwd: pasta, env: ambiente(), stdio: ["ignore", "ignore", "pipe"], windowsHide: true, encoding: "utf8" });
    return "";
  } catch (e) {
    const s = String((e as { stderr?: string }).stderr ?? e);
    return `erro ao desenhar: ${(s.match(/(ERRO no desenho:.*|\w*Error:.*)/)?.[0] ?? s).slice(0, 400)}`;
  }
}

/** Cenas pela fala: uma por frase, e frase longa partida entre palavras (cena de 2 a 4,5 s), como no Caderno de Lendas. */
export function cenasDaFala(trechos: { words: { w: string; s: number; e: number }[] }[], duracao: number): { de: number; fala: string }[] {
  const out: { de: number; fala: string }[] = [];
  for (const t of trechos) {
    let atual: { de: number; fala: string } | null = null;
    for (const [i, w] of t.words.entries()) {
      const resto = t.words[t.words.length - 1].e - w.s;
      // parte quando a cena já tem 2,5 s (depois de vírgula) ou 4 s, sem deixar sobra menor que 1,2 s
      if (!atual || (w.s - atual.de >= 4 || (w.s - atual.de >= 2.5 && /,$/.test(t.words[i - 1].w.trim()))) && resto >= 1.2) out.push((atual = { de: +w.s.toFixed(2), fala: "" }));
      atual.fala += w.w;
    }
  }
  if (out[0]) out[0].de = 0;
  // frase curtinha ("Pois bem.") não vira cena de menos de 1,2 s: junta com a seguinte
  for (let i = out.length - 2; i >= 0; i--) if (out[i + 1].de - out[i].de < 1.2) { out[i + 1] = { de: out[i].de, fala: out[i].fala + out[i + 1].fala }; out.splice(i, 1); }
  return out.filter((c) => c.de < duracao - 0.5).map((c) => ({ ...c, fala: c.fala.trim() }));
}

/** Qualidade das cenas da IA local: desenho de verdade (3+ funções de desenho do motor) e texto curto na tela. */
export function qualidadeCenas(codigo: string, desenhos: string[], esperadas: number): string[] {
  const corpos = codigo.split(/^(?=[ \t]*cena\()/m).slice(1);
  const re = new RegExp(`\\b(${desenhos.join("|")})\\(`, "g");
  const p: string[] = [];
  if (corpos.length < esperadas - 2) p.push(`faltam cenas: são ${esperadas} na lista, vieram ${corpos.length}`);
  corpos.forEach((c, k) => {
    const de = c.match(/cena\(\s*([\d.]+)/)?.[1];
    if ((c.match(re) ?? []).length < 3) p.push(`cena ${k + 1} (${de}s): quase sem desenho; desenhe o que a fala diz com pelo menos 3 funções do motor (cenário + assunto grande + detalhe)`);
    for (const m of c.matchAll(/(?:txt|bubble)\([^'"`]*?(['"`])(.*?)\1/g)) if (m[2].length > 28) p.push(`cena ${k + 1} (${de}s): texto comprido na tela ("${m[2].slice(0, 30)}..."): no máximo 3 palavras, nunca a frase da fala`);
  });
  // a mesma cena copiada (céu + chão + bonequinho em todas): cada cena tem que mostrar o que a SUA fala diz
  const assinaturas = corpos.map((c) => [...new Set((c.match(re) ?? []).map((x) => x.slice(0, -1)))].sort().join(","));
  const repetida = Object.entries(assinaturas.reduce<Record<string, number>>((a, s) => ((a[s] = (a[s] ?? 0) + 1), a), {})).find(([, n]) => n > Math.max(2, corpos.length * 0.25));
  if (repetida) p.unshift(`${repetida[1]} cenas com o mesmo desenho (${repetida[0]}): cada cena mostra uma coisa diferente, a que a fala dela diz`);
  return p.slice(0, 10);
}

/**
 * IA local (sem agente, sem olhos): o código divide as cenas pela fala e a IA escreve o cenas.js de uma vez, com as
 * funções do motor.js e o exemplo do estilo. O código confere (sintaxe, um quadro de cada cena, desenho de verdade e
 * texto curto) e devolve os problemas para ela corrigir (até 2 vezes); se não sair, o exemplo volta e o passo para.
 */
async function cenasLocal(pasta: string, tratMd: string, duracao: number, chamar: Chamador, aviso: (t: string) => void): Promise<Resposta> {
  const arq = join(pasta, "cenas.js");
  const exemplo = readFileSync(arq, "utf8");
  const motor = readFileSync(join(pasta, "motor.js"), "utf8");
  const funcoes = [...motor.matchAll(/function ([a-zA-Z]\w*)\(([^)]*)\)/g), ...motor.matchAll(/const (\w+)=\(([^)]*)\)=>/g)];
  const api = funcoes.map((m) => `${m[1]}(${m[2]})`).join("  ");
  const desenhos = funcoes.map((m) => m[1]).filter((n) => !["rng", "wob", "txt", "paper", "cam", "legenda", "bodyW", "meander", "wave", "coil", "mp"].includes(n));
  const cores = motor.match(/const INK=[^;]+;/)?.[0] ?? "";
  const lista = cenasDaFala(JSON.parse(readFileSync(join(pasta, "transcricao.json"), "utf8")), duracao);
  const cenasTxt = lista.map((c, i) => `${i + 1}. cena(${c.de}, ...) — fala: "${c.fala}"`).join("\n");
  const base = `FUNÇÕES DO MOTOR (já existem; use só estas, C é o canvas 2D, tela lógica 360x640, conteúdo em x 25..300 e y 80..430):\n${api}\n${cores}\n\nEXEMPLO DO ESTILO (outro vídeo; copie a TÉCNICA e o formato, nunca o conteúdo):\n${exemplo}`;
  const regrasCena = `- As 3 primeiras linhas iguais às do exemplo (const S=[],CUES=[];function cena...; const GY=250;).\n- Faça EXATAMENTE as ${lista.length} cenas da lista, na ordem, com esses tempos de início: cena(início,(u,t)=>{desenho},'som').\n- Cada cena DESENHA o que a sua fala diz, como no exemplo: cenário (sky+ground, ou paper), o assunto grande no centro (person, house, town, cajueiro, donkey, snake, mapa+pin, ou formas com E/rect/P/L para pedra, galinha, ovo, montanha...) e um detalhe animado com u (ease, back, cl: crescer, entrar, mexer). Pelo menos 3 funções de desenho por cena.\n- Texto na tela: no máximo 1 txt curto por cena (até 3 palavras: nome, número, lugar). NUNCA escreva a frase da fala (a legenda já mostra).\n- prof só na virada, no susto e na pergunta final. Última cena: pergunta com cartões SIM e NÃO, como no exemplo.\n- Sons só destes: whoosh pop popsoft rattle stamp boom grow shrink tick scratch page riser.\n- Responda SÓ o código JavaScript, sem explicação.`;
  const pedido = `Escreva o arquivo cenas.js INTEIRO para a narração abaixo, no estilo Caderno de Lendas.\n${regrasCena}\n\nCENAS (início e o que a fala diz em cada uma):\n${cenasTxt}\n\nDIREÇÃO (tratamento):\n${tratMd}\n\n${base}`;
  const uso: Uso = { entrada: 0, saida: 0, cache_lido: 0, cache_criado: 0, custo_usd: 0, segundos: 0, ia: "local" };
  let tarefa = pedido, erro = "";
  for (let i = 0; i < 3; i++) {
    const r = await chamar({ ponto: i ? "estilo_correcao" : "estilo", regras: "Você é programador de animação em canvas 2D do AINCRAD. Responde só com código JavaScript que roda.", tarefa });
    for (const k of ["entrada", "saida", "segundos"] as const) uso[k] += r.uso[k];
    const codigo = r.texto.replace(/^[\s\S]*?```(?:js|javascript)?\n/, "").replace(/\n```[\s\S]*$/, "").trim() + "\n";
    writeFileSync(arq, codigo);
    erro = conferirCenas(pasta, codigo, duracao) || qualidadeCenas(codigo, desenhos, lista.length).join("\n");
    if (!erro) return { texto: `OK: cenas escritas pela IA local (${[...codigo.matchAll(/^\s*cena\(/gm)].length} cenas${i ? `, ${i} correção(ões)` : ""}).`, uso };
    aviso(`IA local: ${erro.split("\n")[0].slice(0, 120)} — pedindo correção`);
    tarefa = `O cenas.js abaixo tem estes problemas:\n${erro}\n\nCorrija e responda o arquivo cenas.js INTEIRO, só o código.\n${regrasCena}\n\nCENAS.JS COM PROBLEMA:\n${codigo}\n\nCENAS (início e fala):\n${cenasTxt}\n\n${base}`;
  }
  writeFileSync(arq, exemplo);
  throw new Error(`a IA local não conseguiu escrever as cenas sem erro (${erro.slice(0, 200)}). Tente de novo ou use uma conta do Claude.`);
}

/** Render do estilo (build.sh do motor) → montagem/final.mp4. */
export async function montarCinema(projeto: string, aviso: (t: string) => void) {
  const { estilo, pasta } = JSON.parse(readFileSync(join(projeto, "estilo.json"), "utf8"));
  const e = estilosCinema()[estilo];
  aviso(`renderizando no motor do estilo ${e.nome}`);
  const final = await renderizar(pasta, e, aviso);
  mkdirSync(join(projeto, "montagem"), { recursive: true });
  copyFileSync(final, join(projeto, "montagem", "final.mp4"));
  aviso(`pronto: ${join(projeto, "montagem", "final.mp4")}`);
  return readdirSync(join(projeto, "montagem"));
}
