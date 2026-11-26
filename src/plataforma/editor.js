// Editor estilo Premiere da aba Cortes: prévia ao vivo no canvas (a montagem do molde desenhada quadro a quadro), linha
// do tempo com faixas (vídeo, textos, legenda, áudio), inspetor do que está selecionado e atalhos. Tudo é guardado como
// a "edição" do corte e a montagem final sai no FFmpeg (src/cortes/render.ts → renderEdicao), igual ao que se vê aqui.
// Usa as utilidades da página e da aba (pedir, esc, avisar, alerta, confirmar, cEstado, cBase, urlLive, atualizarCortes,
// lerTempo, tempoTexto).
let E = null;

const ESTILOS_LEG = { amarela: { cor: "#FFD400", n: 2, tam: 96 }, "branca-contorno": { cor: "#FFFFFF", n: 2, tam: 90 }, "branca-caixa": { cor: "#FFFFFF", n: 3, tam: 72, caixa: true }, "karaoke-verde": { cor: "#FFFFFF", n: 3, tam: 84, karaoke: true } };
const ROTULO = 86;
/** Música de fundo (não efeito): a marcada como fundo ou que vem das músicas (AINCRAD, YouTube, pasta da pessoa). */
const ehMusica = (a) => !!a.fundo || /^(trilha|yt|musica):/.test(a.arquivo); // largura dos nomes das faixas

// ---------- contas da linha do tempo (tempo do vídeo final ↔ tempo da live)
const durClipe = (c) => (c.ate - c.de) / c.velocidade;
const duracaoTotal = () => E.ed.clipes.reduce((s, c) => s + durClipe(c), 0);
const inicioClipe = (i) => E.ed.clipes.slice(0, i).reduce((s, c) => s + durClipe(c), 0);
function clipeEm(T) {
  let t = 0;
  for (let i = 0; i < E.ed.clipes.length; i++) {
    const d = durClipe(E.ed.clipes[i]);
    if (T < t + d || i === E.ed.clipes.length - 1) return { i, src: E.ed.clipes[i].de + Math.min(d, Math.max(0, T - t)) * E.ed.clipes[i].velocidade };
    t += d;
  }
  return { i: 0, src: E.ed.clipes[0].de };
}
const novoIdE = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const seg2 = (s) => (Math.round(s * 10) / 10).toFixed(1).replace(".", ",");
const relogio = (t) => tempoTexto(t + (E?.live.deslocamento ?? 0), true);

// ---------- legenda: as palavras da live passam pelos clipes (ordem, velocidade) e pelas trocas da pessoa
function palavrasSaida() {
  let off = 0;
  const out = [];
  for (const c of E.ed.clipes) {
    for (const w of E.palavras) {
      if (!(w.de >= c.de - 0.05 && w.ate <= c.ate + 0.2 && w.de < c.ate)) continue;
      const troca = E.ed.legenda.trocas[w.k];
      if (troca === "") continue;
      const t = (troca ?? w.t).trim();
      if (t) out.push({ t, k: w.k, orig: w.t, de: off + (Math.max(w.de, c.de) - c.de) / c.velocidade, ate: off + (Math.min(w.ate, c.ate) - c.de) / c.velocidade });
    }
    off += durClipe(c);
  }
  return out;
}
function gruposLegenda() {
  const ps = palavrasSaida(), n = (ESTILOS_LEG[estiloLeg()] ?? ESTILOS_LEG.amarela).n, gs = [];
  let g = [];
  ps.forEach((p, i) => {
    g.push(p);
    const prox = ps[i + 1];
    if (g.length >= n || !prox || prox.de - p.ate > 0.6 || /[.!?…]$/.test(p.t)) { gs.push(g); g = []; }
  });
  return gs.map((g, i) => ({ id: `g${i}`, palavras: g, ini: g[0].de, fim: Math.min(gs[i + 1]?.[0].de ?? Infinity, g.at(-1).ate + 0.5) }));
}
const estiloLeg = () => E.ed.legenda.estilo ?? E.geo.legenda.estilo;
const posicaoLeg = () => E.ed.legenda.posicao ?? E.geo.legenda.posicao;

async function garantirPalavras() {
  const de = Math.min(...E.ed.clipes.map((c) => c.de)) - 5, ate = Math.max(...E.ed.clipes.map((c) => c.ate)) + 5;
  if (E.palDe <= de && E.palAte >= ate) return;
  E.palDe = Math.max(0, de - 120); E.palAte = ate + 120;
  E.palavras = await pedir(urlLive(`/palavras?de=${E.palDe}&ate=${E.palAte}`)).catch(() => []);
}

// ---------- desfazer / refazer
function marcar() { E.hist.push(JSON.stringify({ ed: E.ed, molde: E.molde, aj: E.aj })); if (E.hist.length > 120) E.hist.shift(); E.fut = []; E.sujo = true; }
function voltarHist(de, para) {
  if (!de.length) return;
  para.push(JSON.stringify({ ed: E.ed, molde: E.molde, aj: E.aj }));
  const s = JSON.parse(de.pop());
  const geoMudou = s.molde !== E.molde || JSON.stringify(s.aj) !== JSON.stringify(E.aj);
  Object.assign(E, { ed: s.ed, molde: s.molde, aj: s.aj, sujo: true });
  if (geoMudou) atualizarGeo(); else redesenharTudo();
}

// ---------- abrir
async function abrirEditor(id) {
  if (E?.sujo && E.id !== id && !confirmar($("#cEditor [data-p=fechar]") ?? document.body, "Tem mudanças não salvas. Clique de novo para trocar")) return;
  try {
    const r = await pedir(urlLive(`/edicao?id=${encodeURIComponent(id)}`));
    pararEditor();
    E = { atv: 0, prep: null, id, corte: r.corte, ed: r.edicao, geo: r.geometria, live: r.live, sons: r.sons, molde: r.corte.molde, aj: { ...r.corte.ajustes }, palavras: [], palDe: 0, palAte: -1, sel: null, T: 0, ci: 0, tocando: false, pps: 40, hist: [], fut: [], sujo: false, durSom: {}, sonsEl: new Map(), hits: [] };
    E.ed.camadas ??= {}; E.multi = []; E.camHits = [];
    if (r.corte.tipo === "longo") E.pps = Math.max(2, Math.min(40, 1100 / Math.max(1, duracaoTotal())));
    await garantirPalavras();
    montarEditor();
  } catch (er) { alerta(er); }
}
function pararEditor() {
  if (!E) return;
  E.tocando = false;
  cancelAnimationFrame(E.raf);
  for (const a of E.sonsEl.values()) a.pause();
  $("#pFonte0")?.pause?.(); $("#pFonte1")?.pause?.();
}

function montarEditor() {
  const vertical = E.geo.altura > E.geo.largura;
  const [cw, ch] = vertical ? [360, 640] : [640, 360];
  E.aba ??= "midia";
  $("#cEditor").innerHTML = `
  <div class="cc">
  <div class="cc-topo"><div class="cc-titulo"><b>AINCRAD</b> <span>Editor</span> · ${esc(E.corte.titulo)} ${E.corte.editado ? '<span class="etiqueta">editado</span>' : ""}</div>
    <span class="est-selo" id="pSelo" hidden></span>
    <button class="b cinza cc-icone" type="button" data-p="desfazer" title="Desfazer (Ctrl+Z)">${ico("desfazer")}</button><button class="b cinza cc-icone" type="button" data-p="refazer" title="Refazer (Ctrl+Shift+Z)">${ico("refazer")}</button>
    <button class="b cinza" type="button" data-p="verIa" title="a timeline se monta sozinha na sua frente">${ico("tocar")}Ver a IA montar</button>
    <button class="b cinza" type="button" data-p="telaCheia" id="pCheia">${ico("cheia")}Tela cheia</button>
    ${E.corte.editado ? '<button class="b cinza" type="button" data-p="automatico" title="joga fora a edição e volta ao corte da IA">Voltar ao automático</button>' : ""}
    <button class="b cc-exportar" type="button" data-p="salvar">${ico("exportar")}Salvar e montar</button>
    <button class="b cinza cc-icone" type="button" data-p="fechar" title="Fechar">${ico("fechar")}</button></div>
  <div class="cc-corpo">
    <nav class="cc-trilho">${[["midia", "midia", "Mídia"], ["audio", "audio", "Áudio"], ["texto", "texto", "Texto"], ["legendas", "legenda", "Legendas"], ["ia", "ia", "IA"]].map(([id, ic, nome]) => `<button type="button" data-p="aba:${id}" class="${E.aba === id ? "ativa" : ""}">${ico(ic)}${nome}</button>`).join("")}</nav>
    <div class="cc-painel">
      <div data-aba="midia" id="pAbaMidia"></div>
      <div data-aba="audio" class="pr-bib" id="pBib">
        <h3>Áudio</h3>
        <input id="pBibBusca" placeholder="buscar som ou música…">
        <div id="pBibLista"></div>
        <p class="suave">Arraste para a linha do tempo (entra onde você soltar) ou clique em + para pôr no cursor. ▶ ouve antes.</p>
        <button class="b cinza" type="button" data-p="somEnviar">Enviar meu áudio…</button>
      </div>
      <div data-aba="texto" id="pAbaTexto"></div>
      <div data-aba="legendas" id="pAbaLegendas"></div>
      <div data-aba="ia" id="pAbaIa"></div>
    </div>
    <div class="cc-player pr-prev">
      <div class="cc-tela"><canvas id="pCanvas" width="${cw}" height="${ch}"></canvas></div>
      <div class="pr-ctl"><button class="b cinza cc-icone" type="button" data-p="inicio" title="Começo">${ico("inicio")}</button><button class="b cc-icone cc-play" type="button" data-p="tocar" title="Tocar (Espaço)">${ico("tocar")}</button><button class="b cinza cc-icone" type="button" data-p="fim" title="Fim">${ico("fim")}</button><span id="pTempo"></span></div>
      ${E.live.tem ? "" : '<p class="aviso">A live não está no PC: a prévia fica sem imagem (a montagem precisa dela).</p>'}
    </div>
    <div class="pr-insp cc-insp" id="pInsp"></div>
  </div>
  <div class="pr-ferr cc-ferr">
    <button class="b cinza" type="button" data-p="cortar" title="Divide no cursor o clipe ou o som selecionado (C)">${ico("dividir")}Dividir</button>
    <button class="b cinza" type="button" data-p="duplicar" title="Ctrl+D">${ico("duplicar")}Duplicar</button>
    <button class="b cinza" type="button" data-p="apagar" title="Delete">${ico("apagar")}Apagar</button>
    <span class="cc-sep"></span>
    <button class="b cinza" type="button" data-p="clipe" title="um clipe novo com a live logo depois do clipe selecionado">${ico("mais")}Clipe</button>
    <button class="b cinza" type="button" data-p="texto">${ico("mais")}Texto</button>
    <select id="pSom" class="cc-som"><option value="">+ Som ou música…</option>${E.sons.map((s) => `<option value="${esc(s.id)}">${s.tipo === "efeito" ? "Efeito" : s.tipo === "música" ? "Música" : "Meu"}: ${esc(s.nome)}</option>`).join("")}<option value="__enviar">Enviar meu áudio…</option></select>
    <label class="pr-zoom">${ico("zoom")}<input type="range" id="pZoom" min="2" max="200" step="1" value="${Math.round(E.pps)}"></label>
  </div>
  <div class="pr-linha cc-linha" id="pLinha"><div class="pr-trilhos" id="pTrilhos"></div></div>
  </div>
  <video id="pFonte0" class="pr-oculto" preload="auto" playsinline ${E.live.tem ? `src="${urlLive("/fonte")}"` : ""}></video>
  <video id="pFonte1" class="pr-oculto" preload="auto" playsinline ${E.live.tem ? `src="${urlLive("/fonte")}"` : ""}></video>
  <video id="pSat" class="pr-oculto" preload="auto" muted loop playsinline></video>`;
  $("#cEditor").hidden = false;
  ligarEditorPr();
  atualizarSat();
  $("#pFonte0").addEventListener("loadeddata", () => irPara(E.T), { once: true });
  redesenharTudo();
  E.raf = requestAnimationFrame(quadro);
  $("#cEditor").scrollIntoView({ behavior: "smooth", block: "start" });
  // corte que a IA acabou de fazer: a primeira vez, a timeline se monta na frente da pessoa
  if (!E.corte.editado && !IA_VISTOS.has(`${cAtual}/${E.id}`)) { IA_VISTOS.add(`${cAtual}/${E.id}`); setTimeout(() => E && verIaMontar(), 400); }
}

function redesenharTudo() { desenharLinha(); desenharInsp(); desenharPrevia(); desenharAba(); }

// ---------- painel da esquerda (como nos editores de celular): Mídia, Áudio, Texto, Legendas, IA
const TEXTOS_PRONTOS = {
  titulo: { nome: "Título", texto: "TÍTULO", cor: "#FFFFFF", fundo: "#F5A524", fonte: "Anton", tam: 90 },
  amarelo: { nome: "Amarelo", texto: "OLHA ISSO", cor: "#FFD400", fundo: "", fonte: "Anton", tam: 100 },
  caixa: { nome: "Caixa preta", texto: "Texto", cor: "#FFFFFF", fundo: "#000000", fonte: "Barlow", tam: 70 },
  neon: { nome: "Neon", texto: "INSANO", cor: "#3BFF6B", fundo: "", fonte: "Anton", tam: 110 },
  roxo: { nome: "Pergunta", texto: "VOCÊ FARIA?", cor: "#FFFFFF", fundo: "#7B2CFF", fonte: "Bebas Neue", tam: 90 },
  branco: { nome: "Simples", texto: "texto", cor: "#FFFFFF", fundo: "", fonte: "Barlow", tam: 64 },
};
const EXEMPLOS_IA = ["põe a legenda mais pra baixo", "corta o começo até ele começar a falar", "deixa a headline mais curta e chamativa", "põe uma música épica de fundo baixinha", "põe um texto 'OLHA ISSO' quando ele grita", "acelera as partes paradas", "aumenta a câmera do streamer"];
function desenharAba() {
  if (!E || !$("#pAbaMidia")) return;
  for (const el of document.querySelectorAll("#cEditor [data-aba]")) el.hidden = el.dataset.aba !== E.aba;
  for (const b of document.querySelectorAll("#cEditor .cc-trilho button")) b.classList.toggle("ativa", b.dataset.p === `aba:${E.aba}`);
  if (E.aba === "midia") {
    let t = 0;
    $("#pAbaMidia").innerHTML = `<h3>Mídia</h3><p class="suave">Os pedaços da live que formam o vídeo. Clique para ir até ele.</p>
      <div class="cc-grade">${E.ed.clipes.map((c, i) => { const ini = t; t += durClipe(c); return `<button type="button" class="cc-cartao ${E.sel?.tipo === "clipe" && E.sel.id === c.id ? "sel" : ""}" data-p="irClipe:${c.id}"><img loading="lazy" src="${urlLive(`/quadro?t=${(c.de + Math.min(1, (c.ate - c.de) / 2)).toFixed(1)}`)}" alt=""><span>Clipe ${i + 1} · ${seg2(durClipe(c))} s</span><small>${tempoTexto(ini)}</small></button>`; }).join("")}</div>
      <button class="b" type="button" data-p="clipe">+ Pedaço da live depois do selecionado</button>
      <h3 style="margin-top:16px">Camadas</h3><p class="suave">Clique e mexa na prévia (Shift soma outra).</p>
      <div class="acoes">${E.geo.regioes.map((_, i) => `<button class="b cinza" type="button" data-p="camada:r${i}">${esc(nomeCamada(`r${i}`))}${E.ed.camadas[`r${i}`]?.oculta ? " (escondida)" : ""}</button>`).join("")}</div>`;
  } else if (E.aba === "texto") {
    $("#pAbaTexto").innerHTML = `<h3>Texto</h3><p class="suave">Clique num estilo: o texto entra no cursor. Depois arraste na prévia e mude no painel da direita.</p>
      <div class="cc-grade">${Object.entries(TEXTOS_PRONTOS).map(([k, x]) => `<button type="button" class="cc-texto" data-p="textoPronto:${k}"><span style="font-family:'${x.fonte}',Anton;color:${x.cor};${x.fundo ? `background:${x.fundo};` : "-webkit-text-stroke:1px #000;text-shadow:0 2px 0 #000;"}">${esc(x.texto)}</span><small>${esc(x.nome)}</small></button>`).join("")}</div>
      <h3 style="margin-top:16px">Textos no vídeo</h3>
      ${E.ed.textos.length ? E.ed.textos.map((x) => `<button type="button" class="cc-item ${E.sel?.tipo === "texto" && E.sel.id === x.id ? "sel" : ""}" data-p="irTexto:${x.id}"><b>${esc(x.texto.slice(0, 40))}</b><small>${seg2(x.ini)}–${seg2(x.fim)} s</small></button>`).join("") : '<p class="suave">Nenhum ainda.</p>'}`;
  } else if (E.aba === "legendas") {
    const gs = gruposLegenda();
    $("#pAbaLegendas").innerHTML = `<h3>Legendas</h3>
      <label class="liga"><input type="checkbox" data-leg="mostrar" ${E.ed.legenda.mostrar ? "checked" : ""}> Mostrar legenda</label>
      <div class="cc-grade">${Object.entries(cBase.legendas).map(([k, v]) => { const x = ESTILOS_LEG[k] ?? {}; return `<button type="button" class="cc-texto ${estiloLeg() === k ? "sel" : ""}" data-p="legEstilo:${k}"><span style="font-family:Anton;color:${k === "karaoke-verde" ? "#3BFF6B" : x.cor ?? "#fff"};${x.caixa ? "background:#000;" : "-webkit-text-stroke:1px #000;text-shadow:0 2px 0 #000;"}">LEGENDA</span><small>${esc(v)}</small></button>`; }).join("")}</div>
      <label class="ctrl"><span>Altura</span><input type="range" data-leg="posicao" min="0.05" max="0.95" step="0.01" value="${posicaoLeg()}"><b>${Math.round(posicaoLeg() * 100)}%</b></label>
      <h3 style="margin-top:12px">Falas (${gs.length})</h3><p class="suave">Clique numa fala para ir até ela e corrigir as palavras no painel da direita.</p>
      <div class="cc-lista">${gs.map((g) => `<button type="button" class="cc-item ${E.sel?.tipo === "legenda" && E.sel.id === g.id ? "sel" : ""}" data-p="legGrupo:${g.id}"><small>${tempoTexto(g.ini)}</small><b>${esc(g.palavras.map((p) => p.t).join(" "))}</b></button>`).join("")}</div>
      <button class="b cinza" type="button" data-p="legTudo">Voltar todas as palavras ao que foi falado</button>`;
  } else if (E.aba === "ia") {
    const hist = E.iaHist ?? [];
    $("#pAbaIa").innerHTML = `<h3>Editar com IA</h3><p class="suave">Diga o que quer mudar. A IA mexe na edição na hora e você vê na prévia. Ctrl+Z desfaz.</p>
      <textarea id="pIaPedido" rows="4" placeholder="ex.: põe a legenda mais pra baixo e uma música épica baixinha">${esc(E.iaRascunho ?? "")}</textarea>
      <button class="b cc-exportar cc-largo" type="button" data-p="iaFazer" ${E.iaRodando ? "disabled" : ""}>${E.iaRodando ? '<span class="cc-gira"></span>Editando…' : `${ico("ia")}Aplicar`}</button>
      <p class="cc-rotulo">Sugestões</p>
      <div class="cc-chips">${EXEMPLOS_IA.map((x) => `<button type="button" data-p="iaEx:${esc(x)}">${esc(x)}</button>`).join("")}</div>
      ${hist.length ? `<p class="cc-rotulo">Histórico</p><ol class="cc-hist">${hist.slice().reverse().map((h) => `<li><b>${esc(h.pedido)}</b><span>${esc(h.resposta)}</span></li>`).join("")}</ol>` : ""}`;
  }
}
async function pedirIa(pedido) {
  if (!pedido.trim()) return avisar("Escreva o que a IA deve mudar.");
  E.iaRodando = true; E.iaRascunho = pedido; desenharAba();
  try {
    const r = await pedir(urlLive("/edicao-ia"), { method: "POST", corpo: { id: E.id, edicao: E.ed, molde: E.molde, ajustes: E.aj, pedido } });
    marcar();
    E.ed = r.edicao; E.ed.camadas ??= {};
    (E.iaHist ??= []).push({ pedido, resposta: r.resposta });
    E.iaRascunho = "";
    await garantirPalavras();
    avisar(`IA: ${r.resposta}`);
  } catch (er) { alerta(er); }
  E.iaRodando = false;
  redesenharTudo();
}


// ---------- tocar (dois players da live: enquanto um toca, o outro já espera no começo do próximo clipe)
const vAtiva = () => $(`#pFonte${E.atv ?? 0}`);
const vReserva = () => $(`#pFonte${(E.atv ?? 0) ^ 1}`);
function prepararProximo() {
  const n = E.ed.clipes[E.ci + 1], r = vReserva();
  E.prep = null;
  if (!n || !r || r.readyState < 1) return;
  r.pause();
  r.currentTime = n.de;
  E.prep = n.id;
}
function ajustarPlayer(v, c) { v.playbackRate = c.velocidade; v.volume = Math.min(1, c.volume * (E.aj.volume ?? 1)); v.muted = c.volume === 0; }
function irPara(T) {
  E.T = Math.max(0, Math.min(T, duracaoTotal()));
  const { i, src } = clipeEm(E.T);
  E.ci = i;
  const v = vAtiva(), c = E.ed.clipes[i];
  if (v && v.readyState >= 1) { v.currentTime = src; ajustarPlayer(v, c); }
  prepararProximo();
  sincronizarSons(true);
}
function tocar() {
  const v = vAtiva();
  if (E.T >= duracaoTotal() - 0.05) irPara(0);
  else irPara(E.T);
  E.tocando = true;
  v?.play?.().catch(() => {});
  $("#pSat")?.play?.().catch(() => {});
  $("#cEditor [data-p=tocar]").innerHTML = ico("pausar");
}
function pausar() {
  E.tocando = false;
  $("#pFonte0")?.pause?.(); $("#pFonte1")?.pause?.();
  $("#pSat")?.pause?.();
  for (const a of E.sonsEl.values()) a.pause();
  const b = $("#cEditor [data-p=tocar]");
  if (b) b.innerHTML = ico("tocar");
}
function quadro() {
  if (!E || !$("#pCanvas")) return;
  if (E.anim) passoAnimacao();
  const v = vAtiva();
  if (E.tocando && v) {
    const c = E.ed.clipes[E.ci];
    if (!v.seeking) E.T = inicioClipe(E.ci) + (v.currentTime - c.de) / c.velocidade;
    if (v.currentTime >= c.ate - 0.03 || v.ended) {
      if (E.ci + 1 < E.ed.clipes.length) {
        E.ci++;
        const n = E.ed.clipes[E.ci];
        if (E.prep === n.id) { v.pause(); E.atv ^= 1; }
        const nv = vAtiva();
        if (E.prep !== n.id) nv.currentTime = n.de;
        ajustarPlayer(nv, n);
        nv.play().catch(() => {});
        E.T = inicioClipe(E.ci);
        prepararProximo();
      } else { E.T = duracaoTotal(); pausar(); }
    }
    sincronizarSons(false);
  }
  desenharPrevia();
  moverCabeca();
  E.raf = requestAnimationFrame(quadro);
}
/** Os sons da faixa de áudio tocam junto na prévia, cada um no tempo dele. */
function sincronizarSons(forcar) {
  for (const a of E.ed.audios) {
    let el = E.sonsEl.get(a.id);
    if (!el) { el = new Audio(`/cortes/_sons/${encodeURIComponent(a.arquivo)}`); el.preload = "auto"; E.sonsEl.set(a.id, el); }
    const fimA = a.ini + durAudio(a);
    const dentro = E.T >= a.ini && E.T < fimA;
    el.volume = Math.min(1, a.volume);
    if (E.tocando && dentro) {
      const alvo = (a.desde ?? 0) + E.T - a.ini;
      if (el.paused || forcar || Math.abs(el.currentTime - alvo) > 0.25) { el.currentTime = alvo; el.play().catch(() => {}); }
    } else if (!el.paused) el.pause();
  }
  for (const [id, el] of E.sonsEl) if (!E.ed.audios.some((a) => a.id === id)) { el.pause(); E.sonsEl.delete(id); }
}

// ---------- prévia no canvas
let corGrad = 0;
function desenharPrevia() {
  const cv = $("#pCanvas");
  if (!cv || !E) return;
  const ctx = cv.getContext("2d"), k = cv.width / E.geo.largura, v = vAtiva(), sat = $("#pSat");
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, cv.width, cv.height);
  const S = (r) => [r.x * k, r.y * k, r.w * k, r.h * k];
  E.camHits = [];
  for (const [i, r] of E.geo.regioes.entries()) {
    const cm = E.ed.camadas?.[`r${i}`];
    if (cm?.oculta) continue;
    const [dx, dy, dw, dh] = S(caixaCamada(r.dst, cm));
    E.camHits.push({ id: `r${i}`, x: dx, y: dy, w: dw, h: dh });
    if (r.fonte === "sat") {
      if (sat.readyState >= 2 && sat.videoWidth) desenharCobrir(ctx, sat, { x: 0, y: 0, w: sat.videoWidth, h: sat.videoHeight }, dx, dy, dw, dh);
      else {
        corGrad = (corGrad + 0.4) % 360;
        const g = ctx.createLinearGradient(dx, dy, dx + dw, dy + dh);
        g.addColorStop(0, `hsl(${corGrad},90%,55%)`); g.addColorStop(0.5, `hsl(${(corGrad + 120) % 360},90%,50%)`); g.addColorStop(1, `hsl(${(corGrad + 240) % 360},90%,55%)`);
        ctx.fillStyle = g; ctx.fillRect(dx, dy, dw, dh);
      }
      continue;
    }
    if (!(v.readyState >= 2 && v.videoWidth)) { ctx.fillStyle = "#1c1c22"; ctx.fillRect(dx, dy, dw, dh); continue; }
    const kx = v.videoWidth / E.live.largura, ky = v.videoHeight / E.live.altura;
    const rs = recorteCamada(r.src, cm), src = { x: rs.x * kx, y: rs.y * ky, w: rs.w * kx, h: rs.h * ky };
    // zoom abaixo de 100%: a live inteira cabe na caixa (fundo desfocado), em vez de cortar para preencher
    const modo = r.modo === "cobrir" && (cm?.rz ?? 1) < 1 ? "conter" : r.modo;
    if (modo === "borrado") { ctx.save(); ctx.filter = "blur(12px) brightness(0.75)"; desenharCobrir(ctx, v, src, dx, dy, dw, dh); ctx.restore(); }
    else if (modo === "cobrir") desenharCobrir(ctx, v, src, dx, dy, dw, dh);
    else {
      ctx.save(); ctx.beginPath(); ctx.rect(dx, dy, dw, dh); ctx.clip();
      ctx.filter = "blur(10px) brightness(0.8)"; desenharCobrir(ctx, v, src, dx, dy, dw, dh); ctx.filter = "none";
      const s = Math.min(dw / src.w, dh / src.h), w = src.w * s, h = src.h * s;
      ctx.drawImage(v, src.x, src.y, src.w, src.h, dx + (dw - w) / 2, dy + (dh - h) * (r.alinhar ?? 0.5), w, h);
      ctx.restore();
    }
    if (r.borda) { ctx.strokeStyle = r.borda; ctx.lineWidth = 6 * k; ctx.strokeRect(dx - 3 * k, dy - 3 * k, dw + 6 * k, dh + 6 * k); }
  }
  // legenda
  if (E.ed.legenda.mostrar) {
    const g = gruposLegenda().find((x) => E.T >= x.ini && E.T < x.fim);
    if (g && visivel("legenda", g.id)) desenharLegenda(ctx, g, k);
  }
  // textos
  E.hits = [];
  for (const t of E.ed.textos) if (E.T >= t.ini && E.T < t.fim && visivel("texto", t.id)) desenharTexto(ctx, t, k);
  desenharSelecaoCamadas(ctx);
  $("#pTempo").textContent = `${tempoTexto(E.T, true)} / ${tempoTexto(duracaoTotal(), true)}`;
}
// ---------- camadas do molde (como no CapCut): clicar seleciona, Shift soma outra, arrastar move, a ponta muda o tamanho
const PEGA = 9; // meio lado do quadradinho das pontas, em px do canvas
function caixaCamada(dst, cm) {
  if (!cm) return dst;
  const w = dst.w * cm.escala * (cm.lw ?? 1), h = dst.h * cm.escala * (cm.lh ?? 1);
  return { x: dst.x + (dst.w - w) / 2 + cm.dx * E.geo.largura, y: dst.y + (dst.h - h) / 2 + cm.dy * E.geo.altura, w, h };
}
function nomeCamada(id) {
  const r = E.geo.regioes[Number(id.slice(1))];
  if (!r) return "Camada";
  if (r.fonte === "sat") return "Vídeo satisfatório";
  if (r.modo === "borrado") return "Fundo";
  // a região que sai de dentro da caixa da câmera achada é a câmera; o resto é o jogo
  const cx = cEstado?.camera?.caixa, sr = r.src;
  if (cx && sr) { const mx = sr.x + sr.w / 2, my = sr.y + sr.h / 2; if (mx >= cx.x && mx <= cx.x + cx.w && my >= cx.y && my <= cx.y + cx.h) return "Câmera do streamer"; return "Jogo"; }
  return sr && sr.w < E.live.largura * 0.6 ? "Câmera do streamer" : "Jogo";
}
const camada = (id) => (E.ed.camadas[id] ??= { dx: 0, dy: 0, escala: 1, oculta: false, lw: 1, lh: 1, rz: 1, rx: 0, ry: 0 });
/** O pedaço da live que a camada mostra (o mesmo cálculo da montagem: recorteDaCamada em render.ts). */
function recorteCamada(s, cm) {
  if (!cm) return s;
  const LW = E.live.largura, LH = E.live.altura, z = cm.rz ?? 1;
  const w = Math.min(LW, (s.w * (cm.lw ?? 1)) / z), h = Math.min(LH, (s.h * (cm.lh ?? 1)) / z);
  const cx = s.x + s.w / 2 + (cm.rx ?? 0) * LW, cy = s.y + s.h / 2 + (cm.ry ?? 0) * LH;
  return { x: Math.max(0, Math.min(LW - w, cx - w / 2)), y: Math.max(0, Math.min(LH - h, cy - h / 2)), w, h };
}
/** As 8 pontas: 4 cantos (tamanho por igual) e 4 meios de lado (largura ou altura, mostrando mais da live). */
const pontasDe = (h) => [[h.x, h.y, "c"], [h.x + h.w, h.y, "c"], [h.x, h.y + h.h, "c"], [h.x + h.w, h.y + h.h, "c"], [h.x + h.w / 2, h.y, "v"], [h.x + h.w / 2, h.y + h.h, "v"], [h.x, h.y + h.h / 2, "h"], [h.x + h.w, h.y + h.h / 2, "h"]];
/** A seleção múltipla só vale enquanto o item principal faz parte dela (clicar na linha do tempo troca a seleção). */
const selecao = () => (E.sel && (E.multi ?? []).some((x) => x.tipo === E.sel.tipo && x.id === E.sel.id) ? E.multi : E.sel ? [E.sel] : []);
const estaSelecionado = (tipo, id) => selecao().some((x) => x.tipo === tipo && x.id === id);
function desenharSelecaoCamadas(ctx) {
  for (const h of E.camHits) {
    if (!estaSelecionado("camada", h.id)) continue;
    ctx.save();
    ctx.strokeStyle = "#3bff6b"; ctx.lineWidth = 2; ctx.setLineDash([7, 5]); ctx.strokeRect(h.x, h.y, h.w, h.h); ctx.setLineDash([]);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#3bff6b";
    for (const [px, py] of pontasDe(h)) { ctx.fillRect(px - PEGA / 1.5, py - PEGA / 1.5, PEGA * 1.33, PEGA * 1.33); ctx.strokeRect(px - PEGA / 1.5, py - PEGA / 1.5, PEGA * 1.33, PEGA * 1.33); }
    ctx.font = "700 12px Barlow, sans-serif"; const nome = nomeCamada(h.id), w = ctx.measureText(nome).width + 12;
    ctx.fillStyle = "#3bff6b"; ctx.fillRect(Math.max(0, h.x), Math.max(0, h.y) + 4, w, 18);
    ctx.fillStyle = "#0b0b0e"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(nome, Math.max(0, h.x) + 6, Math.max(0, h.y) + 13);
    ctx.restore();
  }
}
/** O que está embaixo do ponto: primeiro os textos (por cima), depois as camadas, da de cima para a de baixo. */
function acharNaPrevia(px, py) {
  const t = [...E.hits].reverse().find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  if (t) return { tipo: "texto", id: t.id };
  const c = [...E.camHits].reverse().find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  return c ? { tipo: "camada", id: c.id } : null;
}
/** Uma ponta de camada selecionada embaixo do ponto (para mudar o tamanho). */
function acharPonta(px, py) {
  for (const h of E.camHits) {
    if (!estaSelecionado("camada", h.id)) continue;
    for (const [qx, qy, eixo] of pontasDe(h)) if (Math.abs(px - qx) <= PEGA + 3 && Math.abs(py - qy) <= PEGA + 3) return { id: h.id, eixo, cx: h.x + h.w / 2, cy: h.y + h.h / 2, d0: eixo === "h" ? Math.abs(qx - (h.x + h.w / 2)) : eixo === "v" ? Math.abs(qy - (h.y + h.h / 2)) : Math.hypot(qx - (h.x + h.w / 2), qy - (h.y + h.h / 2)) };
  }
  return null;
}
function desenharCobrir(ctx, img, src, dx, dy, dw, dh) {
  const a = dw / dh;
  let w = src.w, h = src.h;
  if (src.w / src.h > a) w = src.h * a; else h = src.w / a;
  ctx.drawImage(img, src.x + (src.w - w) / 2, src.y + (src.h - h) / 2, w, h, dx, dy, dw, dh);
}
function linhasDe(ctx, texto, max) {
  const ls = [];
  let l = "";
  for (const p of texto.split(/\s+/)) { const t = l ? `${l} ${p}` : p; if (ctx.measureText(t).width > max && l) { ls.push(l); l = p; } else l = t; }
  if (l) ls.push(l);
  return ls;
}
function desenharTexto(ctx, t, k) {
  const tam = t.tam * k, texto = t.caixa_alta ? t.texto.toUpperCase() : t.texto;
  ctx.font = `${t.fonte === "Barlow" ? "700 " : ""}${tam}px "${t.fonte}", Anton, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const ls = linhasDe(ctx, texto, (E.geo.largura - 120) * k), alt = tam * 1.15;
  const cx = t.x * E.geo.largura * k, cy = t.y * E.geo.altura * k, y0 = cy - ((ls.length - 1) * alt) / 2;
  const larg = Math.max(...ls.map((l) => ctx.measureText(l).width));
  const pad = t.fundo ? tam * 0.2 : 0;
  if (t.fundo) { ctx.fillStyle = t.fundo; ls.forEach((l, i) => { const w = ctx.measureText(l).width; ctx.fillRect(cx - w / 2 - pad, y0 + i * alt - tam / 2 - pad * 0.6, w + pad * 2, tam + pad * 1.2); }); }
  ls.forEach((l, i) => {
    if (!t.fundo) { ctx.lineWidth = Math.max(2, tam * 0.12); ctx.strokeStyle = "#000"; ctx.lineJoin = "round"; ctx.strokeText(l, cx, y0 + i * alt); }
    ctx.fillStyle = t.cor; ctx.fillText(l, cx, y0 + i * alt);
  });
  const caixa = { x: cx - larg / 2 - pad, y: y0 - tam / 2 - pad, w: larg + pad * 2, h: ls.length * alt + pad * 2, id: t.id };
  E.hits.push(caixa);
  if (estaSelecionado("texto", t.id)) { ctx.setLineDash([6, 4]); ctx.strokeStyle = "#ffcf5c"; ctx.lineWidth = 2; ctx.strokeRect(caixa.x - 4, caixa.y - 4, caixa.w + 8, caixa.h + 8); ctx.setLineDash([]); }
}
function desenharLegenda(ctx, g, k) {
  const est = ESTILOS_LEG[estiloLeg()] ?? ESTILOS_LEG.amarela, vertical = E.geo.altura > E.geo.largura;
  const tam = est.tam * (vertical ? 1 : 0.62) * k, fonte = E.geo.legenda.fonte, caixaAlta = E.geo.legenda.caixa_alta;
  ctx.font = `${fonte === "Barlow" ? "700 " : ""}${tam}px "${fonte}", Anton, sans-serif`;
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const ps = g.palavras.map((p) => (caixaAlta ? p.t.toUpperCase() : p.t));
  const esp = ctx.measureText(" ").width, larg = ps.reduce((s, p) => s + ctx.measureText(p).width, 0) + esp * (ps.length - 1);
  const cy = posicaoLeg() * E.geo.altura * k;
  let x = (E.geo.largura * k - larg) / 2;
  if (est.caixa) { ctx.fillStyle = "#000"; ctx.fillRect(x - tam * 0.2, cy - tam * 0.65, larg + tam * 0.4, tam * 1.3); }
  const atual = g.palavras.findIndex((p, i) => E.T >= p.de && (E.T < (g.palavras[i + 1]?.de ?? g.fim)));
  ps.forEach((p, i) => {
    if (!est.caixa) { ctx.lineWidth = Math.max(2, tam * 0.14); ctx.strokeStyle = "#000"; ctx.lineJoin = "round"; ctx.strokeText(p, x, cy); }
    ctx.fillStyle = est.karaoke && i === atual ? "#3BFF6B" : est.cor;
    ctx.fillText(p, x, cy);
    x += ctx.measureText(p).width + esp;
  });
  if (E.sel?.tipo === "legenda" && E.sel.id === g.id) { ctx.setLineDash([6, 4]); ctx.strokeStyle = "#ffcf5c"; ctx.lineWidth = 2; ctx.strokeRect((E.geo.largura * k - larg) / 2 - 6, cy - tam * 0.7, larg + 12, tam * 1.4); ctx.setLineDash([]); }
}

// ---------- linha do tempo
function filas(itens, ini, fim) {
  const fins = [];
  return itens.map((x) => { let f = fins.findIndex((t) => t <= ini(x) + 0.001); if (f < 0) { f = fins.length; fins.push(0); } fins[f] = fim(x); return f; });
}
function desenharLinha() {
  const pps = E.pps, total = duracaoTotal(), larg = Math.max(600, (total + 8) * pps);
  const sel = (tipo, id) => (E.sel?.tipo === tipo && E.sel.id === id ? " sel" : "");
  // régua
  const passo = pps > 60 ? 1 : pps > 20 ? 2 : pps > 8 ? 5 : pps > 3 ? 15 : 60;
  let regua = "";
  for (let t = 0; t <= total + 8; t += passo) regua += `<span style="left:${ROTULO + t * pps}px">${tempoTexto(t)}</span>`;
  // vídeo
  const clipes = E.ed.clipes.map((c, i) => { const x = inicioClipe(i) * pps, w = Math.max(6, durClipe(c) * pps); return `<div class="pr-bloco v${sel("clipe", c.id)}" data-tipo="clipe" data-id="${c.id}" style="left:${x}px;width:${w}px" title="${relogio(c.de)} → ${relogio(c.ate)}"><i class="pr-h e" data-borda="ini"></i><b>${i + 1}</b> ${w > 90 ? `${relogio(c.de)}${c.velocidade !== 1 ? ` · ${seg2(c.velocidade)}x` : ""}${c.volume === 0 ? " · mudo" : c.volume !== 1 ? ` · ${Math.round(c.volume * 100)}%` : ""}` : ""}<i class="pr-h d" data-borda="fim"></i></div>`; }).join("");
  // textos (empilhados quando se cruzam)
  const ts = [...E.ed.textos].sort((a, b) => a.ini - b.ini), ft = filas(ts, (x) => x.ini, (x) => x.fim), nt = Math.max(1, ...ft.map((f) => f + 1));
  const textos = ts.map((t, i) => `<div class="pr-bloco t${sel("texto", t.id)}" data-tipo="texto" data-id="${t.id}" style="left:${t.ini * pps}px;width:${Math.max(6, (t.fim - t.ini) * pps)}px;top:${3 + ft[i] * 26}px"><i class="pr-h e" data-borda="ini"></i>${esc(t.texto || "(vazio)")}<i class="pr-h d" data-borda="fim"></i></div>`).join("");
  // legenda
  const gs = gruposLegenda();
  const legendas = gs.map((g) => `<div class="pr-bloco l${sel("legenda", g.id)}${E.ed.legenda.mostrar ? "" : " off"}" data-tipo="legenda" data-id="${g.id}" style="left:${g.ini * pps}px;width:${Math.max(4, (g.fim - g.ini) * pps - 1)}px">${esc(g.palavras.map((p) => p.t).join(" "))}</div>`).join("");
  // áudio
  // efeitos numa faixa, música de fundo noutra (dá para ver, baixar o volume e tirar a música sem caçar no meio dos efeitos)
  const totalA = duracaoTotal(), dur = (a) => durAudio(a, totalA);
  const nomeSom = (id) => E.sons.find((s) => s.id === id)?.nome ?? id.replace(/^\w+:/, "");
  const blocos = (lista, cls, rot) => { const fs = filas(lista, (x) => x.ini, (x) => x.ini + dur(x)); return { n: Math.max(1, ...fs.map((f) => f + 1)), html: lista.map((a, i) => `<div class="pr-bloco ${cls}${sel("audio", a.id)}" data-tipo="audio" data-id="${a.id}" style="left:${a.ini * pps}px;width:${Math.max(6, dur(a) * pps)}px;top:${3 + fs[i] * 26}px"><i class="pr-h e" data-borda="ini"></i>${rot(a)}<i class="pr-h d" data-borda="fim"></i></div>`).join("") }; };
  const ef = blocos([...E.ed.audios].filter((a) => !ehMusica(a)).sort((a, b) => a.ini - b.ini), "a", (a) => esc(nomeSom(a.arquivo)));
  const mu = blocos([...E.ed.audios].filter(ehMusica).sort((a, b) => a.ini - b.ini), "a mu", (a) => `♪ ${esc(nomeSom(a.arquivo))} · ${Math.round(a.volume * 100)}%`);
  const audios = ef.html, na = ef.n;
  const musicas = mu.html || `<span class="pr-vazio">sem música de fundo · para pôr uma, escolha na aba Mídia</span>`;
  const faixa = (nome, cls, h, html, dica) => `<div class="pr-faixa ${cls}" style="height:${h}px"><span class="pr-rot" title="${dica}">${nome}</span><div class="pr-pista" data-faixa="${cls}">${html}</div></div>`;
  $("#pTrilhos").style.width = `${ROTULO + larg}px`;
  $("#pTrilhos").innerHTML = `<div class="pr-regua" id="pRegua">${regua}</div>
    ${faixa("Textos", "ft", 6 + nt * 26, textos, "headline, títulos e textos")}
    ${faixa("Vídeo", "fv", 46, clipes, "os clipes da live, na ordem")}
    ${faixa("Legenda", "fl", 32, legendas, "a fala, palavra por palavra")}
    ${faixa("Efeitos", "fa", 6 + na * 26, audios, "efeitos sonoros")}
    ${faixa("Música", "fm", 6 + mu.n * 26, musicas, "música de fundo: clique nela para baixar o volume ou tirar")}
    <div class="pr-cabeca" id="pCabeca"></div>`;
  moverCabeca();
  aplicarAnimacao();
}
function moverCabeca() {
  const c = $("#pCabeca");
  if (c) c.style.left = `${ROTULO + E.T * E.pps}px`;
}

// ---------- inspetor
function desenharInsp() {
  const s = E.sel, insp = $("#pInsp");
  const faixa = (id, rot, min, max, passo, val, fmt) => `<label class="ctrl"><span>${rot}</span><input type="range" data-c="${id}" min="${min}" max="${max}" step="${passo}" value="${val}"><b>${fmt(val)}</b></label>`;
  const pct = (v) => `${Math.round(v * 100)}%`, vx = (v) => `${seg2(v)}x`, px = (v) => `${Math.round(v)}`;
  if (s?.tipo === "clipe") {
    const i = E.ed.clipes.findIndex((c) => c.id === s.id), c = E.ed.clipes[i];
    if (!c) return (E.sel = null), desenharInsp();
    insp.innerHTML = `<h3>Clipe ${i + 1} de ${E.ed.clipes.length}</h3>
      <div class="linha2"><div><label>Entrada (na live)</label><input data-c="de" value="${relogio(c.de)}"></div><div><label>Saída (na live)</label><input data-c="ate" value="${relogio(c.ate)}"></div></div>
      <div class="acoes" style="margin-top:6px"><button class="b cinza" type="button" data-p="entradaCursor">Entrada = cursor</button><button class="b cinza" type="button" data-p="saidaCursor">Saída = cursor</button></div>
      ${faixa("velocidade", "Velocidade", 0.25, 4, 0.05, c.velocidade, vx)}
      ${faixa("volume", "Volume", 0, 3, 0.05, c.volume, pct)}
      <label class="liga"><input type="checkbox" data-c="mudo" ${c.volume === 0 ? "checked" : ""}> Sem som</label>
      <p class="suave">${seg2(durClipe(c))} s no vídeo final</p>
      <div class="acoes"><button class="b cinza" type="button" data-p="esq">◀ Mover</button><button class="b cinza" type="button" data-p="dir">Mover ▶</button><button class="b cinza" type="button" data-p="duplicar">Duplicar</button><button class="b cinza" type="button" data-p="apagar">Apagar</button></div>`;
  } else if (s?.tipo === "texto") {
    const t = E.ed.textos.find((x) => x.id === s.id);
    if (!t) return (E.sel = null), desenharInsp();
    insp.innerHTML = `<h3>${t.papel === "headline" ? "Headline" : t.papel === "titulo" ? "Título da parte" : "Texto"}</h3>
      <textarea data-c="texto" rows="2">${esc(t.texto)}</textarea>
      <div class="linha2"><div><label>Começa (s)</label><input type="number" step="0.1" min="0" data-c="ini" value="${t.ini.toFixed(1)}"></div><div><label>Termina (s)</label><input type="number" step="0.1" min="0" data-c="fim" value="${t.fim.toFixed(1)}"></div></div>
      <div class="linha2"><div><label>Fonte</label><select data-c="fonte">${["Anton", "Bebas Neue", "Barlow"].map((f) => `<option ${f === t.fonte ? "selected" : ""}>${f}</option>`).join("")}</select></div><div><label>Cores: texto e tarja</label><div class="cor"><input type="color" data-c="cor" value="${t.cor.toLowerCase()}"><input type="color" data-c="fundo" value="${(t.fundo || "#000000").toLowerCase()}" ${t.fundo ? "" : "disabled"}></div></div></div>
      <label class="liga"><input type="checkbox" data-c="tarja" ${t.fundo ? "checked" : ""}> Com tarja (sem tarja: contorno preto)</label>
      <label class="liga"><input type="checkbox" data-c="caixa_alta" ${t.caixa_alta ? "checked" : ""}> CAIXA ALTA</label>
      ${faixa("tam", "Tamanho", 20, 260, 1, t.tam, px)}
      ${faixa("x", "Esquerda ↔ direita", 0, 1, 0.01, t.x, pct)}
      ${faixa("y", "Cima ↕ baixo", 0, 1, 0.01, t.y, pct)}
      <div class="acoes"><button class="b cinza" type="button" data-p="textoCursor">Começa no cursor</button><button class="b cinza" type="button" data-p="duplicar">Duplicar</button><button class="b cinza" type="button" data-p="apagar">Apagar</button></div>`;
  } else if (s?.tipo === "camada") {
    const cm = camada(s.id), juntos = E.multi.length > 1 ? `<p class="suave" style="margin-top:0">${E.multi.length} itens selecionados: arrastar move todos juntos.</p>` : "";
    insp.innerHTML = `<h3>${esc(nomeCamada(s.id))}</h3>${juntos}
      <p class="suave" style="margin-top:0">Arraste na prévia para mover. Canto: muda o tamanho. Meio do lado: mais largo ou mais alto, mostrando mais da live. Shift + clique soma outra camada (ou texto).</p>
      ${faixa("escala", "Tamanho", 0.1, 3, 0.01, cm.escala, pct)}
      ${faixa("lw", "Largura (mostra mais dos lados)", 0.2, 4, 0.01, cm.lw ?? 1, pct)}
      ${faixa("lh", "Altura (mostra mais em cima/embaixo)", 0.2, 4, 0.01, cm.lh ?? 1, pct)}
      ${faixa("rz", "Zoom na live (menos = mostra mais área)", 0.25, 4, 0.01, cm.rz ?? 1, pct)}
      ${faixa("rx", "Recorte ↔ (que parte da live)", -1, 1, 0.005, cm.rx ?? 0, pct)}
      ${faixa("ry", "Recorte ↕ (que parte da live)", -1, 1, 0.005, cm.ry ?? 0, pct)}
      ${faixa("dx", "Esquerda ↔ direita", -1, 1, 0.005, cm.dx, pct)}
      ${faixa("dy", "Cima ↕ baixo", -1, 1, 0.005, cm.dy, pct)}
      <label class="liga"><input type="checkbox" data-c="oculta" ${cm.oculta ? "checked" : ""}> Esconder esta camada</label>
      <div class="acoes"><button class="b cinza" type="button" data-p="restaurarCamada">Voltar ao molde</button><button class="b cinza" type="button" data-p="restaurarCamadas">Voltar todas</button></div>`;
  } else if (s?.tipo === "legenda") {
    const g = gruposLegenda().find((x) => x.id === s.id);
    if (!g) return (E.sel = null), desenharInsp();
    insp.innerHTML = `<h3>Legenda</h3><p class="suave" style="margin-top:0">Corrija cada palavra. Apague o texto de uma palavra para ela sumir da legenda (a fala continua).</p>
      <div class="pr-palavras">${g.palavras.map((p) => `<input data-palavra="${p.k}" value="${esc(p.t)}" title="original: ${esc(p.orig)}">`).join("")}</div>
      <div class="acoes"><button class="b cinza" type="button" data-p="esconderLeg">Tirar esta legenda</button><button class="b cinza" type="button" data-p="restaurarLeg">Voltar ao que foi falado</button></div>`;
  } else if (s?.tipo === "audio") {
    const a = E.ed.audios.find((x) => x.id === s.id);
    if (!a) return (E.sel = null), desenharInsp();
    if (ehMusica(a)) {
      insp.innerHTML = `<h3>Música de fundo</h3><p class="suave" style="margin-top:0">${esc(E.sons.find((x) => x.id === a.arquivo)?.nome ?? a.arquivo)}. Ela abaixa sozinha quando tem fala. Bem de fundo: entre 5% e 15%.</p>
      ${faixa("volume", "Volume da música", 0, 1, 0.01, a.volume, pct)}
      <div class="acoes"><button class="b cinza" type="button" data-p="ouvir">▶ Ouvir</button><button class="b" type="button" data-p="apagar">Tirar a música</button></div>`;
      return;
    }
    insp.innerHTML = `<h3>${esc(E.sons.find((x) => x.id === a.arquivo)?.nome ?? a.arquivo)}</h3>
      <div class="linha2"><div><label>Começa (s)</label><input type="number" step="0.1" min="0" data-c="ini" value="${a.ini.toFixed(1)}"></div><div><label>Dura (s, vazio = tudo)</label><input type="number" step="0.1" min="0.1" data-c="dur" value="${a.dur ?? ""}"></div></div>
      ${faixa("volume", "Volume", 0, 3, 0.05, a.volume, pct)}
      <div class="acoes"><button class="b cinza" type="button" data-p="ouvir">▶ Ouvir</button><button class="b cinza" type="button" data-p="somCursor">Começa no cursor</button><button class="b cinza" type="button" data-p="duplicar">Duplicar</button><button class="b cinza" type="button" data-p="apagar">Apagar</button></div>`;
  } else {
    const fmt = E.geo.altura > E.geo.largura ? "9:16" : "16:9";
    const sat = E.aj.satisfatorio ?? "";
    insp.innerHTML = `<h3>Vídeo inteiro</h3><p class="suave" style="margin-top:0">Clique num bloco da linha do tempo (ou num texto da prévia) para mexer nele.</p>
      <label>Molde</label><select data-g="molde">${cBase.moldes.filter((m) => m.formato === fmt).map((m) => `<option value="${esc(m.id)}" ${m.id === E.molde ? "selected" : ""}>${esc(m.nome)}</option>`).join("")}</select>
      ${faixa("zoom", "Zoom no jogo", 1, 3, 0.05, E.aj.zoom ?? 1, vx)}
      ${faixa("centro_x", "Jogo ↔", 0, 1, 0.01, E.aj.centro_x ?? 0.5, pct)}
      ${faixa("centro_y", "Jogo ↕", 0, 1, 0.01, E.aj.centro_y ?? 0.5, pct)}
      ${faixa("volumeGeral", "Volume da live", 0, 2, 0.05, E.aj.volume ?? 1, pct)}
      <h3 style="margin:14px 0 4px">Camadas</h3>
      <p class="suave" style="margin-top:0">Clique numa camada da prévia (ou aqui) para mover e mudar o tamanho, como no CapCut.</p>
      <div class="acoes">${E.geo.regioes.map((_, i) => `<button class="b cinza" type="button" data-p="camada:r${i}">${esc(nomeCamada(`r${i}`))}${E.ed.camadas[`r${i}`]?.oculta ? " (escondida)" : ""}</button>`).join("")}</div>
      <h3 style="margin:14px 0 4px">Recorte da câmera do streamer</h3>
      <p class="suave" style="margin-top:0">Ligue "Mover câmera" e arraste na prévia (a rodinha do mouse aproxima e afasta).</p>
      <button class="b ${E.movendoCam ? "" : "cinza"}" type="button" data-p="moverCam">${E.movendoCam ? `${ico("camadas")}Movendo a câmera (clique para parar)` : `${ico("camadas")}Mover câmera`}</button>
      ${faixa("cam_dx", "Câmera ↔", -0.5, 0.5, 0.005, E.aj.cam_dx ?? 0, pct)}
      ${faixa("cam_dy", "Câmera ↕", -0.5, 0.5, 0.005, E.aj.cam_dy ?? 0, pct)}
      ${faixa("cam_zoom", "Zoom na câmera", 1, 3, 0.05, E.aj.cam_zoom ?? 1, vx)}
      <label class="liga"><input type="checkbox" data-g="cam_fixa" ${E.aj.cam_fixa ? "checked" : ""}> Câmera parada onde eu deixei (não seguir o rosto)</label>
      <button class="b cinza" type="button" data-p="camPadrao">Voltar a câmera automática</button>
      <label>Vídeo satisfatório</label><select data-g="satisfatorio"><option value="">O do molde</option>${Object.entries(cBase.satisfatorios).map(([k, v]) => `<option value="${k}" ${sat === k ? "selected" : ""}>${esc(v)}</option>`).join("")}${(cBase.banco ?? []).map((f) => `<option value="arquivo:${esc(f)}" ${sat === `arquivo:${f}` ? "selected" : ""}>Meu: ${esc(f)}</option>`).join("")}</select>
      <label class="liga"><input type="checkbox" data-g="legenda" ${E.ed.legenda.mostrar ? "checked" : ""}> Mostrar legenda</label>
      <label>Estilo da legenda</label><select data-g="estiloLeg">${Object.entries(cBase.legendas).map(([k, v]) => `<option value="${k}" ${estiloLeg() === k ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
      ${faixa("posicaoLeg", "Altura da legenda", 0.05, 0.95, 0.01, posicaoLeg(), pct)}
      <p class="suave">Atalhos: Espaço toca/pausa · C corta · Delete apaga · Ctrl+Z desfaz · Ctrl+Shift+Z refaz · ← → um quadro (Shift: 1 s)</p>`;
  }
}

// ---------- mexer nas coisas
function selecionado() {
  const s = E.sel;
  if (!s) return null;
  const lista = s.tipo === "clipe" ? E.ed.clipes : s.tipo === "texto" ? E.ed.textos : s.tipo === "audio" ? E.ed.audios : null;
  return lista ? { lista, i: lista.findIndex((x) => x.id === s.id) } : null;
}
/** Quanto o som dura no vídeo: o que a pessoa deixou, ou o arquivo inteiro (a música de fundo, até o fim), nunca além do fim. */
function durAudio(a, total = duracaoTotal()) {
  const arq = Math.max(0.1, (E.durSom[a.arquivo] ?? 2) - (a.desde ?? 0));
  return Math.max(0.1, Math.min(a.dur ?? (a.fundo ? Infinity : arq), total - a.ini));
}
function cortarNoCursor() {
  // som selecionado e o cursor em cima dele: divide o som (o pedaço da direita continua de onde a música estava)
  if (E.sel?.tipo === "audio") {
    const a = E.ed.audios.find((x) => x.id === E.sel.id);
    if (a) {
      const d = durAudio(a), corte = E.T - a.ini;
      if (corte < 0.1 || d - corte < 0.1) return avisar("Leve o cursor para dentro do som (longe das pontas) e divida.");
      marcar();
      const b = { ...a, id: novoIdE("a"), ini: E.T, desde: (a.desde ?? 0) + corte, dur: d - corte };
      a.dur = corte;
      E.ed.audios.splice(E.ed.audios.indexOf(a) + 1, 0, b);
      E.sel = { tipo: "audio", id: b.id };
      return redesenharTudo();
    }
  }
  const { i, src } = clipeEm(E.T), c = E.ed.clipes[i];
  if (src - c.de < 0.1 || c.ate - src < 0.1) return avisar("Leve o cursor para dentro de um clipe (longe das pontas) e corte.");
  marcar();
  E.ed.clipes.splice(i, 1, { ...c, ate: src }, { ...c, id: novoIdE("c"), de: src });
  E.sel = { tipo: "clipe", id: E.ed.clipes[i + 1].id };
  redesenharTudo();
}
function apagarSel() {
  const s = E.sel;
  if (!s) return avisar("Selecione algo na linha do tempo.");
  if (s.tipo === "legenda") return acaoInsp("esconderLeg");
  if (s.tipo === "camada") { marcar(); for (const x of E.multi.length ? E.multi : [s]) if (x.tipo === "camada") camada(x.id).oculta = true; E.sel = null; E.multi = []; return redesenharTudo(); }
  const x = selecionado();
  if (!x || x.i < 0) return;
  if (s.tipo === "clipe" && E.ed.clipes.length === 1) return avisar("O vídeo precisa de pelo menos um clipe.");
  marcar();
  x.lista.splice(x.i, 1);
  E.sel = null;
  if (E.T > duracaoTotal()) E.T = duracaoTotal();
  redesenharTudo();
}
function duplicarSel() {
  const x = selecionado();
  if (!x || x.i < 0) return avisar("Selecione um clipe, texto ou som.");
  marcar();
  const o = x.lista[x.i], copia = { ...o, id: novoIdE(E.sel.tipo[0]) };
  if (E.sel.tipo === "texto") { const d = o.fim - o.ini; copia.ini = o.fim; copia.fim = o.fim + d; copia.papel = "texto"; }
  if (E.sel.tipo === "audio") copia.ini = o.ini + (o.dur ?? E.durSom[o.arquivo] ?? 1);
  x.lista.splice(x.i + 1, 0, copia);
  E.sel = { tipo: E.sel.tipo, id: copia.id };
  redesenharTudo();
}
async function atualizarGeo() {
  try { E.geo = await pedir(urlLive("/geometria"), { method: "POST", corpo: { molde: E.molde, ajustes: E.aj } }); } catch (er) { alerta(er); }
  atualizarSat();
  redesenharTudo();
}
function atualizarSat() {
  const sat = $("#pSat");
  if (!sat) return;
  const tipo = E.aj.satisfatorio ?? E.geo.satisfatorio, banco = cBase.banco ?? [];
  const f = tipo?.startsWith("arquivo:") ? tipo.slice(8) : tipo === "pasta" && banco.length ? banco[0] : null;
  const src = f ? `/cortes/_satisfatorios/${encodeURIComponent(f)}` : "";
  if (sat.getAttribute("src") !== src) { if (src) { sat.src = src; if (E.tocando) sat.play().catch(() => {}); } else sat.removeAttribute("src"); sat.load?.(); }
}
function acaoInsp(p) {
  const s = E.sel;
  if (p.startsWith("camada:")) { E.sel = { tipo: "camada", id: p.slice(7) }; E.multi = [E.sel]; return redesenharTudo(); }
  if (p === "restaurarCamada" && s?.tipo === "camada") { marcar(); for (const x of E.multi.length ? E.multi : [s]) if (x.tipo === "camada") delete E.ed.camadas[x.id]; return redesenharTudo(); }
  if (p === "restaurarCamadas") { marcar(); E.ed.camadas = {}; return redesenharTudo(); }
  if (p === "esconderLeg" || p === "restaurarLeg") {
    const g = gruposLegenda().find((x) => x.id === s?.id);
    if (!g) return;
    marcar();
    for (const w of g.palavras) { if (p === "esconderLeg") E.ed.legenda.trocas[w.k] = ""; else delete E.ed.legenda.trocas[w.k]; }
    if (p === "esconderLeg") E.sel = null;
    return redesenharTudo();
  }
  const x = selecionado(), o = x && x.i >= 0 ? x.lista[x.i] : null;
  if (!o) return;
  const { src } = clipeEm(E.T);
  marcar();
  switch (p) {
    case "entradaCursor": if (src >= o.ate - 0.1) return avisar("Leve o cursor para antes da saída do clipe."); o.de = src; break;
    case "saidaCursor": if (src <= o.de + 0.1) return avisar("Leve o cursor para depois da entrada do clipe."); o.ate = src; break;
    case "esq": if (x.i > 0) x.lista.splice(x.i - 1, 0, x.lista.splice(x.i, 1)[0]); break;
    case "dir": if (x.i < x.lista.length - 1) x.lista.splice(x.i + 1, 0, x.lista.splice(x.i, 1)[0]); break;
    case "textoCursor": { const d = o.fim - o.ini; o.ini = E.T; o.fim = E.T + d; break; }
    case "somCursor": o.ini = E.T; break;
    case "ouvir": { E.hist.pop(); const a = new Audio(`/cortes/_sons/${encodeURIComponent(o.arquivo)}`); a.volume = Math.min(1, o.volume); a.play().catch(() => {}); return; }
  }
  redesenharTudo();
}
async function adicionarSom(id, quando) {
  if (id === "__enviar") {
    const i = document.createElement("input");
    i.type = "file"; i.accept = "audio/*";
    i.onchange = async () => {
      const f = i.files[0];
      if (!f) return;
      try {
        const r = await fetch(`/cortes/_sons?arquivo=${encodeURIComponent(f.name)}`, { method: "PUT", body: f });
        const j = await r.json();
        if (!r.ok) throw new Error(j.erro);
        E.sons = j;
        const novo = j.find((s) => s.id === `meu:${f.name.replace(/[\\/:*?"<>|]+/g, "_")}`);
        montarEditor();
        if (novo) adicionarSom(novo.id);
      } catch (er) { alerta(er); }
    };
    return i.click();
  }
  marcar();
  const musica = /^(trilha|yt|musica):/.test(id);
  const ini = typeof quando === "number" ? Math.max(0, quando) : E.T;
  const a = { id: novoIdE("a"), arquivo: id, ini, dur: musica ? Math.max(1, duracaoTotal() - ini) : null, volume: musica ? 0.1 : 1, ...(musica ? { fundo: true } : {}) };
  E.ed.audios.push(a);
  E.sel = { tipo: "audio", id: a.id };
  medirSom(id);
  redesenharTudo();
}
function medirSom(id) {
  if (E.durSom[id]) return;
  const a = new Audio(`/cortes/_sons/${encodeURIComponent(id)}`);
  a.preload = "metadata";
  a.onloadedmetadata = () => { if (E) { E.durSom[id] = a.duration; desenharLinha(); } };
}

function ligarEditorPr() {
  const raiz = $("#cEditor");
  for (const a of E.ed.audios) medirSom(a.arquivo);
  raiz.onclick = async (ev) => {
    const b = ev.target.closest("[data-p]");
    if (!b) return;
    const p = b.dataset.p;
    if (p.startsWith("aba:")) { E.aba = p.slice(4); return desenharAba(); }
    if (p.startsWith("irClipe:")) { const id = p.slice(8), i = E.ed.clipes.findIndex((c) => c.id === id); if (i >= 0) { E.sel = { tipo: "clipe", id }; pausar(); irPara(inicioClipe(i) + 0.01); } return redesenharTudo(); }
    if (p.startsWith("irTexto:")) { const t = E.ed.textos.find((x) => x.id === p.slice(8)); if (t) { E.sel = { tipo: "texto", id: t.id }; pausar(); irPara(t.ini + 0.01); } return redesenharTudo(); }
    if (p.startsWith("legGrupo:")) { const g = gruposLegenda().find((x) => x.id === p.slice(9)); if (g) { E.sel = { tipo: "legenda", id: g.id }; pausar(); irPara(g.ini + 0.01); } return redesenharTudo(); }
    if (p.startsWith("legEstilo:")) { marcar(); E.ed.legenda.estilo = p.slice(10); E.ed.legenda.mostrar = true; return redesenharTudo(); }
    if (p === "legTudo") { marcar(); E.ed.legenda.trocas = {}; return redesenharTudo(); }
    if (p.startsWith("textoPronto:")) {
      const x = TEXTOS_PRONTOS[p.slice(12)]; if (!x) return;
      marcar();
      const t = { id: novoIdE("t"), texto: x.texto, ini: E.T, fim: Math.min(duracaoTotal(), E.T + 3) || E.T + 3, x: 0.5, y: 0.3, tam: x.tam, cor: x.cor, fundo: x.fundo, fonte: x.fonte, caixa_alta: x.texto === x.texto.toUpperCase(), papel: "texto" };
      E.ed.textos.push(t); E.sel = { tipo: "texto", id: t.id };
      return redesenharTudo();
    }
    if (p.startsWith("iaEx:")) { const ta = $("#pIaPedido"); if (ta) { ta.value = p.slice(5); ta.focus(); } return; }
    if (p === "iaFazer") return pedirIa($("#pIaPedido")?.value ?? "");
    if (p === "telaCheia") return telaCheia($("#cEditor"), $("#pCheia"));
    switch (p) {
      case "tocar": return E.tocando ? pausar() : tocar();
      case "inicio": pausar(); irPara(0); return;
      case "fim": pausar(); irPara(duracaoTotal()); return;
      case "cortar": return cortarNoCursor();
      case "apagar": return apagarSel();
      case "duplicar": return duplicarSel();
      case "verIa": return verIaMontar();
      case "somEnviar": return adicionarSom("__enviar");
      case "moverCam": E.movendoCam = !E.movendoCam; $("#pCanvas").style.cursor = E.movendoCam ? "grab" : ""; return desenharInsp();
      case "camPadrao": marcar(); E.aj.cam_dx = 0; E.aj.cam_dy = 0; E.aj.cam_zoom = 1; delete E.aj.cam_fixa; desenharInsp(); return atualizarGeo();
      case "desfazer": return voltarHist(E.hist, E.fut);
      case "refazer": return voltarHist(E.fut, E.hist);
      case "clipe": {
        marcar();
        const i = E.sel?.tipo === "clipe" ? E.ed.clipes.findIndex((c) => c.id === E.sel.id) : E.ed.clipes.length - 1;
        const base = E.ed.clipes[i];
        const c = { id: novoIdE("c"), de: base.ate, ate: Math.min(E.live.duracao || base.ate + 5, base.ate + 5), velocidade: 1, volume: 1 };
        if (c.ate - c.de < 0.5) { E.hist.pop(); return avisar("A live acaba aqui: mude a entrada do clipe novo no inspetor."); }
        E.ed.clipes.splice(i + 1, 0, c);
        E.sel = { tipo: "clipe", id: c.id };
        await garantirPalavras();
        return redesenharTudo();
      }
      case "texto": {
        marcar();
        const t = { id: novoIdE("t"), texto: "TEXTO NOVO", ini: E.T, fim: Math.min(duracaoTotal(), E.T + 3) || E.T + 3, x: 0.5, y: 0.5, tam: 80, cor: "#FFFFFF", fundo: "#000000", fonte: "Anton", caixa_alta: true, papel: "texto" };
        E.ed.textos.push(t);
        E.sel = { tipo: "texto", id: t.id };
        return redesenharTudo();
      }
      case "salvar": {
        try {
          b.disabled = true;
          atualizarCortes(await pedir(urlLive("/edicao"), { method: "PUT", corpo: { id: E.id, edicao: E.ed, molde: E.molde, ajustes: E.aj } }));
          E.sujo = false; E.corte.editado = true;
          avisar("Salvo. Montando o vídeo em alta: ele aparece na galeria quando ficar pronto.");
        } catch (er) { alerta(er); }
        b.disabled = false;
        return;
      }
      case "automatico":
        if (!confirmar(b, "Joga fora a edição. Clique de novo")) return;
        try { atualizarCortes(await pedir(urlLive(`/edicao?id=${encodeURIComponent(E.id)}`), { method: "DELETE" })); E.sujo = false; return abrirEditor(E.id); } catch (er) { return alerta(er); }
      case "fechar":
        if (E.sujo && !confirmar(b, "Não salvou. Clique de novo para fechar")) return;
        pararEditor(); E = null; raiz.hidden = true; raiz.innerHTML = ""; return;
      default: return acaoInsp(p);
    }
  };
  raiz.addEventListener("input", (ev) => {
    const el = ev.target;
    if (el.id === "pIaPedido") { E.iaRascunho = el.value; return; }
    if (!el.dataset?.leg) return;
    if (el.dataset.leg === "posicao") { E.ed.legenda.posicao = Number(el.value); el.nextElementSibling.textContent = `${Math.round(Number(el.value) * 100)}%`; E.sujo = true; return desenharPrevia(); }
  });
  raiz.addEventListener("change", (ev) => {
    const el = ev.target;
    if (el.dataset?.leg === "mostrar") { marcar(); E.ed.legenda.mostrar = el.checked; return redesenharTudo(); }
    if (el.dataset?.leg === "posicao") { E.hist.push(JSON.stringify({ ed: E.ed, molde: E.molde, aj: E.aj })); }
  });
  $("#pIaPedido")?.addEventListener?.("keydown", () => {});
  $("#pSom").onchange = (ev) => { const v = ev.target.value; ev.target.value = ""; if (v) adicionarSom(v); };
  $("#pZoom").oninput = (ev) => { E.pps = Number(ev.target.value); desenharLinha(); };
  // inspetor: cada mudança entra no histórico uma vez por gesto (no começo do arrasto ou da digitação)
  let gesto = null;
  const insp = $("#pInsp");
  insp.addEventListener("focusin", () => (gesto = null));
  insp.addEventListener("input", (ev) => mudarInsp(ev.target, false, () => { if (!gesto) { marcar(); gesto = ev.target; } }));
  insp.addEventListener("change", (ev) => { mudarInsp(ev.target, true, () => { if (!gesto) marcar(); }); gesto = null; });
  // linha do tempo: clicar seleciona ou pula; arrastar move; as pontas esticam
  const linha = $("#pLinha");
  let arr = null;
  linha.addEventListener("pointerdown", (ev) => {
    const bl = ev.target.closest(".pr-bloco");
    const r = $("#pTrilhos").getBoundingClientRect();
    const tempo = (ev.clientX - r.left - ROTULO) / E.pps;
    if (!bl) { if (ev.clientX - r.left > ROTULO) { pausar(); irPara(tempo); } return; }
    E.sel = { tipo: bl.dataset.tipo, id: bl.dataset.id };
    if (bl.dataset.tipo !== "legenda") {
      const borda = ev.target.dataset.borda;
      arr = { tipo: bl.dataset.tipo, id: bl.dataset.id, borda, x0: ev.clientX, antes: JSON.stringify({ ed: E.ed, molde: E.molde, aj: E.aj }), orig: JSON.parse(JSON.stringify((selecionado()?.lista ?? [])[selecionado()?.i ?? -1] ?? {})), mexeu: false };
      linha.setPointerCapture(ev.pointerId);
    }
    if (bl.dataset.tipo === "legenda") { const g = gruposLegenda().find((x) => x.id === bl.dataset.id); if (g) { pausar(); irPara(g.ini + 0.01); } }
    desenharLinha(); desenharInsp();
  });
  linha.addEventListener("pointermove", (ev) => {
    if (!arr) return;
    const dt = (ev.clientX - arr.x0) / E.pps;
    if (Math.abs(ev.clientX - arr.x0) > 2) arr.mexeu = true;
    if (!arr.mexeu) return;
    const x = selecionado();
    if (!x || x.i < 0) return;
    const o = x.lista[x.i], g = arr.orig;
    if (arr.tipo === "clipe") {
      // pontas: mudam a entrada/saída na live (o resto da sequência anda junto); corpo: muda a ordem
      if (arr.borda === "ini") o.de = Math.min(g.ate - 0.1, Math.max(0, g.de + dt * g.velocidade));
      else if (arr.borda === "fim") o.ate = Math.max(g.de + 0.1, Math.min(E.live.duracao || Infinity, g.ate + dt * g.velocidade));
      else {
        const meio = inicioClipe(x.i) + durClipe(o) / 2 + dt;
        let novo = 0, t = 0;
        E.ed.clipes.forEach((c, j) => { if (j !== x.i && meio > t + durClipe(c) / 2) novo = j < x.i ? j + 1 : j; t += j !== x.i ? durClipe(c) : 0; });
        if (novo !== x.i) { const [c] = E.ed.clipes.splice(x.i, 1); E.ed.clipes.splice(Math.max(0, novo), 0, c); arr.x0 = ev.clientX; arr.orig = JSON.parse(JSON.stringify(c)); }
      }
    } else if (arr.tipo === "texto") {
      if (arr.borda === "ini") o.ini = Math.min(g.fim - 0.1, Math.max(0, g.ini + dt));
      else if (arr.borda === "fim") o.fim = Math.max(g.ini + 0.1, g.fim + dt);
      else { const d = g.fim - g.ini; o.ini = Math.max(0, g.ini + dt); o.fim = o.ini + d; }
    } else if (arr.tipo === "audio") {
      const total = duracaoTotal(), d0 = durAudio(g, total);
      if (arr.borda === "fim") o.dur = Math.max(0.1, Math.min(d0 + dt, total - g.ini));
      else if (arr.borda === "ini") {
        // a ponta da esquerda come o começo da música: anda junto o ponto de onde ela toca
        const d = Math.max(-(g.desde ?? 0), Math.min(dt, d0 - 0.1), -g.ini);
        o.ini = g.ini + d; o.desde = (g.desde ?? 0) + d; o.dur = d0 - d;
      } else o.ini = Math.max(0, Math.min(total - 0.1, g.ini + dt));
    }
    desenharLinha();
  });
  linha.addEventListener("pointerup", () => {
    if (arr?.mexeu) { E.hist.push(arr.antes); E.fut = []; E.sujo = true; garantirPalavras().then(redesenharTudo); }
    arr = null;
  });
  // rodinha na prévia (no modo "Mover câmera"): aproxima e afasta a câmera do streamer
  $("#pCanvas").addEventListener("wheel", (ev) => {
    if (!E.movendoCam) return;
    ev.preventDefault();
    if (!E.camRoda) { marcar(); E.camRoda = setTimeout(() => (E.camRoda = null), 800); }
    E.aj.cam_zoom = Math.max(1, Math.min(3, Math.round(((E.aj.cam_zoom ?? 1) - Math.sign(ev.deltaY) * 0.06) * 100) / 100));
    E.aj.cam_fixa = true;
    clearTimeout(E.geoT); E.geoT = setTimeout(() => { atualizarGeo(); desenharInsp(); }, 90);
  }, { passive: false });
  // biblioteca: lista por tipo, busca, ouvir, + no cursor e arrastar para a linha do tempo
  const desenharBib = () => {
    const q = ($("#pBibBusca").value || "").toLowerCase();
    const grupos = {};
    for (const s of E.sons) if (!q || `${s.nome} ${s.tipo}`.toLowerCase().includes(q)) (grupos[s.tipo] ??= []).push(s);
    const ordem = Object.keys(grupos).sort((a, b) => (a.startsWith("biblioteca") ? 0 : 1) - (b.startsWith("biblioteca") ? 0 : 1) || a.localeCompare(b));
    $("#pBibLista").innerHTML = ordem.map((g) => `<details ${g.startsWith("biblioteca") || q ? "open" : ""}><summary>${esc(g)} <small>(${grupos[g].length})</small></summary>${grupos[g].map((s) => `<div class="pr-som" draggable="true" data-som="${esc(s.id)}" title="arraste para a linha do tempo"><button type="button" class="b cinza" data-ouvir="${esc(s.id)}">▶</button><span>${esc(s.nome)}</span><button type="button" class="b cinza" data-por="${esc(s.id)}" title="pôr no cursor">+</button></div>`).join("")}</details>`).join("") || '<small class="suave">Nada encontrado.</small>';
  };
  desenharBib();
  $("#pBibBusca").addEventListener("input", desenharBib);
  let ouvindo = null;
  $("#pBibLista").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.por) return adicionarSom(b.dataset.por);
    if (b.dataset.ouvir) {
      if (ouvindo) { ouvindo.pause(); if (ouvindo.somId === b.dataset.ouvir) { ouvindo = null; return; } }
      ouvindo = new Audio(`/cortes/_sons/${encodeURIComponent(b.dataset.ouvir)}`);
      ouvindo.somId = b.dataset.ouvir; ouvindo.volume = 0.8; ouvindo.play().catch(() => {});
    }
  });
  $("#pBibLista").addEventListener("dragstart", (ev) => {
    const it = ev.target.closest("[data-som]");
    if (!it) return;
    ev.dataTransfer.setData("text/sharingan-som", it.dataset.som);
    ev.dataTransfer.effectAllowed = "copy";
    $("#pLinha").classList.add("pr-alvo");
  });
  $("#pBibLista").addEventListener("dragend", () => $("#pLinha").classList.remove("pr-alvo", "pr-solta"));
  $("#pLinha").addEventListener("dragover", (ev) => { if ([...ev.dataTransfer.types].includes("text/sharingan-som")) { ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; $("#pLinha").classList.add("pr-solta"); } });
  $("#pLinha").addEventListener("dragleave", () => $("#pLinha").classList.remove("pr-solta"));
  $("#pLinha").addEventListener("drop", (ev) => {
    const id = ev.dataTransfer.getData("text/sharingan-som");
    $("#pLinha").classList.remove("pr-alvo", "pr-solta");
    if (!id) return;
    ev.preventDefault();
    const r = $("#pTrilhos").getBoundingClientRect();
    adicionarSom(id, (ev.clientX - r.left - ROTULO) / E.pps);
  });
  // prévia: arrastar um texto muda o lugar dele
  const cv = $("#pCanvas");
  let arrT = null;
  let arrCam = null;
  const camGeo = () => { clearTimeout(E.geoT); E.geoT = setTimeout(atualizarGeo, 90); };
  cv.addEventListener("pointerdown", (ev) => {
    if (E.movendoCam) {
      arrCam = { x0: ev.clientX, y0: ev.clientY, dx: E.aj.cam_dx ?? 0, dy: E.aj.cam_dy ?? 0, antes: JSON.stringify({ ed: E.ed, molde: E.molde, aj: E.aj }), mexeu: false };
      cv.setPointerCapture(ev.pointerId);
      return;
    }
    const r = cv.getBoundingClientRect(), k = cv.width / r.width, px = (ev.clientX - r.left) * k, py = (ev.clientY - r.top) * k;
    const antes = JSON.stringify({ ed: E.ed, molde: E.molde, aj: E.aj });
    // ponta de uma camada selecionada: muda o tamanho (em volta do centro)
    const ponta = acharPonta(px, py);
    if (ponta) {
      const cm0 = camada(ponta.id);
      arrT = { modo: "tamanho", ponta, e0: cm0.escala, lw0: cm0.lw ?? 1, lh0: cm0.lh ?? 1, antes, mexeu: false };
      cv.setPointerCapture(ev.pointerId);
      return;
    }
    const alvo = acharNaPrevia(px, py);
    if (!alvo) { E.sel = null; E.multi = []; desenharLinha(); desenharInsp(); desenharPrevia(); return; }
    if (ev.shiftKey) {
      // Shift: soma (ou tira) da seleção, como no CapCut
      E.multi = selecao();
      const j = E.multi.findIndex((x) => x.tipo === alvo.tipo && x.id === alvo.id);
      if (j >= 0) E.multi.splice(j, 1); else E.multi.push(alvo);
      E.sel = E.multi.at(-1) ?? null;
    } else if (!estaSelecionado(alvo.tipo, alvo.id)) { E.multi = [alvo]; E.sel = alvo; }
    else { E.multi = selecao(); E.sel = alvo; }
    if (!E.multi.length && E.sel) E.multi = [E.sel];
    // arrastar move tudo o que está selecionado junto
    const orig = E.multi.map((x) => {
      if (x.tipo === "texto") { const t = E.ed.textos.find((q) => q.id === x.id); return { ...x, o: { x: t?.x ?? 0.5, y: t?.y ?? 0.5 } }; }
      return { ...x, o: { ...camada(x.id) } };
    });
    arrT = { modo: "mover", x0: px, y0: py, orig, antes, mexeu: false };
    cv.setPointerCapture(ev.pointerId);
    desenharLinha(); desenharInsp(); desenharPrevia();
  });
  cv.addEventListener("pointermove", (ev) => {
    if (arrCam) {
      // arrastar a imagem: a câmera anda para o lado contrário (como mexer numa foto); mais zoom = movimento mais fino
      const r = cv.getBoundingClientRect(), z = E.aj.cam_zoom ?? 1;
      E.aj.cam_dx = Math.max(-0.5, Math.min(0.5, arrCam.dx - ((ev.clientX - arrCam.x0) / r.width) * 0.35 / z));
      E.aj.cam_dy = Math.max(-0.5, Math.min(0.5, arrCam.dy - ((ev.clientY - arrCam.y0) / r.height) * 0.35 / z));
      E.aj.cam_fixa = true;
      arrCam.mexeu = true;
      camGeo();
      return;
    }
    if (!arrT) return;
    const r = cv.getBoundingClientRect(), k = cv.width / r.width, px = (ev.clientX - r.left) * k, py = (ev.clientY - r.top) * k;
    const kk = cv.width / E.geo.largura;
    if (arrT.modo === "tamanho") {
      const { ponta } = arrT, cm = camada(ponta.id);
      // canto: aumenta por igual; meio do lado: só largura ou só altura (a caixa mostra mais da live, sem esticar)
      if (ponta.eixo === "h") cm.lw = Math.max(0.2, Math.min(4, arrT.lw0 * Math.abs(px - ponta.cx) / Math.max(1, ponta.d0)));
      else if (ponta.eixo === "v") cm.lh = Math.max(0.2, Math.min(4, arrT.lh0 * Math.abs(py - ponta.cy) / Math.max(1, ponta.d0)));
      else cm.escala = Math.max(0.1, Math.min(5, arrT.e0 * Math.hypot(px - ponta.cx, py - ponta.cy) / Math.max(1, ponta.d0)));
    } else {
      const fx = (px - arrT.x0) / (E.geo.largura * kk), fy = (py - arrT.y0) / (E.geo.altura * kk);
      for (const x of arrT.orig) {
        if (x.tipo === "texto") { const t = E.ed.textos.find((q) => q.id === x.id); if (t) { t.x = Math.min(1, Math.max(0, x.o.x + fx)); t.y = Math.min(1, Math.max(0, x.o.y + fy)); } }
        else { const cm = camada(x.id); cm.dx = Math.max(-1.5, Math.min(1.5, x.o.dx + fx)); cm.dy = Math.max(-1.5, Math.min(1.5, x.o.dy + fy)); }
      }
    }
    arrT.mexeu = true;
    if (!E.tocando) desenharPrevia();
  });
  cv.addEventListener("pointerup", () => { if (arrCam) { if (arrCam.mexeu) { E.hist.push(arrCam.antes); E.fut = []; E.sujo = true; desenharInsp(); } arrCam = null; return; } if (arrT?.mexeu) { E.hist.push(arrT.antes); E.fut = []; E.sujo = true; desenharInsp(); } arrT = null; });
}

function mudarInsp(el, final, antes) {
  const s = E.sel;
  // geral (sem nada selecionado): molde, zoom, satisfatório, legenda
  if (el.dataset.g || (!s && el.dataset.c)) {
    const g = el.dataset.g ?? el.dataset.c;
    antes();
    if (g === "molde") { E.molde = el.value; E.ed.camadas = {}; E.multi = []; return atualizarGeo(); }
    if (g === "satisfatorio") { if (el.value) E.aj.satisfatorio = el.value; else delete E.aj.satisfatorio; return atualizarGeo(); }
    if (g === "legenda") { E.ed.legenda.mostrar = el.checked; return redesenharTudo(); }
    if (g === "estiloLeg") { E.ed.legenda.estilo = el.value; return redesenharTudo(); }
    if (g === "cam_fixa") { E.aj.cam_fixa = el.checked; return atualizarGeo(); }
    const val = Number(el.value);
    el.nextElementSibling && (el.nextElementSibling.textContent = g === "zoom" || g === "cam_zoom" ? `${seg2(val)}x` : `${Math.round(val * 100)}%`);
    if (g === "posicaoLeg") { E.ed.legenda.posicao = val; return desenharPrevia(); }
    if (g === "volumeGeral") { E.aj.volume = val; return; }
    E.aj[g] = val;
    clearTimeout(E.geoT);
    E.geoT = setTimeout(atualizarGeo, 150);
    return;
  }
  if (s?.tipo === "camada" && el.dataset.c) {
    antes();
    const cm = camada(s.id), c = el.dataset.c, num = Number(el.value);
    if (c === "oculta") cm.oculta = el.checked;
    else { cm[c] = num; if (el.nextElementSibling) el.nextElementSibling.textContent = `${Math.round(num * 100)}%`; }
    return desenharPrevia();
  }
  if (el.dataset.palavra !== undefined) {
    if (!final) return;
    antes();
    const w = E.palavras.find((x) => x.k === el.dataset.palavra), v = el.value.trim();
    if (w && v === w.t) delete E.ed.legenda.trocas[w.k]; else E.ed.legenda.trocas[el.dataset.palavra] = v;
    if (!v) E.sel = null;
    return redesenharTudo();
  }
  const x = selecionado(), o = x && x.i >= 0 ? x.lista[x.i] : null, c = el.dataset.c;
  if (!o || !c) return;
  const num = Number(el.value);
  if (el.type === "range" && el.nextElementSibling) el.nextElementSibling.textContent = c === "velocidade" ? `${seg2(num)}x` : c === "volume" ? `${Math.round(num * 100)}%` : c === "tam" ? `${Math.round(num)}` : `${Math.round(num * 100)}%`;
  if (s.tipo === "clipe") {
    if (c === "de" || c === "ate") {
      if (!final) return;
      const t = lerTempo(el.value);
      if (!Number.isFinite(t)) { avisar("Escreva o tempo assim: 12:34,5"); return desenharInsp(); }
      antes();
      const v = t - E.live.deslocamento;
      if (c === "de" ? v >= o.ate - 0.1 : v <= o.de + 0.1) { avisar("A entrada tem que vir antes da saída."); return desenharInsp(); }
      o[c] = Math.max(0, Math.min(E.live.duracao || Infinity, v));
      return garantirPalavras().then(redesenharTudo);
    }
    antes();
    if (c === "mudo") o.volume = el.checked ? 0 : 1;
    else o[c] = num;
    if (E.ed.clipes[E.ci] === o) ajustarPlayer(vAtiva(), o);
    desenharLinha();
    if (final || c === "mudo") desenharInsp();
    return;
  }
  if (s.tipo === "texto") {
    antes();
    if (c === "texto") o.texto = el.value;
    else if (c === "caixa_alta") o.caixa_alta = el.checked;
    else if (c === "tarja") { o.fundo = el.checked ? "#000000" : ""; desenharInsp(); }
    else if (c === "cor" || c === "fundo") o[c] = el.value.toUpperCase();
    else if (c === "fonte") o.fonte = el.value;
    else if (c === "ini" || c === "fim") { if (!final) return; o[c] = Math.max(0, num); if (o.fim <= o.ini) o.fim = o.ini + 0.5; }
    else o[c] = num;
    if (c === "texto" || c === "ini" || c === "fim") desenharLinha();
    return;
  }
  if (s.tipo === "audio") {
    antes();
    if (c === "dur") o.dur = el.value === "" ? null : Math.max(0.1, num);
    else if (c === "ini") o.ini = Math.max(0, num);
    else o[c] = num;
    desenharLinha();
  }
}

// atalhos do editor (só com ele aberto e fora dos campos de texto)
document.addEventListener("keydown", (ev) => {
  if (!E || $("#cEditor")?.hidden || $("#abaCortes")?.hidden) return;
  if (ev.target.id === "pIaPedido" && ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); return pedirIa(ev.target.value); }
  if (ev.target.closest("input, textarea, select, [contenteditable]")) return;
  const k = ev.key.toLowerCase();
  if (k === " ") { ev.preventDefault(); E.tocando ? pausar() : tocar(); }
  else if (k === "c" && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); cortarNoCursor(); }
  else if (k === "delete" || k === "backspace") { ev.preventDefault(); apagarSel(); }
  else if ((ev.ctrlKey || ev.metaKey) && k === "z") { ev.preventDefault(); ev.shiftKey ? voltarHist(E.fut, E.hist) : voltarHist(E.hist, E.fut); }
  else if ((ev.ctrlKey || ev.metaKey) && k === "y") { ev.preventDefault(); voltarHist(E.fut, E.hist); }
  else if (k === "arrowleft" || k === "arrowright") { ev.preventDefault(); pausar(); irPara(E.T + (k === "arrowright" ? 1 : -1) * (ev.shiftKey ? 1 : 1 / 30)); }
  else if ((ev.ctrlKey || ev.metaKey) && k === "d") { ev.preventDefault(); duplicarSel(); }
});

// ---------- "Ver a IA montar": a timeline começa vazia e se monta sozinha, com uma seta amarela apontando cada peça que
// entra (clipes, headline, textos, legenda, sons) e o selo no fim, como num vídeo de bastidor
const IA_VISTOS = new Set();
function verIaMontar() {
  if (!E) return;
  pausar(); irPara(0);
  const plano = [];
  let t = 0.6;
  E.ed.clipes.forEach((c, i) => { plano.push({ t, tipo: "clipe", id: c.id, rot: `✓ corte ${i + 1} · ${relogio(c.de)}`, T: inicioClipe(i) }); t += 0.5; });
  E.ed.textos.forEach((x) => { plano.push({ t, tipo: "texto", id: x.id, rot: x.papel === "headline" ? "✓ headline" : x.papel === "titulo" ? "✓ título" : "✓ texto", T: x.ini }); t += 0.45; });
  const gs = E.ed.legenda.mostrar ? gruposLegenda() : [];
  if (gs.length) { plano.push({ t, tipo: "legenda", id: "*", rot: `✓ legenda · ${gs.length} falas`, dur: 1.4, T: gs[0].ini }); t += 1.5; }
  E.ed.audios.forEach((a) => { plano.push({ t, tipo: "audio", id: a.id, rot: "✓ som", T: a.ini }); t += 0.4; });
  E.anim = { ini: performance.now() / 1000, plano, fim: t + 0.3, mostrados: -1, gs: gs.length };
  $("#pSelo").hidden = true;
  desenharLinha();
}
const decorrido = () => performance.now() / 1000 - E.anim.ini;
/** Durante a montagem animada: a peça só aparece depois da hora dela (a legenda vai entrando fala por fala). */
function visivel(tipo, id) {
  if (!E?.anim) return true;
  const p = E.anim.plano.find((x) => x.tipo === tipo && (x.id === id || x.id === "*"));
  if (!p) return true;
  const d = decorrido();
  if (tipo === "legenda" && p.id === "*") return d >= p.t + ((Number(String(id).slice(1)) || 0) / Math.max(1, E.anim.gs)) * p.dur;
  return d >= p.t;
}
function passoAnimacao() {
  const d = decorrido(), feitos = E.anim.plano.filter((p) => d >= p.t).length;
  const leg = E.anim.plano.find((p) => p.tipo === "legenda");
  const legAndando = leg && d >= leg.t && d <= leg.t + leg.dur + 0.1;
  if (feitos !== E.anim.mostrados || legAndando) {
    const ultimo = E.anim.plano.filter((p) => d >= p.t).pop();
    if (ultimo && feitos !== E.anim.mostrados) E.T = Math.min(duracaoTotal(), ultimo.T ?? E.T);
    E.anim.mostrados = feitos;
    desenharLinha();
  }
  if (d >= E.anim.fim) {
    E.anim = null;
    const s = $("#pSelo");
    if (s) { s.textContent = "✓ Timeline montada pela IA"; s.hidden = false; setTimeout(() => s && (s.hidden = true), 6000); }
    desenharLinha();
    irPara(0);
  }
}
/** Esconde o que ainda não entrou e põe a seta amarela na peça que acabou de entrar. */
function aplicarAnimacao() {
  if (!E?.anim) return;
  const d = decorrido(), trilhos = $("#pTrilhos");
  for (const b of trilhos.querySelectorAll(".pr-bloco")) {
    if (!visivel(b.dataset.tipo, b.dataset.id)) b.classList.add("oculto");
    else {
      const p = E.anim.plano.find((x) => x.tipo === b.dataset.tipo && (x.id === b.dataset.id || x.id === "*"));
      if (p && d - p.t < 0.35 && p.id !== "*") b.classList.add("chegou");
    }
  }
  const atual = E.anim.plano.filter((p) => d >= p.t && d - p.t < 1.1).pop();
  if (!atual) return;
  const alvo = atual.id === "*" ? [...trilhos.querySelectorAll('.pr-bloco.l:not(.oculto)')].pop() : trilhos.querySelector(`.pr-bloco[data-id="${atual.id}"]`);
  if (!alvo) return;
  const r = alvo.getBoundingClientRect(), base = trilhos.getBoundingClientRect();
  const s = document.createElement("div");
  s.className = "pr-seta";
  s.textContent = atual.rot;
  s.style.left = `${r.left - base.left + Math.min(r.width / 2, 60)}px`;
  s.style.top = `${Math.max(0, r.top - base.top - 30)}px`;
  trilhos.appendChild(s);
  const lin = $("#pLinha"), x = r.left - base.left;
  if (x < lin.scrollLeft + 90 || x > lin.scrollLeft + lin.clientWidth - 60) lin.scrollLeft = Math.max(0, x - 120);
}