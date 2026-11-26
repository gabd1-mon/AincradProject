// Show da aba Cortes: a edição acontecendo no meio da tela, como num vídeo de bastidor.
//   analisar: o ninja com a lupa na frente de uma TV com a live passando rápido; linha verde varrendo, setas nos picos e
//             na câmera do streamer, balão dizendo o que está fazendo.
//   cortar:   a live vira uma tira de filme; o ninja joga a kunai em cada momento e os pedaços voam para "Vídeo 1, 2...".
//   montar:   para cada vídeo, um celular (ou tela 16:9) montado do zero: a câmera e o jogo voam do quadro da live para o
//             lugar deles, a headline cai, a legenda aparece palavra por palavra, a timeline se monta e o vídeo final
//             toca dentro do celular.
//   turbo:    cada vídeo tocando no celular e a timeline inteira se montando em segundos, cursores dos agentes
//             arrastando os pedaços; corte seco com flash para o próximo vídeo.
//   pronto:   todos os vídeos prontos, o ninja comemorando.
// Desenha tudo num canvas 1280x720. Usa da página: pedir, esc, tempoTexto, spriteNinja, PAL, PX_ICONES, cEstado, cBase,
// urlLive, EST (energia da live).
const SHOW = { fila: [], cena: null, t0: 0, raf: 0, som: false, live: null, cortou: false, img: new Map(), dados: new Map(), vivo: null, final: null, fimPedido: false };
const SW = 1280, SH = 720;
const CORES_CAT = ["#9b3df0", "#ff4f8b", "#3b8cff", "#3cb043", "#ffd400", "#ff7a1a"];

// ---------- recursos (imagens, dados de cada vídeo)
function imagem(url) {
  if (!url) return null;
  let i = SHOW.img.get(url);
  if (!i) { i = new Image(); i.src = url; SHOW.img.set(url, i); }
  return i.complete && i.naturalWidth ? i : null;
}
async function dadosDoShow(c) {
  const k = `${cAtual}/${c.id}/${c.molde}`;
  if (SHOW.dados.has(k)) return SHOW.dados.get(k);
  const de = c.trechos[0].de, ate = c.trechos.at(-1).ate;
  const [geo, pal] = await Promise.all([
    pedir(urlLive("/geometria"), { method: "POST", corpo: { molde: c.molde, ajustes: c.ajustes } }),
    pedir(urlLive(`/palavras?de=${de}&ate=${Math.min(ate, de + 20)}`)).catch(() => []),
  ]);
  const d = { geo, pal, quadro: urlLive(`/quadro?t=${(de + Math.min(1.5, (ate - de) / 3)).toFixed(1)}&v=${SHOW.ver}`), mo: cBase.moldes.find((m) => m.id === c.molde) };
  imagem(d.quadro);
  SHOW.dados.set(k, d);
  return d;
}

// ---------- utilidades de desenho
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
const easeIO = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const quica = (x) => { if (x <= 0) return 0; if (x >= 1) return 1; const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
const lerp = (a, b, k) => a + (b - a) * k;
const lerpR = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) });
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function pilulaS(ctx, x, y, texto, cor = "#ffd400", tam = 18, alvo = null) {
  ctx.font = `700 ${tam}px Barlow, sans-serif`;
  const w = ctx.measureText(texto).width + tam * 1.1, h = tam * 1.55;
  const x0 = Math.max(6, Math.min(SW - w - 6, x - w / 2));
  if (alvo) { ctx.strokeStyle = cor; ctx.fillStyle = cor; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0 + w / 2, y + h); ctx.lineTo(alvo.x, alvo.y - 8); ctx.stroke(); const a = Math.atan2(alvo.y - (y + h), alvo.x - (x0 + w / 2)); ctx.beginPath(); ctx.moveTo(alvo.x, alvo.y); ctx.lineTo(alvo.x - 12 * Math.cos(a - 0.45), alvo.y - 12 * Math.sin(a - 0.45)); ctx.lineTo(alvo.x - 12 * Math.cos(a + 0.45), alvo.y - 12 * Math.sin(a + 0.45)); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = cor; rr(ctx, x0, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = "#111"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(texto, x0 + w / 2, y + h / 2 + 1);
}
function balao(ctx, x, y, texto, sub = "") {
  ctx.font = "20px Silkscreen, monospace";
  const w = Math.min(560, Math.max(ctx.measureText(texto).width, sub ? (ctx.font = "15px Barlow, sans-serif", ctx.measureText(sub).width) : 0) + 34);
  const h = sub ? 70 : 48;
  ctx.fillStyle = "#000"; ctx.fillRect(x + 6, y + 6, w, h);
  ctx.fillStyle = "#fff"; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "#111"; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
  // rabinho do balão: para a esquerda (ninja ao lado) ou para baixo (ninja embaixo, na cena de analisar)
  ctx.beginPath();
  if (y < 300 && x < 120) { ctx.moveTo(x + 40, y + h); ctx.lineTo(x + 52, y + h + 16); ctx.lineTo(x + 64, y + h); } else { ctx.moveTo(x, y + 18); ctx.lineTo(x - 14, y + 26); ctx.lineTo(x, y + 32); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#111"; ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.font = "20px Silkscreen, monospace"; ctx.fillText(cortar(ctx, texto, w - 30), x + 16, y + 12);
  if (sub) { ctx.font = "15px Barlow, sans-serif"; ctx.fillStyle = "#555"; ctx.fillText(cortar(ctx, sub, w - 30), x + 16, y + 42); }
}
/** Seta tracejada andando (as setinhas que vão e vêm levando os pedaços), com ponta no fim. */
function setaViva(ctx, x0, y0, x1, y1, cor, t, curva = 0.35) {
  const cx = (x0 + x1) / 2 + (y1 - y0) * curva * 0.3, cy = (y0 + y1) / 2 - Math.abs(x1 - x0) * curva * 0.25;
  ctx.save(); ctx.strokeStyle = cor; ctx.lineWidth = 3; ctx.setLineDash([12, 9]); ctx.lineDashOffset = -t * 60;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke(); ctx.setLineDash([]);
  const a = Math.atan2(y1 - cy, x1 - cx);
  ctx.fillStyle = cor; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - 14 * Math.cos(a - 0.45), y1 - 14 * Math.sin(a - 0.45)); ctx.lineTo(x1 - 14 * Math.cos(a + 0.45), y1 - 14 * Math.sin(a + 0.45)); ctx.closePath(); ctx.fill();
  // as setinhas correndo pelo caminho
  for (let k = 0; k < 3; k++) {
    const u = ((t * 0.7 + k / 3) % 1), x = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1, y = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1;
    const dx = 2 * (1 - u) * (cx - x0) + 2 * u * (x1 - cx), dy = 2 * (1 - u) * (cy - y0) + 2 * u * (y1 - cy), b = Math.atan2(dy, dx);
    ctx.beginPath(); ctx.moveTo(x + 9 * Math.cos(b), y + 9 * Math.sin(b)); ctx.lineTo(x - 7 * Math.cos(b - 0.6), y - 7 * Math.sin(b - 0.6)); ctx.lineTo(x - 7 * Math.cos(b + 0.6), y - 7 * Math.sin(b + 0.6)); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function cortar(ctx, t, max) { if (ctx.measureText(t).width <= max) return t; while (t.length > 3 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1); return `${t}…`; }
function ninjaShow(ctx, x, y, e, pose, t, lupa = false, kunai = false) {
  const f = Math.floor(t * 8);
  const pulo = pose === "comemora" ? -Math.abs(Math.sin(t * 6)) * e * 3 : 0;
  spriteNinja(pose, f).forEach((l, j) => [...l].forEach((ch, i) => { if (PAL[ch]) { ctx.fillStyle = PAL[ch]; ctx.fillRect(x + i * e, y + j * e + pulo, e + 0.5, e + 0.5); } }));
  if (lupa) {
    const lx = x + 15 * e + Math.sin(t * 2.2) * e * 2, ly = y + 6 * e + Math.cos(t * 1.7) * e * 1.5;
    ctx.strokeStyle = "#7A4A26"; ctx.lineWidth = e * 0.9; ctx.beginPath(); ctx.moveTo(x + 12 * e, y + 10 * e); ctx.lineTo(lx - e * 1.6, ly + e * 1.6); ctx.stroke();
    ctx.fillStyle = "rgba(160,220,255,.35)"; ctx.strokeStyle = "#CFD3DC"; ctx.lineWidth = e * 0.7; ctx.beginPath(); ctx.arc(lx + e * 0.6, ly - e * 0.6, e * 2.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (kunai) PX_ICONES.kunai.forEach((l, j) => [...l].forEach((ch, i) => { if (PAL[ch]) { ctx.fillStyle = PAL[ch]; ctx.fillRect(x + 13 * e + i * e * 0.8, y + 6 * e + j * e * 0.8, e * 0.8, e * 0.8); } }));
}
// ---------- a equipe de mini ninjas (cada um com uma função e os objetos dele)
/** Mini ninja com a etiqueta da função; faz: "pc" (mãos no teclado), "lapis", "fone", "carrega", "festa". */
function miniNinja(ctx, x, y, e, t, faz = "", rotulo = "", ativo = false) {
  ninjaShow(ctx, x, y, e, faz === "carrega" || faz === "festa" ? "comemora" : "parado", t + x * 0.01);
  const P = (i, j, w, h, cor) => { ctx.fillStyle = cor; ctx.fillRect(x + i * e, y + j * e, w * e, h * e); };
  if (faz === "fone") { P(2, -0.6, 10, 1.2, "#111"); P(1, 3, 2, 3.5, "#F5A524"); P(11, 3, 2, 3.5, "#F5A524"); }
  if (faz === "lapis") { const m = Math.sin(t * 14) * 0.6; ctx.save(); ctx.translate(x + 13.5 * e, y + (9 + m) * e); ctx.rotate(-0.7); ctx.fillStyle = "#FFE14D"; ctx.fillRect(0, 0, e * 1.2, e * 5); ctx.fillStyle = "#F2C9A0"; ctx.fillRect(0, e * 5, e * 1.2, e * 1.2); ctx.fillStyle = "#111"; ctx.fillRect(0, e * 6, e * 1.2, e * 0.6); ctx.restore(); }
  if (faz === "pc") { const m = Math.floor(t * 10) % 2; P(3, 12 + m * 0.5, 2, 1, "#F2C9A0"); P(9, 12.5 - m * 0.5, 2, 1, "#F2C9A0"); }
  if (rotulo) {
    ctx.font = "700 11px Barlow, sans-serif";
    const w = ctx.measureText(rotulo).width + 12, cx = x + 7 * e;
    ctx.fillStyle = ativo ? "#3bff6b" : "#2a2a30"; rr(ctx, cx - w / 2, y + 15 * e, w, 17, 8); ctx.fill();
    ctx.fillStyle = ativo ? "#0b0b0e" : "#cfcfd6"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(rotulo, cx, y + 15 * e + 9);
  }
}
/** Mesa de pixel com o notebook: na tela, a timeline se montando sozinha; o ninja digitando na frente. */
function mesaPC(ctx, x0, y0, t, ativo, rotulo = "timeline", escala = 1.45) {
  ctx.save(); ctx.translate(x0, y0); ctx.scale(escala, escala);
  const x = 0, y = 0;
  ctx.fillStyle = "#7A4A26"; ctx.fillRect(x, y + 70, 190, 10); ctx.fillStyle = "#5B3A1E"; ctx.fillRect(x + 8, y + 80, 10, 40); ctx.fillRect(x + 172, y + 80, 10, 40);
  ctx.fillStyle = "#111"; ctx.fillRect(x + 70, y, 116, 70); ctx.fillStyle = "#0b1d2e"; ctx.fillRect(x + 75, y + 5, 106, 58);
  ctx.fillStyle = "#9AA3B0"; ctx.fillRect(x + 62, y + 66, 130, 6);
  ["#2d5f8f", "#8a2d6d", "#3d4a25", "#2f7a55"].forEach((c, i) => { const w = ativo ? ((t * 40 + i * 25) % 96) : 60 - i * 8; ctx.fillStyle = c; ctx.fillRect(x + 80, y + 12 + i * 12, w, 8); });
  if (ativo) { ctx.fillStyle = "#3bff6b"; ctx.fillRect(x + 80 + ((t * 30) % 96), y + 8, 2, 52); }
  miniNinja(ctx, x + 2, y + 18, 5, t, "pc", rotulo, ativo);
  ctx.restore();
}
/** Caderno onde o ninja escritor anota: as linhas aparecem uma a uma. */
function caderno(ctx, x, y, w, h, linhas) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.04);
  ctx.fillStyle = "#000"; ctx.fillRect(5, 5, w, h);
  ctx.fillStyle = "#f4f0e6"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#d9d2bf"; for (let ly = 22; ly < h; ly += 16) ctx.fillRect(8, ly, w - 16, 1);
  ctx.fillStyle = "#F5A524"; ctx.fillRect(22, 0, 1.5, h);
  ctx.fillStyle = "#2B2F4A"; ctx.font = "13px Barlow, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
  linhas.forEach((l, i) => ctx.fillText(cortar(ctx, l, w - 36), 28, 21 + i * 16));
  ctx.restore();
}

function fundo(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, SH);
  g.addColorStop(0, "#10203a"); g.addColorStop(1, "#070c18");
  ctx.fillStyle = g; ctx.fillRect(0, 0, SW, SH);
  ctx.strokeStyle = "rgba(255,255,255,.035)"; ctx.lineWidth = 1;
  for (let x = (t * 12) % 40; x < SW; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, SH); ctx.stroke(); }
  for (let y = 0; y < SH; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(SW, y); ctx.stroke(); }
}
function cobrirImg(ctx, img, sx, sy, sw, sh, d) {
  const a = d.w / d.h;
  let w = sw, h = sh;
  if (sw / sh > a) w = sh * a; else h = sw / a;
  ctx.drawImage(img, sx + (sw - w) / 2, sy + (sh - h) / 2, w, h, d.x, d.y, d.w, d.h);
}
function satisfatorioFalso(ctx, r, t) {
  const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h), h = (t * 40) % 360;
  g.addColorStop(0, `hsl(${h},90%,55%)`); g.addColorStop(0.5, `hsl(${(h + 120) % 360},90%,50%)`); g.addColorStop(1, `hsl(${(h + 240) % 360},90%,55%)`);
  ctx.fillStyle = g; ctx.fillRect(r.x, r.y, r.w, r.h);
}

// ---------- a live DE VERDADE na TV enquanto baixa: o player do próprio YouTube/Twitch encaixado em cima da TV do
// canvas (a linha verde e o "olhando o jogo" passam por cima dele). Quando o arquivo chega, a TV segue do mesmo ponto.
const TV_SHOW = { x: 400, y: 64, w: 800, h: 450 };
function playerDoLink(link) {
  let u; try { u = new URL(link); } catch { return null; }
  const h = u.hostname.replace(/^www\.|^m\./, ""), partes = u.pathname.split("/").filter(Boolean);
  if (h === "youtu.be" || h.endsWith("youtube.com")) {
    const id = h === "youtu.be" ? partes[0] : u.searchParams.get("v") || (["live", "embed", "shorts"].includes(partes[0]) ? partes[1] : null);
    return id ? { tipo: "yt", url: `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&mute=1&playsinline=1&rel=0&controls=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}` } : null;
  }
  if (h.endsWith("twitch.tv")) {
    const pai = `parent=${encodeURIComponent(location.hostname)}&autoplay=true&muted=true`;
    if (partes[0] === "videos" && partes[1]) return { tipo: "twitch", url: `https://player.twitch.tv/?video=${encodeURIComponent(partes[1])}&${pai}` };
    if (partes[0]) return { tipo: "twitch", url: `https://player.twitch.tv/?channel=${encodeURIComponent(partes[0])}&${pai}` };
  }
  if (h.endsWith("kick.com") && partes[0]) return { tipo: "kick", url: `https://player.kick.com/${partes.map(encodeURIComponent).join("/")}?muted=true&autoplay=true` };
  return null;
}
const TV_LINK = { el: null, link: "", tipo: "", tempo: 0 };
window.addEventListener("message", (ev) => {
  if (!TV_LINK.el || ev.source !== TV_LINK.el.contentWindow) return;
  try { const d = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data; if (typeof d?.info?.currentTime === "number") TV_LINK.tempo = d.info.currentTime; } catch { /* outra mensagem */ }
});
const ytComando = (func, args = []) => TV_LINK.el?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
/** Põe (ou tira) o player do link em cima da TV do canvas, no lugar exato, do tamanho que o canvas estiver na tela. */
function tvDoLink(e, mostrar) {
  const cv = $("#cShow"), caixa = cv?.closest(".show");
  if (!mostrar || !cv || !caixa) { if (TV_LINK.el) { TV_LINK.moldura.remove(); TV_LINK.el = null; TV_LINK.link = ""; } return false; }
  const link = e.pedido?.link ?? "", pl = playerDoLink(link);
  if (!pl) return tvDoLink(e, false);
  if (!TV_LINK.el || TV_LINK.link !== link) {
    tvDoLink(e, false);
    const f = document.createElement("iframe");
    Object.assign(f, { src: pl.url, title: "a live", allow: "autoplay; encrypted-media; picture-in-picture" });
    const m = document.createElement("div");
    m.className = "show-tv-link";
    m.innerHTML = `<i class="show-tv-varre"></i><span class="show-tv-olha"></span><div class="show-tv-baixa"><div><b></b><small></small></div><span><i></i></span></div>`;
    m.prepend(f);
    f.addEventListener("load", () => { TV_LINK.el?.contentWindow?.postMessage(JSON.stringify({ event: "listening" }), "*"); if (SHOW.som && pl.tipo === "yt") ytComando("unMute"); });
    caixa.append(m);
    Object.assign(TV_LINK, { el: f, moldura: m, link, tipo: pl.tipo, tempo: 0 });
  }
  const r = cv.getBoundingClientRect(), b = caixa.getBoundingClientRect(), k = r.width / SW;
  const olha = TV_LINK.moldura.querySelector(".show-tv-olha"), frase = ["olhando o jogo…", "lendo a fala…", "medindo o volume…", "procurando ação…"][Math.floor(performance.now() / 5000) % 4];
  if (olha.textContent !== frase) olha.textContent = frase;
  // o download por cima do vídeo: % de verdade, o tamanho que já veio e quanto falta
  const baixa = TV_LINK.moldura.querySelector(".show-tv-baixa"), linha = [...(e.job?.log ?? "").matchAll(/baixando: (\d+)%([^\n]*)/g)].pop();
  const baixando = e.job?.rodando && e.job.etapa === "baixar";
  baixa.hidden = !baixando;
  if (baixando) {
    // sem a linha de % (download começado antes desta versão): calcula pelo "time=" do FFmpeg sobre a parte pedida
    const ff = !linha && [...(e.job?.log ?? "").matchAll(/size=\s*(\d+)KiB\s+time=(\d+):(\d+):([\d.]+).*?speed=\s*([\d.]+)x/g)].pop();
    const parte = (e.pedido?.trecho_ate ?? NaN) - (e.pedido?.trecho_de ?? 0) + 10;
    const pctFf = ff && parte > 0 ? Math.min(99, Math.floor(((+ff[2] * 3600 + +ff[3] * 60 + +ff[4]) / parte) * 100)) : null;
    const pct = linha ? Number(linha[1]) : pctFf ?? 0;
    const txt = linha || pctFf != null ? `BAIXANDO SUA LIVE… ${pct}%` : ff ? "BAIXANDO SUA LIVE…" : "CONECTANDO NA LIVE…";
    const sub = linha ? linha[2].replace(/^\s*·\s*/, "") : ff ? `${Math.round(+ff[1] / 1024)} MB · ${ff[5]}x${pctFf ? ` · falta ~${Math.max(1, Math.ceil(((parte * (100 - pctFf)) / 100) / +ff[5] / 60))} min` : ""}` : "pegando o endereço do vídeo";
    if (baixa.querySelector("b").textContent !== txt) baixa.querySelector("b").textContent = txt;
    if (baixa.querySelector("small").textContent !== sub) baixa.querySelector("small").textContent = sub;
    baixa.querySelector("i").style.width = `${pct}%`;
  }
  Object.assign(TV_LINK.moldura.style, { left: `${r.left - b.left + TV_SHOW.x * k}px`, top: `${r.top - b.top + TV_SHOW.y * k}px`, width: `${TV_SHOW.w * k}px`, height: `${TV_SHOW.h * k}px` });
  return true;
}

// ---------- cena: o ninja analisando a live
function cenaAnalisar(ctx, t, e) {
  fundo(ctx, t);
  const TV = TV_SHOW;
  ctx.fillStyle = "#000"; rr(ctx, TV.x - 14, TV.y - 14, TV.w + 28, TV.h + 28, 18); ctx.fill();
  ctx.strokeStyle = "#2a2a30"; ctx.lineWidth = 4; ctx.stroke();
  const v = SHOW.vivo;
  const comLink = !e.fonte && tvDoLink(e, true);
  if (e.fonte && v && v.readyState >= 2 && v.videoWidth) cobrirImg(ctx, v, 0, 0, v.videoWidth, v.videoHeight, TV);
  else if (!comLink) {
    // ainda baixando: a capa do vídeo do link (YouTube), o título e quanto já veio
    const yt = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/live\/)([\w-]{11})/.exec(e.pedido?.link ?? "")?.[1];
    const capa = yt ? imagem(`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`) : null;
    if (capa) { ctx.save(); ctx.globalAlpha = 0.85; cobrirImg(ctx, capa, 0, capa.naturalHeight * 0.125, capa.naturalWidth, capa.naturalHeight * 0.75, TV); ctx.restore(); }
    for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.1})`; ctx.fillRect(TV.x + Math.random() * TV.w, TV.y + Math.random() * TV.h, 30, 3); }
    const pct = Number([...(e.job?.log ?? "").matchAll(/baixando: (\d+)%/g)].pop()?.[1] ?? 0);
    ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(TV.x, TV.y + TV.h - 96, TV.w, 96);
    ctx.fillStyle = "#fff"; ctx.font = "22px Silkscreen, monospace"; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(e.job?.rodando ? `BAIXANDO SUA LIVE... ${pct}%` : "SUA LIVE", TV.x + 22, TV.y + TV.h - 84);
    ctx.font = "16px Barlow, sans-serif"; ctx.fillStyle = "#cfcfd6"; ctx.fillText(cortar(ctx, e.titulo || e.pedido?.link || "", TV.w - 44), TV.x + 22, TV.y + TV.h - 50);
    ctx.fillStyle = "#2a2a30"; ctx.fillRect(TV.x + 22, TV.y + TV.h - 22, TV.w - 44, 8);
    ctx.fillStyle = "#3bff6b"; ctx.fillRect(TV.x + 22, TV.y + TV.h - 22, (TV.w - 44) * pct / 100, 8);
  }
  // linha verde varrendo
  const sx = TV.x + ((t * 0.32) % 1) * TV.w;
  const g = ctx.createLinearGradient(sx - 160, 0, sx, 0); g.addColorStop(0, "rgba(59,255,107,0)"); g.addColorStop(1, "rgba(59,255,107,.28)");
  ctx.fillStyle = g; ctx.fillRect(Math.max(TV.x, sx - 160), TV.y, Math.min(160, sx - TV.x), TV.h);
  ctx.fillStyle = "#3bff6b"; ctx.fillRect(sx - 2, TV.y, 4, TV.h);
  // setas: câmera do streamer e picos de empolgação
  const cam = e.camera?.caixa && e.camera.tipo === "canto" ? e.camera : null;
  if (cam && (t % 7) > 1.2 && (t % 7) < 5.5) {
    const kx = TV.w / cam.largura, ky = TV.h / cam.altura, r = { x: TV.x + cam.caixa.x * kx, y: TV.y + cam.caixa.y * ky, w: cam.caixa.w * kx, h: cam.caixa.h * ky };
    ctx.strokeStyle = "#3bff6b"; ctx.lineWidth = 4 + Math.sin(t * 6) * 1.5; ctx.strokeRect(r.x, r.y, r.w, r.h);
    pilulaS(ctx, r.x + r.w / 2 + 60, Math.max(TV.y + 10, r.y - 70), "câmera do streamer!", "#3bff6b", 18, { x: r.x + r.w / 2, y: r.y });
  }
  const dur = e.info?.duracao || 1, picos = EST.energia?.picos ?? [];
  const agora = v && v.readyState >= 1 ? v.currentTime : 0;
  const perto = picos.find((p) => Math.abs(p.t - agora) < 6);
  if (perto) pilulaS(ctx, TV.x + TV.w * 0.62, TV.y + 26 + Math.sin(t * 5) * 4, "PICO DE EMPOLGAÇÃO!", "#ffd400", 22, { x: TV.x + TV.w * 0.55, y: TV.y + TV.h * 0.45 });
  else if ((t % 5) < 2.4) pilulaS(ctx, TV.x + TV.w * 0.3, TV.y + TV.h - 60, ["lendo a fala…", "medindo o volume…", "procurando ação…", "olhando o jogo…"][Math.floor(t / 5) % 4], "#ffffff", 16);
  // onda de empolgação embaixo da TV, com o ponto onde a live está
  const OW = { x: TV.x, y: TV.y + TV.h + 26, w: TV.w, h: 54 };
  const barras = EST.energia?.barras;
  const n = 120;
  for (let i = 0; i < n; i++) {
    const vb = barras ? barras[Math.floor((i / n) * barras.length)] : 0.25 + 0.2 * Math.abs(Math.sin(i * 0.7 + t * 2));
    const h = Math.max(3, vb * OW.h), x = OW.x + (i / n) * OW.w;
    ctx.fillStyle = barras ? `hsl(${165 - vb * 40},70%,${40 + vb * 20}%)` : "#2a2a33";
    ctx.fillRect(x, OW.y + (OW.h - h) / 2, OW.w / n - 2, h);
  }
  if (v && dur) { const cx = OW.x + (agora / dur) * OW.w; ctx.fillStyle = "#ffd400"; ctx.fillRect(cx - 1.5, OW.y - 6, 3, OW.h + 12); }
  ctx.fillStyle = "#6c6c74"; ctx.font = "14px Barlow, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillText(e.titulo ? cortar(ctx, e.titulo, 500) : "a live", TV.x, OW.y + OW.h + 10);
  ctx.textAlign = "right"; ctx.fillText(v && dur ? `${tempoTexto(agora)} / ${tempoTexto(dur)}` : "", TV.x + TV.w, OW.y + OW.h + 10);
  // ninja com a lupa e o balão
  ninjaShow(ctx, 70, 330, 11, "parado", t, true);
  const palavrasTV = (e.titulo || "a live do streamer falando").split(/\s+/).filter((p) => p.length > 2);
  const nLinhas = Math.min(6, 1 + Math.floor(t / 1.6));
  caderno(ctx, 40, 34, 210, 116, Array.from({ length: nLinhas }, (_, i) => `${tempoTexto(((i * 97) % 600) + 12)} · ${palavrasTV.slice(i % Math.max(1, palavrasTV.length - 2), (i % Math.max(1, palavrasTV.length - 2)) + 3).join(" ").toLowerCase()}`));
  miniNinja(ctx, 262, 40, 7, t, "lapis", "anotando", true);
  const voo = (t % 1.6) / 1.6, pal = palavrasTV[Math.floor(t / 1.6) % Math.max(1, palavrasTV.length)] ?? "fala";
  setaViva(ctx, 470, 150, 250, 110, "#ffd400", t, 0.3);
  pilulaS(ctx, lerp(520, 250, ease(voo)), lerp(150, 98, ease(voo)), pal.toLowerCase(), "#ffd400", 13);
  miniNinja(ctx, 300, 500, 6, t, "fone", "ouvindo", true);
  const ag = AGENTES.find((a) => a.id === EST.estado?.agora);
  balao(ctx, 64, 214, ag ? `${ag.faz[0].toUpperCase()}${ag.faz.slice(1)}...` : "Analisando a live...", linhaDoLog(e.job?.log) || "");
  chipsAgentes(ctx, e);
}
function chipsAgentes(ctx, e) {
  const pronto = Object.fromEntries(e.etapas.map((x) => [x.id, x.pronto])), agora = EST.estado?.agora;
  let x = 40;
  for (const a of AGENTES) {
    const ok = pronto[a.id] && agora !== a.id, ativo = agora === a.id, nome = a.nome.replace("Agente ", "").replace(/^de /, "");
    ctx.font = "700 15px Barlow, sans-serif";
    const w = ctx.measureText(nome).width + 44;
    ctx.fillStyle = ativo ? "#0f2a17" : "#18181c"; rr(ctx, x, SH - 52, w, 34, 17); ctx.fill();
    ctx.strokeStyle = ativo ? "#3bff6b" : ok ? "#2fbf71" : "#2a2a30"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = ok ? "#2fbf71" : ativo ? "#3bff6b" : "#555"; ctx.beginPath(); ctx.arc(x + 17, SH - 35, 7, 0, Math.PI * 2); ctx.fill();
    if (ok) { ctx.strokeStyle = "#0b0b0e"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x + 13, SH - 35); ctx.lineTo(x + 16, SH - 32); ctx.lineTo(x + 21, SH - 39); ctx.stroke(); }
    ctx.fillStyle = ok || ativo ? "#f2f2f2" : "#777"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(nome, x + 30, SH - 34);
    x += w + 10;
  }
}

// ---------- cena: a live vira tira de filme e os momentos são cortados para os vídeos
const cortesDoShow = (e) => { const vistos = new Set(); return e.cortes.filter((c) => { const b = c.id.replace(/-.*$/, ""); if (c.tipo === "vertical" && vistos.has(b)) return false; vistos.add(b); return true; }); };
function duracaoCortar(e) { return 1.6 + cortesDoShow(e).length * 0.75 + 1.6; }
function cenaCortar(ctx, t, e) {
  fundo(ctx, t);
  const lista = cortesDoShow(e), dur = e.info?.duracao || 1, tira = imagem(urlLive(`/tira?v=${SHOW.ver}`));
  const F = { x: 60, y: 110, w: 1160, h: 78 }, X = (s) => F.x + (s / dur) * F.w;
  // tira de filme
  ctx.fillStyle = "#000"; ctx.fillRect(F.x - 6, F.y - 22, F.w + 12, F.h + 44);
  ctx.fillStyle = "#e8e8e8"; for (let x = F.x; x < F.x + F.w; x += 24) { ctx.fillRect(x, F.y - 15, 12, 8); ctx.fillRect(x, F.y + F.h + 7, 12, 8); }
  if (tira) for (let i = 0; i < 20; i++) ctx.drawImage(tira, i * 192 + 30, 0, 132, 108, F.x + (i * F.w) / 20, F.y, F.w / 20 - 2, F.h);
  else { ctx.fillStyle = "#222"; ctx.fillRect(F.x, F.y, F.w, F.h); }
  ctx.fillStyle = "#9a9aa3"; ctx.font = "15px Barlow, sans-serif"; ctx.textAlign = "left"; ctx.fillText("a live inteira", F.x, F.y - 34);
  // slots dos vídeos
  const cols = Math.min(4, Math.max(1, lista.length)), sw = 270, sh = 132, gx = (SW - cols * sw - (cols - 1) * 20) / 2;
  const slot = (k) => ({ x: gx + (k % cols) * (sw + 20), y: 300 + Math.floor(k / cols) * (sh + 24), w: sw, h: sh });
  const cats = Object.fromEntries((cBase?.categorias ?? []).map((c) => [c.id, c.nome]));
  lista.forEach((c, k) => {
    const s = slot(k), t0 = 1.0 + k * 0.75, de = c.trechos[0].de, ate = c.trechos.at(-1).ate;
    ctx.strokeStyle = "#2a2a30"; ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.strokeRect(s.x, s.y, s.w, s.h); ctx.setLineDash([]);
    if (t < t0) return;
    const cor = c.tipo === "longo" ? "#d9822b" : CORES_CAT[k % CORES_CAT.length];
    // a kunai voa até o momento e corta
    const kv = Math.min(1, (t - t0) / 0.25), kx = lerp(170, X(de), kv), ky = lerp(560, F.y + F.h / 2, kv);
    if (kv < 1) { ctx.save(); ctx.translate(kx, ky); ctx.rotate(t * 20); ctx.fillStyle = "#CFD3DC"; ctx.fillRect(-14, -3, 28, 6); ctx.fillStyle = "#7A4A26"; ctx.fillRect(-14, -3, 8, 6); ctx.restore(); }
    const a = X(de), b = Math.max(a + 14, X(ate));
    if (t >= t0 + 0.25) {
      if (t < t0 + 0.4) { ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.fillRect(a - 4, F.y - 22, b - a + 8, F.h + 44); }
      ctx.strokeStyle = cor; ctx.lineWidth = 4; ctx.strokeRect(a, F.y - 4, b - a, F.h + 8);
    }
    // o pedaço voa para o slot e vira o vídeo
    const kk = easeIO((t - t0 - 0.3) / 0.6);
    if (kk <= 0) return;
    const r = lerpR({ x: a, y: F.y, w: b - a, h: F.h }, s, kk);
    const q = imagem(urlLive(`/quadro?t=${(de + Math.min(1.5, (ate - de) / 3)).toFixed(1)}&v=${SHOW.ver}`));
    if (q) cobrirImg(ctx, q, 0, 0, q.naturalWidth, q.naturalHeight, r); else if (tira) ctx.drawImage(tira, Math.floor((de / dur) * 20) * 192, 0, 192, 108, r.x, r.y, r.w, r.h);
    ctx.strokeStyle = cor; ctx.lineWidth = 4; ctx.strokeRect(r.x, r.y, r.w, r.h);
    if (kk >= 1) {
      setaViva(ctx, (a + b) / 2, F.y + F.h + 18, s.x + s.w / 2, s.y - 6, cor, t + k * 0.13, 0.2);
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(s.x, s.y + s.h - 30, s.w, 30);
      ctx.fillStyle = "#fff"; ctx.font = "700 16px Barlow, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(`${c.tipo === "longo" ? "LONGO" : "VÍDEO"} ${k + 1} · ${tempoTexto(de + (e.deslocamento || 0))}`, s.x + 10, s.y + s.h - 15);
      pilulaS(ctx, s.x + s.w - 70, s.y - 14, c.tipo === "longo" ? "16:9" : (cats[c.categoria] ?? c.categoria ?? "corte"), cor === "#ffd400" ? "#ffd400" : "#ffd400", 14);
    }
  });
  const cortados = lista.filter((_, k) => t >= 1.0 + k * 0.75 + 0.25).length;
  ninjaShow(ctx, 50, 470, 10, cortados === lista.length && t > duracaoCortar(e) - 1.2 ? "comemora" : "parado", t, false, true);
  balao(ctx, 210, 488, cortados < lista.length ? `Cortando... ${cortados} de ${lista.length}` : `${lista.length} momentos cortados!`, "agora vou montar cada vídeo do zero");
}

// ---------- cena: um vídeo montado do zero, até o resultado final tocar no celular
function cenaMontar(ctx, t, e, cena) {
  fundo(ctx, t);
  const c = e.cortes.find((x) => x.id === cena.id);
  if (!c) return (SHOW.fimPedido = true);
  const d = cena.dados;
  const lista = cortesDoShow(e), idx = Math.max(0, e.cortes.filter((x) => x.tipo === c.tipo).findIndex((x) => x.id === c.id));
  const vertical = c.tipo === "vertical";
  ctx.fillStyle = "#f2f2f2"; ctx.font = "26px Silkscreen, monospace"; ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillText(`${vertical ? "VÍDEO" : "LONGO"} ${idx + 1} DE ${e.cortes.filter((x) => x.tipo === c.tipo).length}`, 40, 26);
  ctx.fillStyle = "#9a9aa3"; ctx.font = "16px Barlow, sans-serif"; ctx.fillText(cortar(ctx, c.titulo, 360), 40, 62);
  if (!d) { ninjaShow(ctx, 70, 380, 10, "parado", t, true); balao(ctx, 220, 400, "Pegando o momento..."); return; }
  const q = imagem(d.quadro), geo = d.geo, mo = d.mo;
  // o quadro da live, à esquerda
  const lv = e.camera ?? { largura: e.info?.largura ?? 1920, altura: e.info?.altura ?? 1080 };
  const F = { x: 40, y: 110, w: 360, h: 360 * (lv.altura / lv.largura) };
  ctx.fillStyle = "#000"; ctx.fillRect(F.x - 4, F.y - 4, F.w + 8, F.h + 8);
  if (q) ctx.drawImage(q, F.x, F.y, F.w, F.h);
  ctx.fillStyle = "#9a9aa3"; ctx.font = "14px Barlow, sans-serif"; ctx.fillText(`a live, em ${tempoTexto(c.trechos[0].de + (e.deslocamento || 0))}`, F.x, F.y + F.h + 10);
  // a tela do vídeo (celular em pé ou tela deitada)
  const S = vertical ? { x: 500, y: 34, w: 360, h: 640 } : { x: 450, y: 150, w: 640, h: 360 };
  const k = S.w / geo.largura;
  const ap = ease(t / 0.6);
  ctx.globalAlpha = ap;
  ctx.fillStyle = "#050505"; rr(ctx, S.x - 16, S.y - 16, S.w + 32, S.h + 32, vertical ? 38 : 20); ctx.fill();
  ctx.strokeStyle = "#3a3a44"; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = "#000"; ctx.fillRect(S.x, S.y, S.w, S.h);
  ctx.globalAlpha = 1;
  ctx.save(); rr(ctx, S.x, S.y, S.w, S.h, vertical ? 22 : 8); ctx.clip();
  const regs = geo.regioes, fx = q ? q.naturalWidth / lv.largura : 1;
  const passo = 1.0, h0 = 0.7 + regs.length * passo;
  let seta = null;
  const conexoes = [];
  regs.forEach((r, j) => {
    const t0 = 0.7 + j * passo, kk = easeIO((t - t0) / 0.85);
    if (t < t0) return;
    const dst = { x: S.x + r.dst.x * k, y: S.y + r.dst.y * k, w: r.dst.w * k, h: r.dst.h * k };
    if (r.fonte === "sat") {
      const rr2 = lerpR({ x: dst.x + dst.w / 2, y: dst.y + dst.h / 2, w: 0, h: 0 }, dst, kk);
      satisfatorioFalso(ctx, rr2, t);
      if (t - t0 < 1.1) seta = { txt: "vídeo satisfatório", alvo: { x: dst.x + dst.w / 2, y: dst.y + 20 } };
      return;
    }
    if (!q) return;
    const src = r.src, origem = { x: F.x + src.x * (F.w / lv.largura), y: F.y + src.y * (F.h / lv.altura), w: src.w * (F.w / lv.largura), h: src.h * (F.h / lv.altura) };
    if (kk < 1) { ctx.restore(); const cur = lerpR(origem, dst, kk); ctx.drawImage(q, src.x * fx, src.y * fx, src.w * fx, src.h * fx, cur.x, cur.y, cur.w, cur.h); ctx.strokeStyle = "#ffd400"; ctx.lineWidth = 3; ctx.strokeRect(cur.x, cur.y, cur.w, cur.h); ctx.strokeRect(origem.x, origem.y, origem.w, origem.h); miniNinja(ctx, Math.min(SW - 100, Math.max(4, cur.x + cur.w / 2 - 42)), cur.y > 150 ? cur.y - 132 : cur.y + cur.h + 6, 6, t, "carrega", "carregando", true); ctx.save(); rr(ctx, S.x, S.y, S.w, S.h, vertical ? 22 : 8); ctx.clip(); }
    else if (r.modo === "borrado") { ctx.save(); ctx.filter = "blur(8px) brightness(.72)"; cobrirImg(ctx, q, src.x * fx, src.y * fx, src.w * fx, src.h * fx, dst); ctx.restore(); }
    else if (r.modo === "conter") {
      ctx.save(); ctx.filter = "blur(8px) brightness(.75)"; cobrirImg(ctx, q, src.x * fx, src.y * fx, src.w * fx, src.h * fx, dst); ctx.restore();
      const s2 = Math.min(dst.w / src.w, dst.h / src.h), w = src.w * s2, h = src.h * s2;
      ctx.drawImage(q, src.x * fx, src.y * fx, src.w * fx, src.h * fx, dst.x + (dst.w - w) / 2, dst.y + (dst.h - h) * (r.alinhar ?? 0.5), w, h);
    } else ctx.drawImage(q, src.x * fx, src.y * fx, src.w * fx, src.h * fx, dst.x, dst.y, dst.w, dst.h);
    if (r.borda && kk >= 1) { ctx.strokeStyle = r.borda; ctx.lineWidth = 3; ctx.strokeRect(dst.x, dst.y, dst.w, dst.h); }
    if (kk >= 1) conexoes.push({ o: origem, d: dst, cor: ["#ffd400", "#3bff6b", "#ff4f8b"][j % 3] });
    const camRegiao = e.camera?.caixa && src.w <= e.camera.caixa.w * 1.01 && src.x >= e.camera.caixa.x - 2;
    if (t - t0 < 1.15) seta = { txt: camRegiao ? "câmera do streamer" : r.modo === "conter" ? "a live inteira" : "o jogo", alvo: { x: dst.x + dst.w / 2, y: dst.y + Math.min(30, dst.h / 2) } };
  });
  // headline digitada pelo ninja escritor
  const hl = c.headline?.trim();
  let hlY = S.y + 120;
  if (hl && mo?.headline.mostrar !== false && t >= h0) {
    const kq = quica((t - h0) / 0.7), tam = (mo?.headline.fonte === "Barlow" ? 78 : 96) * (vertical ? 1 : 0.8) * k;
    ctx.font = `${mo?.headline.fonte === "Barlow" ? "700 " : ""}${tam}px "${mo?.headline.fonte ?? "Anton"}", Anton, sans-serif`;
    const todas = linhasDe(ctx, hl.toUpperCase(), S.w - 40), alt = tam * 1.15;
    let resta = Math.floor((t - h0) / 0.045);
    const linhas = todas.map((l) => { const v = l.slice(0, Math.max(0, resta)); resta -= l.length; return v; }).filter((l, i) => l || i === 0);
    void kq;
    const hy = geo.headline.an === 8 ? geo.headline.y * k + alt * linhas.length / 2 : geo.headline.an === 2 ? geo.headline.y * k - alt * linhas.length / 2 : geo.headline.y * k;
    const cy = S.y + hy;
    hlY = cy;
    linhas.forEach((l, i) => {
      const w = ctx.measureText(l).width, y = cy + (i - (linhas.length - 1) / 2) * alt;
      ctx.fillStyle = mo?.headline.fundo ?? "#F5A524"; ctx.fillRect(S.x + S.w / 2 - w / 2 - tam * 0.2, y - tam * 0.6, w + tam * 0.4, tam * 1.2);
      ctx.fillStyle = mo?.headline.cor ?? "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(l, S.x + S.w / 2, y);
    });
    if (t - h0 < 1.2) seta = { txt: "headline", alvo: { x: S.x + S.w / 2, y: cy - alt * linhas.length / 2 - 4 } };
  }
  // legenda aparecendo palavra por palavra
  const l0 = h0 + 0.9, palavras = (d.pal ?? []).slice(0, 12);
  if (palavras.length && mo?.legenda.mostrar !== false && t >= l0) {
    const nv = Math.min(palavras.length, Math.floor((t - l0) / 0.2) + 1), grupo = palavras.slice(Math.floor((nv - 1) / 3) * 3, nv);
    const est = { amarela: "#FFD400", "branca-contorno": "#FFF", "branca-caixa": "#FFF", "karaoke-verde": "#FFF" }[geo.legenda.estilo] ?? "#FFD400";
    const tam = 86 * (vertical ? 1 : 0.62) * k;
    ctx.font = `${tam}px Anton, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const txt = grupo.map((p) => p.t).join(" ").toUpperCase(), y = S.y + geo.legenda.posicao * S.h;
    ctx.lineWidth = tam * 0.16; ctx.strokeStyle = "#000"; ctx.lineJoin = "round"; ctx.strokeText(txt, S.x + S.w / 2, y);
    ctx.fillStyle = geo.legenda.estilo === "karaoke-verde" ? "#3BFF6B" : est; ctx.fillText(txt, S.x + S.w / 2, y);
    if (t - l0 < 1.4) seta = { txt: "legenda", alvo: { x: S.x + S.w / 2 + Math.min(120, ctx.measureText(txt).width / 2), y: y - tam * 0.6 } };
  }
  ctx.restore();
  // timeline se montando ao lado
  const t0tl = l0 + 1.3, TL = vertical ? { x: 930, y: 420, w: 300, h: 150 } : { x: 450, y: 545, w: 640, h: 120 };
  if (t >= t0tl) {
    const kt = ease((t - t0tl) / 1.2), faixas = [["vídeo", "#2d5f8f"], ["textos", "#8a2d6d"], ["legenda", "#3d4a25"], ["áudio", "#2f7a55"]];
    ctx.fillStyle = "#0a0a0c"; ctx.fillRect(TL.x, TL.y, TL.w, TL.h); ctx.strokeStyle = "#2a2a30"; ctx.lineWidth = 1; ctx.strokeRect(TL.x, TL.y, TL.w, TL.h);
    faixas.forEach(([nome, cor], i) => {
      const y = TL.y + 8 + i * ((TL.h - 16) / 4), h = (TL.h - 16) / 4 - 6;
      ctx.fillStyle = "#6c6c74"; ctx.font = "12px Barlow, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(nome, TL.x + 6, y + h / 2);
      const largura = (TL.w - 70) * ease(kt * 1.4 - i * 0.12) * (nome === "textos" ? 0.35 : nome === "áudio" ? 0.8 : 1);
      ctx.fillStyle = cor;
      if (nome === "legenda") for (let x = 0; x < largura; x += 18) ctx.fillRect(TL.x + 62 + x, y, 15, h);
      else ctx.fillRect(TL.x + 62, y, Math.max(0, largura), h);
    });
    ctx.fillStyle = "#3bff6b"; ctx.fillRect(TL.x + 62 + (TL.w - 70) * kt, TL.y, 2, TL.h);
    if (t - t0tl < 1.3) seta = { txt: "timeline", alvo: { x: TL.x + TL.w / 2, y: TL.y } };
  }
  // setinhas indo do quadro da live até o lugar de cada pedaço no vídeo (enquanto monta)
  const tSom = t0tl + 1.3;
  if (t < tSom + 2.2) for (const [i, c2] of conexoes.entries()) setaViva(ctx, c2.o.x + c2.o.w / 2, c2.o.y + c2.o.h / 2, c2.d.x + Math.min(40, c2.d.w / 2), c2.d.y + Math.min(40, c2.d.h / 2), c2.cor, t + i * 0.2, 0.3);
  // o som caindo na timeline: a música de fundo e os efeitos (whoosh, impacto)
  if (t >= tSom) {
    const ka = (t - tSom), pista = { y: TL.y + 8 + 3 * ((TL.h - 16) / 4), h: (TL.h - 16) / 4 - 6 };
    const sons = [["♪ música de fundo", "#3bff6b", 0, 0.05], ["impacto", "#ff4f8b", 0.5, 0.08], ["whoosh", "#3b8cff", 0.9, 0.45]];
    for (const [rot, cor, atraso, posX] of sons) {
      const k2 = easeIO((ka - atraso) / 0.7);
      if (k2 <= 0) continue;
      const alvoX = TL.x + 62 + (TL.w - 70) * posX, alvoY = pista.y;
      const x = lerp(TL.x + TL.w + 40, alvoX + 30, k2), y = lerp(TL.y - 150, alvoY - 26, k2);
      if (k2 < 1) setaViva(ctx, TL.x + TL.w + 40, TL.y - 150, alvoX + 30, alvoY - 2, cor, t, 0.25);
      pilulaS(ctx, x, y, rot, cor, 13);
      if (k2 >= 1) { ctx.fillStyle = cor; ctx.fillRect(alvoX, pista.y, rot.startsWith("♪") ? (TL.w - 70) * 0.9 : 10, pista.h); }
    }
    if (ka < 1.6) seta = { txt: "música e efeitos", alvo: { x: TL.x + TL.w / 2, y: pista.y } };
  }
  // fim da montagem: render em alta; quando o vídeo fica pronto, ele toca no celular
  const tr = tSom + 1.8;
  let pose = "parado", fala = seta ? `Colocando ${seta.txt === "o jogo" ? "o jogo" : seta.txt === "timeline" ? "tudo na timeline" : `a ${seta.txt}`}...` : "Montando...";
  if (t >= tr) {
    const fin = SHOW.final;
    const pronto = c.pronto;
    if (!pronto) {
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(S.x, S.y, S.w, S.h);
      ctx.strokeStyle = "#3bff6b"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(S.x + S.w / 2, S.y + S.h / 2, 34, t * 5, t * 5 + 4.2); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "700 18px Barlow, sans-serif"; ctx.textAlign = "center"; ctx.fillText("montando em alta…", S.x + S.w / 2, S.y + S.h / 2 + 64);
      fala = "Montando em alta qualidade...";
    } else {
      if (!cena.tocou) { cena.tocou = t; tocarFinal(c); }
      const kf = Math.min(1, (t - cena.tocou) / 0.25);
      if (fin && fin.readyState >= 2 && fin.videoWidth) { ctx.save(); rr(ctx, S.x, S.y, S.w, S.h, vertical ? 22 : 8); ctx.clip(); cobrirImg(ctx, fin, 0, 0, fin.videoWidth, fin.videoHeight, S); ctx.restore(); }
      if (kf < 1) { ctx.fillStyle = `rgba(255,255,255,${1 - kf})`; ctx.fillRect(S.x, S.y, S.w, S.h); }
      pilulaS(ctx, S.x + S.w / 2, S.y - 10 + Math.sin(t * 3) * 3, "✓ PRONTO", "#3bff6b", 20);
      pose = "comemora"; fala = "Ficou pronto!";
      if (fin && (fin.ended || (c.tipo === "longo" && fin.currentTime > 14))) SHOW.fimPedido = true;
    }
  }
  if (seta && t < tr) pilulaS(ctx, vertical ? (seta.alvo.x < S.x + S.w / 2 ? S.x - 110 : S.x + S.w + 110) : seta.alvo.x + 160, seta.alvo.y - 70, seta.txt, "#ffd400", 20, seta.alvo);
  const vez = t < h0 ? "pecas" : t < l0 ? "headline" : t < t0tl ? "legenda" : t < tSom ? "timeline" : t < tr ? "som" : "fim";
  const festa = pose === "comemora";
  // escritor: perto da headline e depois da legenda
  const escY = vez === "legenda" ? S.y + geo.legenda.posicao * S.h - 40 : vez === "headline" ? hlY - 40 : S.y + 60;
  const escX = vertical ? S.x + S.w + 26 : S.x + S.w + 18;
  miniNinja(ctx, escX, Math.min(SH - 150, Math.max(20, escY)), 8, t, festa ? "festa" : "lapis", vez === "legenda" ? "legenda" : "headline", vez === "headline" || vez === "legenda");
  if (vez === "headline" || vez === "legenda") setaViva(ctx, escX - 4, Math.max(40, escY) + 30, S.x + S.w - 30, Math.max(40, escY) + 44, "#ff4f8b", t, 0.4);
  // som: de fone, perto da timeline, joga a música e os efeitos
  const somX = vertical ? TL.x + TL.w - 100 : TL.x + TL.w + 24, somY = vertical ? TL.y - 150 : TL.y - 60;
  miniNinja(ctx, somX, somY, 7, t, festa ? "festa" : "fone", "som", vez === "som");
  // computador: a timeline
  mesaPC(ctx, vertical ? 34 : 24, vertical ? 470 : 470, t, vez === "timeline" || vez === "som");
  balao(ctx, vertical ? 40 : 30, vertical ? 400 : 400, fala);
}
// ---------- cena: turbo. O vídeo tocando no celular e, do lado, a timeline inteira se montando em segundos, com os
// cursores dos agentes arrastando cada pedaço (cortes, textos, legenda, motions, voz, música, efeitos). Corta seco para o
// próximo vídeo. Os pedaços vêm do corte de verdade: trechos, headline, palavras da legenda.
// a montagem de cada vídeo dura TURBO_MONT segundos, com a live tocando a TURBO_RITMO; depois o vídeo pronto toca
const TURBO_MONT = 6.5, TURBO_RITMO = 1.25;
const TURBO_FAIXAS = [
  ["V3 motion", "#c23bd4"], ["V2 texto", "#d1366f"], ["V1 vídeo", "#2d6fbf"], ["LEGENDA", "#c9a90f"],
  ["A1 voz", "#2f9a5f"], ["A2 música", "#16b38a"], ["A3 efeitos", "#3b8cff"],
];
const TURBO_AGENTES = [
  ["diretor", "#ffd400"], ["câmera", "#3bff6b"], ["escritor", "#ff4f8b"], ["legenda", "#ffe14d"],
  ["som", "#3b8cff"], ["b-roll", "#c23bd4"], ["montagem", "#ff7a1a"],
];
function semente(s) {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
/**
 * Os pedaços que caem na timeline, coerentes com o vídeo: os pedaços da live, a headline, cada palavra da legenda na
 * hora em que é falada, um zoom-soco só na palavra mais forte, a trilha e os efeitos. `t` = segundo da cena.
 */
function planoTurbo(c, d) {
  const rnd = semente(c.id), ev = [];
  const add = (faixa, x, w, t, rot, ag, extra = {}) => ev.push({ faixa, x, w, t, rot, ag, ...extra });
  const L0 = c.trechos[0].de, dur = c.trechos.reduce((s, x) => s + x.ate - x.de, 0) || 1;
  const naCena = (live) => (live - L0) / TURBO_RITMO;
  const nR = d?.geo?.regioes?.length ?? 2, hlT = 0.5 + nR * 0.6 + 0.25;
  // V1: os pedaços da live, colocados enquanto as camadas são montadas
  const n = Math.max(6, Math.min(10, (c.trechos?.length ?? 1) * 3));
  let x = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.min((1 / n) * (0.8 + rnd() * 0.4), 1 - x);
    if (w <= 0.01) break;
    add(2, x, w - 0.004, 0.6 + i * 0.12, i === 0 ? "câmera" : "jogo", i % 2 ? 1 : 6, { corte: i > 0 });
    add(4, x, w - 0.004, 0.65 + i * 0.12, "", 4, { onda: true });
    x += w;
  }
  const hl = (c.headline || c.titulo || "").toUpperCase();
  if (hl) add(1, 0, 0.42, hlT, hl, 2);
  // a legenda: cada palavra entra na hora em que ele fala (as que vêm depois da montagem, no fim, de uma vez)
  const pal = (d?.pal ?? []).filter((w) => w.t.trim());
  pal.forEach((w, i) => {
    const ts = naCena(w.de);
    add(3, Math.min(0.99, Math.max(0, (w.de - L0) / dur)), Math.max(0.006, (w.ate - w.de) / dur), ts < TURBO_MONT - 0.4 ? Math.max(0.3, ts) : TURBO_MONT - 0.9 + (i % 25) * 0.02, w.t.toUpperCase(), 3);
  });
  // um zoom-soco só, na palavra mais forte (a mais demorada) dita durante a montagem
  const fortes = pal.filter((w) => w.t.replace(/\W/g, "").length >= 4 && naCena(w.de) > hlT + 0.4 && naCena(w.de) < TURBO_MONT - 0.6);
  const zoom = fortes.sort((a, b) => (b.ate - b.de) - (a.ate - a.de))[0] ?? null;
  if (zoom) {
    const zx = Math.min(0.95, (zoom.de - L0) / dur);
    add(0, zx, 0.08, naCena(zoom.de), "zoom-soco", 0);
    add(6, zx, 0.05, naCena(zoom.de), "whoosh", 4);
    add(2, zx, 0, naCena(zoom.de) + 0.05, "", 0, { chave: true });
    add(2, zx + 0.06, 0, naCena(zoom.de) + 0.1, "", 0, { chave: true });
  }
  if (hl) add(6, 0.01, 0.05, hlT + 0.05, "impacto", 4);
  add(5, 0, 0.97, hlT + 0.6, "♪ trilha", 4, { onda: true });
  ev.sort((a, b) => a.t - b.t);
  return { ev, L0, dur, hlT, zoom, nR };
}
function cursorSeta(ctx, x, y, cor, rot) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.lineTo(6, 17); ctx.lineTo(10, 26); ctx.lineTo(14, 24); ctx.lineTo(10, 15); ctx.lineTo(17, 15); ctx.closePath();
  ctx.fillStyle = cor; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
  if (rot) {
    ctx.font = "700 12px Barlow, sans-serif"; const w = ctx.measureText(rot).width + 12;
    ctx.fillStyle = cor; rr(ctx, 16, 22, w, 18, 9); ctx.fill();
    ctx.fillStyle = "#111"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(rot, 22, 31);
  }
  ctx.restore();
}
function cenaTurbo(ctx, t, e, cena) {
  const c = e.cortes.find((x) => x.id === cena.id);
  if (!c) return (SHOW.fimPedido = true);
  const d = cena.dados;
  if (!cena.plano && d) cena.plano = planoTurbo(c, d);
  const P = cena.plano, ev = P?.ev ?? [];
  ctx.save();
  fundo(ctx, t);
  const vertical = c.tipo === "vertical";
  const mesmos = e.cortes.filter((x) => x.tipo === c.tipo), idx = Math.max(0, mesmos.findIndex((x) => x.id === c.id));
  // o celular: primeiro o corte completo (a live inteira, tocando); a IA seleciona a câmera e o jogo nele e leva cada
  // um para o lugar, uma vez; a headline é arrastada; a legenda entra quando ele fala; um zoom-soco na palavra forte.
  // Depois da montagem, o vídeo pronto toca na telinha.
  const S = vertical ? { x: 70, y: 70, w: 330, h: 587 } : { x: 24, y: 230, w: 420, h: 236 };
  ctx.fillStyle = "#050505"; rr(ctx, S.x - 14, S.y - 14, S.w + 28, S.h + 28, vertical ? 36 : 18); ctx.fill();
  ctx.strokeStyle = "#3a3a44"; ctx.lineWidth = 3; ctx.stroke();
  const geo = d?.geo, kg = geo ? S.w / geo.largura : 0;
  const fin = SHOW.final, viv = SHOW.vivo, q = d ? imagem(d.quadro) : null;
  const vivoOk = viv && viv.readyState >= 2 && viv.videoWidth;
  const img = vivoOk ? viv : q, iw = vivoOk ? viv.videoWidth : q?.naturalWidth ?? 1, ih = vivoOk ? viv.videoHeight : q?.naturalHeight ?? 1;
  const lv = { largura: e.camera?.largura ?? e.info?.largura ?? 1920, altura: e.camera?.altura ?? e.info?.altura ?? 1080 };
  const kx = iw / lv.largura, ky = ih / lv.altura;
  const L0 = P?.L0 ?? c.trechos[0].de;
  const agora = vivoOk && Math.abs(viv.currentTime - L0) < 600 ? viv.currentTime : L0 + t * TURBO_RITMO;
  const z = P?.zoom, kz = z ? Math.min(1, Math.max(0, (agora - z.de + 0.05) / 0.12)) * (agora < z.ate + 0.5 ? 1 : Math.max(0, 1 - (agora - z.ate - 0.5) / 0.3)) : 0;
  const naTela = [], cursores = [], caixas = [];
  const v1 = ev.filter((x) => x.faixa === 2 && !x.chave);
  const nR = geo?.regioes.length ?? 0, fimExtrai = 0.5 + nR * 0.6 + 0.1;
  const F = { x: S.x + 6, w: S.w - 12 }; F.h = F.w * (lv.altura / lv.largura); F.y = S.y + S.h * 0.5 - F.h / 2;
  const montando = t < TURBO_MONT;
  ctx.save(); rr(ctx, S.x, S.y, S.w, S.h, vertical ? 22 : 8); ctx.clip();
  ctx.fillStyle = "#000"; ctx.fillRect(S.x, S.y, S.w, S.h);
  ctx.save();
  if (kz) { const sc = 1 + 0.07 * easeIO(kz); ctx.translate(S.x + S.w / 2, S.y + S.h * 0.4); ctx.scale(sc, sc); ctx.translate(-(S.x + S.w / 2), -(S.y + S.h * 0.4)); }
  const desenharRegiao = (r, b) => {
    if (r.fonte === "sat") return satisfatorioFalso(ctx, b, t);
    if (!img || !r.src) return;
    const sr = { x: r.src.x * kx, y: r.src.y * ky, w: r.src.w * kx, h: r.src.h * ky };
    if (r.modo === "borrado") { ctx.save(); ctx.filter = "blur(8px) brightness(.72)"; cobrirImg(ctx, img, sr.x, sr.y, sr.w, sr.h, b); ctx.restore(); }
    else if (r.modo === "conter") { const s2 = Math.min(b.w / sr.w, b.h / sr.h); ctx.drawImage(img, sr.x, sr.y, sr.w, sr.h, b.x + (b.w - sr.w * s2) / 2, b.y + (b.h - sr.h * s2) * (r.alinhar ?? 0.5), sr.w * s2, sr.h * s2); }
    else ctx.drawImage(img, sr.x, sr.y, sr.w, sr.h, b.x, b.y, b.w, b.h);
    if (r.borda) { ctx.strokeStyle = r.borda; ctx.lineWidth = 3; ctx.strokeRect(b.x, b.y, b.w, b.h); }
  };
  const movendo = [];
  if (geo) geo.regioes.forEach((r, i) => {
    const t0 = 0.5 + i * 0.6;
    if (t < t0) return;
    const dst = { x: S.x + r.dst.x * kg, y: S.y + r.dst.y * kg, w: r.dst.w * kg, h: r.dst.h * kg };
    const naLive = r.src ? { x: F.x + (r.src.x / lv.largura) * F.w, y: F.y + (r.src.y / lv.altura) * F.h, w: (r.src.w / lv.largura) * F.w, h: (r.src.h / lv.altura) * F.h } : { x: dst.x, y: S.y + S.h, w: dst.w, h: dst.h };
    const k = easeIO((t - t0 - 0.2) / 0.5), b = lerpR(naLive, dst, k);
    if (k >= 1) desenharRegiao(r, b); else movendo.push({ r, b, i, t0, naLive });
  });
  // o corte completo por cima, até a IA tirar tudo dele
  if (img && t < fimExtrai + 0.35) {
    ctx.globalAlpha = t < fimExtrai ? 1 : 1 - (t - fimExtrai) / 0.35;
    ctx.fillStyle = "#000"; ctx.fillRect(F.x - 3, F.y - 3, F.w + 6, F.h + 6);
    ctx.drawImage(img, 0, 0, iw, ih, F.x, F.y, F.w, F.h);
    ctx.globalAlpha = 1;
    if (t < fimExtrai) pilulaS(ctx, S.x + S.w / 2, F.y - 34, "o corte completo", "#ffffff", 13);
  }
  for (const { r, b, i, t0, naLive } of movendo) {
    const cor = TURBO_AGENTES[i % 2 ? 6 : 1][1], nome = r.fonte === "sat" ? "satisfatório" : r.modo === "borrado" ? "fundo" : i === 0 ? "câmera" : "jogo";
    // primeiro a seleção no corte completo, depois o pedaço vai para o lugar dele
    if (t - t0 < 0.2) caixas.push({ ...naLive, cor, nome });
    else { desenharRegiao(r, b); caixas.push({ ...b, cor, nome }); }
    const ponta = t - t0 < 0.2 ? naLive : b;
    cursores.push([Math.min(S.x + S.w - 8, ponta.x + ponta.w - 4), Math.min(S.y + S.h - 8, ponta.y + ponta.h - 4), cor, TURBO_AGENTES[i % 2 ? 6 : 1][0]]);
    const alvoEv = v1[i % Math.max(1, v1.length)];
    if (alvoEv) naTela.push({ x: alvoEv, p: { x: Math.min(S.x + S.w, b.x + b.w), y: Math.min(S.y + S.h - 10, b.y + b.h / 2) }, cor, u: 0.3 });
  }
  // headline: o escritor arrasta uma vez até o lugar e digita
  const hlEv = ev.find((x) => x.faixa === 1);
  if (geo && hlEv && t >= hlEv.t - 0.4) {
    const k0 = easeIO((t - (hlEv.t - 0.4)) / 0.4);
    const tam = S.w * 0.085, hy = S.y + geo.headline.y * kg + (geo.headline.an === 2 ? -tam : geo.headline.an === 8 ? tam : 0), hx = lerp(S.x + S.w * 1.2, S.x + S.w / 2, k0);
    const n = Math.max(1, Math.min(hlEv.rot.length, Math.floor((t - hlEv.t + 0.4) / 0.03)));
    ctx.font = `${Math.round(tam)}px Anton, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const linhas = linhasDe(ctx, hlEv.rot.slice(0, n), S.w - 30), alt = tam * 1.15;
    linhas.forEach((l, j) => { const w = ctx.measureText(l).width, y = hy + (j - (linhas.length - 1) / 2) * alt; ctx.fillStyle = "#F5A524"; ctx.fillRect(hx - w / 2 - 8, y - tam * 0.6, w + 16, tam * 1.2); ctx.fillStyle = "#fff"; ctx.fillText(l, hx, y); });
    if (t < hlEv.t + 0.5) {
      const larg = Math.max(...linhas.map((l) => ctx.measureText(l).width)) + 16, altT = alt * linhas.length, cor = TURBO_AGENTES[2][1];
      caixas.push({ x: hx - larg / 2, y: hy - altT / 2, w: larg, h: altT, cor, nome: "headline" });
      cursores.push([hx + larg / 2 - 4, hy + altT / 2 - 4, cor, TURBO_AGENTES[2][0]]);
      naTela.push({ x: hlEv, p: { x: hx + larg / 2, y: hy }, cor, u: 0.3 });
    }
  }
  // legenda: a palavra que ele está falando agora (de duas em duas), entrando na hora
  const pal = (d?.pal ?? []).filter((w) => w.t.trim());
  const j = pal.findLastIndex((w) => w.de <= agora);
  if (geo && montando && j >= 0 && agora <= pal[j].ate + 0.5) {
    const ini = j - (j % 2), grupo = pal.slice(ini, j + 1), w = pal[j];
    const kp = Math.min(1, (agora - w.de) / 0.1), tam = S.w * 0.11 * lerp(1.25, 1, ease(kp)), ly = S.y + geo.legenda.posicao * S.h;
    const txt = grupo.map((x) => x.t.toUpperCase()).join(" ");
    ctx.font = `${Math.round(tam)}px Anton, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = tam * 0.16; ctx.strokeStyle = "#000"; ctx.lineJoin = "round"; ctx.strokeText(txt, S.x + S.w / 2, ly);
    ctx.fillStyle = "#FFD400"; ctx.fillText(txt, S.x + S.w / 2, ly);
    if (agora - w.de < 0.3) {
      const larg = ctx.measureText(txt).width, cor = TURBO_AGENTES[3][1];
      cursores.push([S.x + S.w / 2 + larg / 2, ly + tam * 0.35, cor, TURBO_AGENTES[3][0]]);
      const evp = ev.find((x) => x.faixa === 3 && x.rot === w.t.toUpperCase() && Math.abs(x.t - (w.de - L0) / TURBO_RITMO) < 0.05);
      if (evp) naTela.push({ x: evp, p: { x: S.x + S.w / 2 + larg / 2, y: ly }, cor, u: 0.3 });
    }
  }
  // o zoom-soco, uma vez, na palavra forte
  if (z && kz > 0 && agora - z.de < 0.7 && montando) {
    pilulaS(ctx, S.x + S.w / 2, S.y + S.h * 0.08, `ZOOM em "${z.t.toUpperCase()}"`, "#ffd400", 14);
    cursores.push([S.x + S.w * 0.78, S.y + S.h * 0.3, TURBO_AGENTES[0][1], TURBO_AGENTES[0][0]]);
  }
  ctx.restore();
  // montagem pronta: o vídeo final toca na telinha (ou espera o render em alta)
  if (!montando) {
    if (c.pronto && cena.tocou && fin && fin.readyState >= 2 && fin.videoWidth && fin.src.includes(`id=${encodeURIComponent(c.id)}&`) && fin.currentTime > 0.03) { ctx.globalAlpha = ease((t - cena.tocou) / 0.25); cobrirImg(ctx, fin, 0, 0, fin.videoWidth, fin.videoHeight, S); ctx.globalAlpha = 1; }
    else if (!c.pronto) {
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(S.x, S.y, S.w, S.h);
      ctx.strokeStyle = "#3bff6b"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(S.x + S.w / 2, S.y + S.h / 2, 30, t * 5, t * 5 + 4.2); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "700 16px Barlow, sans-serif"; ctx.textAlign = "center"; ctx.fillText("montando em alta…", S.x + S.w / 2, S.y + S.h / 2 + 56);
    }
  }
  for (const b of caixas) {
    ctx.strokeStyle = b.cor; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.strokeRect(b.x, b.y, b.w, b.h); ctx.setLineDash([]);
    ctx.fillStyle = "#fff"; for (const [px, py] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) { ctx.fillRect(px - 4, py - 4, 8, 8); ctx.strokeRect(px - 4, py - 4, 8, 8); }
    if (b.nome) { ctx.font = "700 11px Barlow, sans-serif"; const w = ctx.measureText(b.nome).width + 10; ctx.fillStyle = b.cor; ctx.fillRect(b.x, Math.max(S.y, b.y - 17), w, 15); ctx.fillStyle = "#111"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(b.nome, b.x + 5, Math.max(S.y, b.y - 17) + 8); }
  }
  ctx.restore();
  for (const [x, y, cor, nome] of cursores) cursorSeta(ctx, x, y, cor, nome);
  const ultimo = ev.filter((x) => t >= x.t).at(-1);
  // a timeline
  const TL = { x: 470, y: 150, w: 780, h: 470 }, AX = TL.x + 96, AW = TL.w - 108, FH = (TL.h - 20) / TURBO_FAIXAS.length;
  ctx.fillStyle = "#0a0a0d"; rr(ctx, TL.x - 10, TL.y - 52, TL.w + 20, TL.h + 62, 12); ctx.fill();
  ctx.strokeStyle = "#26262e"; ctx.lineWidth = 2; ctx.stroke();
  // régua com o tempo correndo
  ctx.fillStyle = "#16161b"; ctx.fillRect(AX, TL.y - 40, AW, 26);
  ctx.fillStyle = "#55555f"; for (let i = 0; i <= 40; i++) ctx.fillRect(AX + (i / 40) * AW, TL.y - 40 + (i % 5 ? 18 : 8), 1, i % 5 ? 8 : 18);
  TURBO_FAIXAS.forEach(([nome], i) => {
    const y = TL.y + 6 + i * FH;
    ctx.fillStyle = i % 2 ? "#101014" : "#0d0d11"; ctx.fillRect(AX, y, AW, FH - 4);
    ctx.fillStyle = "#8a8a94"; ctx.font = "700 12px Barlow, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(nome, TL.x + 6, y + FH / 2 - 2);
  });
  const bloco = (x) => { const y = TL.y + 6 + x.faixa * FH + 3; return { x: AX + x.x * AW, y, w: Math.max(6, x.w * AW), h: FH - 10 }; };
  // pedaços já no lugar
  for (const x of ev) {
    if (t < x.t) continue;
    const b = bloco(x), pop = 1 + 0.25 * (1 - ease((t - x.t) / 0.15)), cor = TURBO_FAIXAS[x.faixa][1];
    if (x.chave) { ctx.save(); ctx.translate(b.x, b.y + b.h / 2); ctx.rotate(Math.PI / 4); ctx.fillStyle = "#ffd400"; const s = 7 * pop; ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore(); continue; }
    ctx.save(); ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.scale(pop, pop);
    ctx.fillStyle = cor; rr(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 4); ctx.fill();
    if (x.onda) { ctx.fillStyle = "rgba(0,0,0,.35)"; for (let k = 0; k < b.w - 4; k += 3) { const a = (Math.abs(Math.sin(k * 0.31 + x.x * 40)) * 0.7 + 0.15) * (b.h - 8); ctx.fillRect(-b.w / 2 + 2 + k, -a / 2, 2, a); } }
    if (x.rot && b.w > 26) { ctx.fillStyle = "#fff"; ctx.font = "700 11px Barlow, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(cortar(ctx, x.rot, b.w - 8), -b.w / 2 + 4, 0); }
    ctx.restore();
    if (t - x.t < 0.1) { ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - (t - x.t) / 0.1)})`; ctx.fillRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4); }
    // a lâmina cortando a faixa de vídeo
    if (x.corte && t - x.t < 0.2) { ctx.fillStyle = "#fff"; ctx.fillRect(b.x - 2, TL.y - 14, 3, TL.h + 10); ctx.font = "22px sans-serif"; ctx.textAlign = "center"; ctx.fillText("✂", b.x, TL.y - 22); }
  }
  // agulha correndo a timeline várias vezes, com rastro
  const fimTl = TURBO_MONT, durC = P?.dur ?? 1;
  const kp = Math.min(1, Math.max(0, !montando && cena.tocou && fin?.duration ? fin.currentTime / fin.duration : (agora - L0) / durC)), px = AX + kp * AW;
  const g = ctx.createLinearGradient(px - 120, 0, px, 0); g.addColorStop(0, "rgba(59,255,107,0)"); g.addColorStop(1, "rgba(59,255,107,.25)");
  ctx.fillStyle = g; ctx.fillRect(Math.max(AX, px - 120), TL.y - 40, Math.min(120, px - AX), TL.h + 34);
  ctx.fillStyle = "#3bff6b"; ctx.fillRect(px - 1.5, TL.y - 44, 3, TL.h + 40);
  // cursores dos agentes: cada um vai buscar o pedaço no celular e solta no lugar dele
  const origem = (x) => ({ x: S.x + S.w - 10, y: S.y + 40 + ((x.faixa * 83 + x.x * 400) % (S.h - 80)) });
  const setas = [];
  TURBO_AGENTES.forEach(([nome, cor], k) => {
    const meus = ev.filter((x) => x.ag === k && !x.chave);
    if (!meus.length) return;
    let pos = null, levando = null;
    for (let i = 0; i < meus.length; i++) {
      const x = meus[i], a = x.t - 0.17, b = bloco(x), dst = { x: b.x + Math.min(b.w / 2, 30), y: b.y + b.h / 2 }, o = origem(x);
      if (t < a) { const ant = meus[i - 1]; if (!ant) pos = { x: lerp(SW + 40, o.x, ease((t - (a - 0.3)) / 0.3)), y: o.y }; else { const bp = bloco(ant), da = { x: bp.x + Math.min(bp.w / 2, 30), y: bp.y + bp.h / 2 }, kk = easeIO((t - ant.t) / Math.max(0.01, a - ant.t)); pos = { x: lerp(da.x, o.x, kk), y: lerp(da.y, o.y, kk) }; } break; }
      if (t < x.t) { const kk = easeIO((t - a) / 0.17); pos = { x: lerp(o.x, dst.x, kk), y: lerp(o.y, dst.y, kk) }; levando = { x, kk, b, o }; setas.push([o, pos, cor]); break; }
      pos = dst;
    }
    if (!pos) return;
    if (levando) { const { b } = levando; ctx.globalAlpha = 0.85; ctx.fillStyle = TURBO_FAIXAS[levando.x.faixa][1]; rr(ctx, pos.x - Math.min(b.w, 90) / 2, pos.y - b.h / 2, Math.min(b.w, 90), b.h, 4); ctx.fill(); ctx.globalAlpha = 1; }
    cursorSeta(ctx, pos.x, pos.y, cor, nome);
  });
  for (const [o, p, cor] of setas) setaViva(ctx, o.x, o.y, p.x, p.y, cor, t * 3, 0.2);
  // setinhas ligando cada peça da timeline ao lugar dela na telinha, enquanto ela é ajeitada
  for (const { x, p, cor, u } of naTela) { if (u < 0 || u > 0.7 || t < x.t) continue; const b = bloco(x); setaViva(ctx, b.x + Math.min(b.w / 2, 20), b.y + b.h / 2, p.x + 6, p.y, cor, t * 3 + x.x * 5, 0.25); }
  // placar no alto: vídeo, edições feitas, velocidade
  const feitas = ev.filter((x) => t >= x.t).length;
  ctx.fillStyle = "#f2f2f2"; ctx.font = "26px Silkscreen, monospace"; ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillText(`${vertical ? "VÍDEO" : "LONGO"} ${idx + 1} DE ${mesmos.length}`, 470, 26);
  ctx.fillStyle = "#9a9aa3"; ctx.font = "16px Barlow, sans-serif"; ctx.fillText(cortar(ctx, c.titulo ?? "", 380), 470, 60);
  const pulso = ultimo && t - ultimo.t < 0.08 ? 1.18 : 1;
  ctx.save(); ctx.translate(1250, 44); ctx.scale(pulso, pulso); ctx.textAlign = "right"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#3bff6b"; ctx.font = "44px Silkscreen, monospace"; ctx.fillText(String(feitas), 0, 0); ctx.restore();
  ctx.fillStyle = "#6c6c74"; ctx.font = "700 13px Barlow, sans-serif"; ctx.textAlign = "right"; ctx.textBaseline = "top"; ctx.fillText("EDIÇÕES", 1250, 72);
  pilulaS(ctx, 1010, 30, `⚡ ${(t < fimTl ? t : fimTl).toFixed(1)} s`, "#ffd400", 18);
  // fim: render relâmpago e carimbo
  if (t >= fimTl) {
    const kr = ease((t - fimTl) / 0.4);
    ctx.fillStyle = "#1c1c22"; ctx.fillRect(AX, TL.y + TL.h - 6, AW, 10); ctx.fillStyle = "#3bff6b"; ctx.fillRect(AX, TL.y + TL.h - 6, AW * kr, 10);
    if (kr >= 1) pilulaS(ctx, S.x + S.w / 2, S.y - 6 + Math.sin(t * 9) * 3, "✓ PRONTO", "#3bff6b", 22);
  }
  ctx.restore();
  // entra com um flash curto
  if (t < 0.1) { ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - t / 0.1)})`; ctx.fillRect(0, 0, SW, SH); }
  // depois da montagem: dá play no vídeo pronto (até 10 s; o longo, 12 s) e vai para o próximo
  if (!montando && c.pronto) {
    if (!cena.tocou) { cena.tocou = t; tocarFinal(c); }
    if (t - cena.tocou > (c.tipo === "longo" ? 12 : 10) || fin?.ended) SHOW.fimPedido = true;
  }
}
function tocarFinal(c) {
  const v = SHOW.final;
  if (!v) return;
  v.src = urlLive(`/video?id=${encodeURIComponent(c.id)}&v=${c.versao}`);
  v.muted = !SHOW.som; v.currentTime = 0;
  v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
}

// ---------- cena: tudo pronto
function cenaPronto(ctx, t, e) {
  fundo(ctx, t);
  const prontos = e.cortes.filter((c) => c.pronto);
  if (!prontos.length) {
    ninjaShow(ctx, 520, 250, 14, "acena", t);
    balao(ctx, 760, 270, "Me dá uma live!", "cole o link ou solte o vídeo e clique em Gerar cortes");
    return;
  }
  ctx.fillStyle = "#3bff6b"; ctx.font = "34px Silkscreen, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "top";
  ctx.fillText(`✓ ${prontos.length} VÍDEO${prontos.length > 1 ? "S" : ""} PRONTO${prontos.length > 1 ? "S" : ""}`, SW / 2, 30);
  const n = Math.min(prontos.length, 8), w = 128, h = 228, gx = (SW - n * w - (n - 1) * 18) / 2;
  prontos.slice(0, 8).forEach((c, i) => {
    const img = imagem(urlLive(`/img?id=${encodeURIComponent(c.id)}&v=${c.versao}`)), ki = ease((t - i * 0.12) / 0.5);
    const r = { x: gx + i * (w + 18), y: lerp(140, 110, ki), w, h: c.tipo === "longo" ? w * 9 / 16 : h };
    ctx.globalAlpha = ki;
    ctx.fillStyle = "#000"; rr(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 12); ctx.fill();
    if (img) cobrirImg(ctx, img, 0, 0, img.naturalWidth, img.naturalHeight, r);
    ctx.globalAlpha = 1;
  });
  for (let i = 0; i < 40; i++) { ctx.fillStyle = ["#F5A524", "#FFE14D", "#3B8CFF", "#3CB043", "#FF4F8B"][i % 5]; ctx.fillRect((i * 97 + 31) % SW, (t * 120 + i * 53) % SH, 6, 6); }
  ninjaShow(ctx, 520, 420, 11, "comemora", t);
  balao(ctx, 700, 450, "Tudo pronto!", "veja e mude cada vídeo na galeria aqui embaixo");
}

// ---------- controle: que cena passa agora
function atualizarShow(e) {
  if (!$("#cShow")) return;
  if (SHOW.live !== e.nome) { Object.assign(SHOW, { live: e.nome, fila: [], cena: null, cortou: false }); SHOW.dados.clear(); }
  // trocou a live (ou a live do link chegou de novo): a TV, as imagens e a onda são as dela, nunca as da live anterior
  const chave = `${e.nome}|${e.fonte?.arquivo ?? ""}|${e.fonte?.mb ?? ""}`;
  if (SHOW.chave !== chave) {
    SHOW.chave = chave; SHOW.ver = encodeURIComponent(chave); SHOW.dados.clear();
    if (SHOW.vivo) { SHOW.vivo.pause(); SHOW.vivo.removeAttribute("src"); SHOW.vivo.load(); }
    EST.energia = null; EST.visto.clear();
  }
  const j = e.job, rodando = !!j?.rodando, analise = rodando && ["baixar", "analisar", "camera", "escolher"].includes(j.etapa);
  SHOW.e = e;
  // a live passando rápido na TV do ninja
  const v = SHOW.vivo;
  if (v && e.fonte && !v.getAttribute("src")) { v.src = urlLive(`/fonte?v=${SHOW.ver}`); v.addEventListener("loadedmetadata", () => { v.currentTime = Math.min(TV_LINK.tempo || 0, Math.max(0, v.duration - 2)); v.playbackRate = 1; v.muted = !SHOW.som; v.play().catch(() => {}); }, { once: true }); }
  if (analise) {
    if (SHOW.cena?.tipo !== "analisar") { SHOW.fila = []; trocarCena({ tipo: "analisar" }); SHOW.cortou = false; }
  } else if (rodando && e.cortes.length && !SHOW.cortou && (j.etapa === "montar")) {
    // a IA acabou de escolher: corta a live e monta cada vídeo, um por um
    SHOW.cortou = true;
    SHOW.fila = filaDoShow(e);
    proximaCena();
  } else if (SHOW.cena?.tipo === "analisar" && !analise) proximaCena();
  if (!SHOW.cena) proximaCena();
  if (!SHOW.raf) SHOW.raf = requestAnimationFrame(quadroShow);
  $("#cShowProx").hidden = !["cortar", "turbo", "montar"].includes(SHOW.cena?.tipo);
  desenharVideosDoEstudio();
}
function trocarCena(c) {
  if (c.tipo !== "analisar" && SHOW.vivo) SHOW.vivo.muted = true;
  SHOW.cena = c; SHOW.t0 = performance.now() / 1000; SHOW.fimPedido = false;
  if (SHOW.final && c.tipo !== "montar") SHOW.final.pause();
  if (c.tipo === "montar" || c.tipo === "turbo") {
    const corte = SHOW.e?.cortes.find((x) => x.id === c.id);
    if (corte) dadosDoShow(corte).then((d) => {
      if (SHOW.cena !== c) return;
      c.dados = d;
      // a montagem começa quando os dados chegam (senão a primeira parte passa com a tela vazia)
      if (c.tipo === "turbo") { SHOW.t0 = performance.now() / 1000; const v = SHOW.vivo; try { if (v?.getAttribute("src")) { v.currentTime = corte.trechos[0].de; v.play().catch(() => {}); } } catch { /* ainda carregando */ } }
    }).catch(() => (SHOW.fimPedido = true));
    // no turbo o vídeo pronto já toca no celular, do começo
    // a live tocando dentro das camadas, no momento do corte
    const v = SHOW.vivo;
    if (corte && c.tipo === "turbo" && v?.getAttribute("src")) { try { v.currentTime = corte.trechos[0].de; v.playbackRate = TURBO_RITMO; v.play().catch(() => {}); } catch { /* ainda carregando */ } }
  }
  if (c.tipo === "cortar") { imagem(urlLive(`/tira?v=${SHOW.ver}`)); for (const k of cortesDoShow(SHOW.e)) imagem(urlLive(`/quadro?t=${(k.trechos[0].de + Math.min(1.5, (k.trechos.at(-1).ate - k.trechos[0].de) / 3)).toFixed(1)}&v=${SHOW.ver}`)); }
  const p = $("#cShowProx"); if (p) p.hidden = !["cortar", "turbo", "montar"].includes(c.tipo);
  desenharVideosDoEstudio();
}
function proximaCena() {
  const n = SHOW.fila.shift();
  if (n) return trocarCena(n);
  const e = SHOW.e;
  trocarCena({ tipo: e?.job?.rodando && ["baixar", "analisar", "camera", "escolher"].includes(e.job.etapa) ? "analisar" : "pronto" });
}
function quadroShow() {
  SHOW.raf = 0;
  const cv = $("#cShow");
  if (!cv || !SHOW.e || $("#abaCortes").hidden) { if (SHOW.e) tvDoLink(SHOW.e, false); return; }
  const ctx = cv.getContext("2d"), t = performance.now() / 1000 - SHOW.t0, e = SHOW.e, c = SHOW.cena;
  ctx.save();
  try {
    if (c.tipo !== "analisar" || e.fonte) tvDoLink(e, false);
    if (c.tipo === "analisar") cenaAnalisar(ctx, t, e);
    else if (c.tipo === "cortar") { cenaCortar(ctx, t, e); if (t > duracaoCortar(e)) SHOW.fimPedido = true; }
    else if (c.tipo === "montar") cenaMontar(ctx, t, e, c);
    else if (c.tipo === "turbo") cenaTurbo(ctx, t, e, c);
    else cenaPronto(ctx, t, e);
  } catch (er) { console.error(er); SHOW.fimPedido = true; }
  ctx.restore();
  if (SHOW.fimPedido) proximaCena();
  SHOW.raf = requestAnimationFrame(quadroShow);
}
// botões: ver o show de novo, ver a montagem de um vídeo, pular, som
/** Cortar a live, o turbo de todos os vídeos (timeline voando, corte seco de um para o outro) e a montagem de cada um. */
const filaDoShow = (e) => [{ tipo: "cortar" }, ...e.cortes.map((c) => ({ tipo: "turbo", id: c.id }))];
function verShow() { const e = SHOW.e ?? cEstado; if (!e?.cortes.length) return avisar("Ainda não tem vídeos: gere os cortes primeiro."); SHOW.fila = filaDoShow(e); proximaCena(); $("#cShow").scrollIntoView({ behavior: "smooth", block: "center" }); }
function verMontagem(id) { SHOW.fila = [{ tipo: "turbo", id }]; proximaCena(); $("#cShow").scrollIntoView({ behavior: "smooth", block: "center" }); }
/** O vídeo que o estúdio está mostrando (o da cena atual, ou o último escolhido, ou o primeiro). */
const videoDoEstudio = () => (["turbo", "montar"].includes(SHOW.cena?.tipo) ? SHOW.cena.id : SHOW.escolhido) ?? SHOW.e?.cortes[0]?.id;
/** Os botões dos vídeos embaixo do show: clicar mostra a montagem daquele vídeo; o atual fica aceso. */
function desenharVideosDoEstudio() {
  const el = $("#cShowVideos"), e = SHOW.e;
  if (!el || !e) return;
  const atual = videoDoEstudio();
  const sig = `${e.cortes.map((c) => `${c.id}:${c.pronto ? 1 : 0}`).join(",")}|${atual}`;
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  let nv = 0, nl = 0;
  el.innerHTML = e.cortes.map((c) => `<button type="button" class="chip-video ${c.id === atual ? "atual" : ""}" data-id="${esc(c.id)}" title="${esc(c.titulo ?? "")}">${c.tipo === "longo" ? `Longo ${++nl}` : `Vídeo ${++nv}`}${c.pronto ? "" : " ⏳"}</button>`).join("");
}
/** Editar: o editor completo abre logo embaixo do show, já com o vídeo que está na tela. */
function editarDoEstudio() {
  const id = videoDoEstudio();
  if (!id) return avisar("Ainda não tem vídeos: gere os cortes primeiro.");
  const ed = $("#cEditor"), show = $("#cShow")?.closest(".show");
  if (ed && show && show.nextElementSibling !== ed) show.after(ed);
  abrirEditor(id).then(() => ed?.scrollIntoView({ behavior: "smooth", block: "start" }));
}
/**
 * Tela cheia que funciona sempre: o próprio AINCRAD estica o elemento na janela inteira (classe .tela-cheia) e ainda
 * pede a tela cheia de verdade ao navegador (se ele deixar, some até a barra do navegador). Esc ou o botão de novo saem.
 */
function telaCheia(el, botao) {
  if (!el) return;
  const sair = () => { el.classList.remove("tela-cheia"); document.body.classList.remove("com-tela-cheia"); if (botao) botao.innerHTML = `${ico("cheia")}Tela cheia`; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  if (el.classList.contains("tela-cheia")) return sair();
  el.classList.add("tela-cheia"); document.body.classList.add("com-tela-cheia");
  if (botao) botao.innerHTML = `${ico("sair")}Sair da tela cheia`;
  document.documentElement.requestFullscreen?.().catch(() => { /* o navegador não deixou: fica a tela cheia da janela */ });
  const esc = (ev) => { if (ev.key === "Escape") { sair(); document.removeEventListener("keydown", esc); } };
  document.addEventListener("keydown", esc);
  document.addEventListener("fullscreenchange", function fim() { if (!document.fullscreenElement && el.classList.contains("tela-cheia")) { sair(); } document.removeEventListener("fullscreenchange", fim); }, { once: false });
}
function showHTML() {
  return `<div class="show"><canvas id="cShow" width="${SW}" height="${SH}"></canvas>
    <video id="cShowVivo" class="pr-oculto" muted playsinline preload="metadata"></video><video id="cShowFinal" class="pr-oculto" playsinline preload="auto"></video>
    <div class="show-ctl"><button class="b" type="button" id="cShowVer">${ico("tocar")}Ver o show</button><button class="b cinza" type="button" id="cShowProx" hidden>${ico("proximo")}Próximo</button><button class="b cinza" type="button" id="cShowSom">${ico("mudo")}Som</button><button class="b cinza" type="button" id="cShowCheia">${ico("cheia")}Tela cheia</button><span style="flex:1"></span><button class="b" type="button" id="cShowEditar">${ico("editar")}Editar este vídeo</button></div>
    <div class="show-videos" id="cShowVideos"></div></div>`;
}
function ligarShow() {
  SHOW.vivo = $("#cShowVivo"); SHOW.final = $("#cShowFinal");
  SHOW.vivo.addEventListener("ended", () => { SHOW.vivo.currentTime = 0; SHOW.vivo.play().catch(() => {}); });
  $("#cShowVer").onclick = verShow;
  $("#cShowProx").onclick = () => { SHOW.fimPedido = true; };
  $("#cShowCheia").onclick = () => telaCheia($("#cShow").closest(".show"), $("#cShowCheia"));
  $("#cShowEditar").onclick = editarDoEstudio;
  $("#cShowVideos").onclick = (ev) => { const b = ev.target.closest("[data-id]"); if (!b) return; SHOW.escolhido = b.dataset.id; verMontagem(b.dataset.id); desenharVideosDoEstudio(); };
  $("#cShowSom").onclick = (ev) => { SHOW.som = !SHOW.som; ev.currentTarget.innerHTML = `${ico(SHOW.som ? "som" : "mudo")}Som`; if (SHOW.final) SHOW.final.muted = !SHOW.som; if (SHOW.vivo && SHOW.cena?.tipo === "analisar") SHOW.vivo.muted = !SHOW.som; if (TV_LINK.tipo === "yt") ytComando(SHOW.som ? "unMute" : "mute"); };
  SHOW.live = null;
}
