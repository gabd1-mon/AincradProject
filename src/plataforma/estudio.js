// Ícones de linha do AINCRAD (um conjunto só: traço de 1,75, cantos redondos, cor do texto). ico("tocar") → <svg>.
const ICONES = {
  tocar: '<path d="M7 4.5v15l12-7.5z"/>', pausar: '<path d="M8 5v14M16 5v14"/>', inicio: '<path d="M6 5v14M19 5l-10 7 10 7z"/>', fim: '<path d="M18 5v14M5 5l10 7-10 7z"/>',
  dividir: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.6 7.6 20 18M8.6 16.4 20 6"/>', duplicar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  apagar: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>', mais: '<path d="M12 5v14M5 12h14"/>',
  midia: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>', audio: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  texto: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', legenda: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 11h4M7 15h7M14 11h3M16 15h1"/>',
  ia: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  cheia: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', sair: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>', desfazer: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  refazer: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>', fechar: '<path d="M6 6l12 12M18 6 6 18"/>', exportar: '<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>', zoom: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', camadas: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  som: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>', mudo: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/>',
  proximo: '<path d="M5 5l10 7-10 7zM19 5v14"/>', estudio: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', novo: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  videos: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  postar: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>', recursos: '<path d="M4 6h16M4 12h16M4 18h10"/>', mostrar: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
const ico = (n, cls = "ico") => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[n] ?? ""}</svg>`;

// Estúdio da aba Cortes: a edição acontecendo na tela. Agentes com ✓ à esquerda, palco com a câmera achada (seta
// apontando) e, embaixo, a live inteira como uma linha do tempo: a onda de empolgação, uma linha verde varrendo enquanto
// a IA analisa, setas apontando os picos e os cortes caindo nas faixas com etiquetas amarelas. Lê o estado da live
// (cEstado) a cada atualização; a animação roda sozinha num requestAnimationFrame.
const EST = { energia: null, live: null, visto: new Map(), raf: 0, desde: 0, alvo: null };

const AGENTES = [
  { id: "live", nome: "Agente de download", faz: "baixando a live", job: ["baixar"] },
  { id: "transcricao", nome: "Agente de transcrição", faz: "ouvindo e transcrevendo", job: ["analisar"] },
  { id: "energia", nome: "Agente de empolgação", faz: "medindo os picos da voz", job: ["analisar"] },
  { id: "camera", nome: "Agente de câmera", faz: "procurando o streamer", job: ["camera"] },
  { id: "momentos", nome: "Agente diretor (IA)", faz: "escolhendo os melhores momentos", job: ["escolher"] },
  { id: "videos", nome: "Agente de montagem", faz: "montando os vídeos", job: ["montar", "ajustar"] },
];

function estudioHTML() {
  return `<section id="cAndamento" class="largo est"><h2>Estúdio <small class="suave" id="cEstTempo"></small></h2>
    ${showHTML()}
    <details class="est-detalhe"><summary class="suave">Detalhes: os agentes e a câmera achada</summary><div class="est-grade"><div class="est-agentes" id="cEtapas"></div>
      <div class="est-palco"><div class="est-quadro"><img id="cEstImg" alt=""><div class="est-caixa" id="cEstCaixa" hidden><span>câmera do streamer</span></div></div><span class="est-tag" id="cEstTag"></span></div></div></details>
    <canvas id="cEstLinha"></canvas>
    <div class="est-rodape"><div class="acoes" id="cAcoesJob" style="margin:0"></div><span class="est-selo" id="cEstSelo" hidden></span></div>
    <details><summary class="suave">Ver o log</summary><pre id="cLog"></pre></details></section>`;
}

/** Última linha que diz algo do log (sem os comandos). */
const linhaDoLog = (log) => (log ?? "").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("$") && !l.startsWith("■")).pop() ?? "";

function atualizarEstudio(e) {
  const j = e.job, rodando = !!j?.rodando;
  if (EST.live !== e.nome) { EST.live = e.nome; EST.energia = null; EST.visto.clear(); }
  const pronto = Object.fromEntries(e.etapas.map((x) => [x.id, x.pronto]));
  const agora = rodando ? AGENTES.find((a) => a.job.includes(j.etapa) && !pronto[a.id]) ?? AGENTES.find((a) => a.job.includes(j.etapa)) : null;
  const linha = rodando ? linhaDoLog(j.log) : "";
  const feitos = e.cortes.filter((c) => c.pronto).length;
  const resumo = { live: e.fonte ? `${e.fonte.mb} MB${e.info ? ` · ${Math.round(e.info.duracao / 60)} min` : ""}` : "", momentos: e.cortes.length ? `${e.cortes.length} vídeo(s) escolhidos` : "", videos: e.cortes.length ? `${feitos} de ${e.cortes.length} prontos` : "", camera: e.camera ? (e.camera.tipo === "nenhuma" ? "sem câmera" : e.camera.manual ? "marcada por você" : `achada (${Math.round(e.camera.confianca * 100)}%)`) : "" };
  $("#cEtapas").innerHTML = AGENTES.map((a) => {
    const ativo = agora?.id === a.id, ok = pronto[a.id] && !ativo;
    return `<div class="est-ag ${ok ? "ok" : ativo ? "ativo" : ""}"><i>${ok ? "✓" : ativo ? "" : "○"}</i><div><b>${a.nome}</b><small>${esc(ativo ? linha || `${a.faz}…` : ok ? resumo[a.id] || "pronto" : "esperando")}</small></div></div>`;
  }).join("");
  // palco: o vídeo que acabou de ficar pronto, senão o quadro da câmera com a seta, senão a live escura
  const img = $("#cEstImg"), caixa = $("#cEstCaixa");
  const ultimo = [...e.cortes].filter((c) => c.pronto).sort((a, b) => b.versao - a.versao)[0];
  const mostrarCorte = ultimo && (agora?.id === "videos" || !rodando);
  const src = mostrarCorte ? urlLive(`/img?id=${encodeURIComponent(ultimo.id)}&v=${ultimo.versao}`) : e.camera ? urlLive(`/camera?v=${e.cameraVersao}`) : "";
  if ((img.getAttribute("src") ?? "") !== src) { if (src) img.src = src; else img.removeAttribute("src"); }
  img.classList.toggle("vertical", !!mostrarCorte && ultimo.tipo === "vertical");
  const cam = !mostrarCorte && e.camera?.caixa && e.camera.tipo === "canto" ? e.camera : null;
  caixa.hidden = !cam;
  if (cam) Object.assign(caixa.style, { left: `${(cam.caixa.x / cam.largura) * 100}%`, top: `${(cam.caixa.y / cam.altura) * 100}%`, width: `${(cam.caixa.w / cam.largura) * 100}%`, height: `${(cam.caixa.h / cam.altura) * 100}%` });
  $("#cEstTag").textContent = rodando ? `${agora?.faz ?? "trabalhando"}…` : mostrarCorte ? `✓ ${ultimo.titulo}` : e.fonte ? "pronto para gerar" : "esperando a live";
  $("#cEstTag").classList.toggle("rodando", rodando);
  // selo do fim, como "timeline montada por 6 agentes em 10 segundos"
  const selo = $("#cEstSelo");
  const tudo = !rodando && e.cortes.length && feitos === e.cortes.length;
  selo.hidden = !tudo;
  if (tudo) { const s = j?.inicio && j?.fim ? (j.fim - j.inicio) / 1000 : 0; selo.textContent = `✓ ${feitos} vídeo(s) montados por 6 agentes${s ? ` em ${s < 90 ? `${Math.round(s)} segundos` : `${Math.round(s / 60)} min`}` : ""}`; }
  $("#cEstTempo").textContent = rodando && j.inicio ? `· ${Math.round((Date.now() - j.inicio) / 1000)} s` : "";
  // o que a montagem está fazendo agora (para a seta da linha do tempo)
  const m = rodando && /montando \d+ de \d+: ([\w-]+)/.exec([...(j.log ?? "").matchAll(/montando \d+ de \d+: [\w-]+/g)].pop()?.[0] ?? "");
  EST.alvo = m ? m[1] : null;
  EST.estado = { e, rodando, agora: agora?.id ?? null };
  if (pronto.energia && !EST.energia) pedir(urlLive("/energia")).then((x) => { if (x && EST.live === e.nome) EST.energia = x; }).catch(() => {});
  if (!EST.raf) EST.raf = requestAnimationFrame(quadroEstudio);
  atualizarShow(e);
}

// ---------- a linha do tempo animada
function pilula(ctx, x, y, texto, cor = "#ffd400", corTexto = "#111") {
  ctx.font = "600 11px Barlow, sans-serif";
  const w = ctx.measureText(texto).width + 14, h = 18;
  const x0 = Math.max(2, Math.min(ctx.canvas.width / devicePixelRatio - w - 2, x - w / 2));
  ctx.fillStyle = cor; ctx.beginPath(); ctx.roundRect(x0, y, w, h, 9); ctx.fill();
  ctx.fillStyle = corTexto; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(texto, x0 + 7, y + h / 2 + 0.5);
  return { x0, w, h };
}
function seta(ctx, x, y0, y1, cor = "#ffd400") {
  ctx.strokeStyle = cor; ctx.fillStyle = cor; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1 - 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 5, y1 - 7); ctx.lineTo(x + 5, y1 - 7); ctx.lineTo(x, y1); ctx.closePath(); ctx.fill();
}
const ruido = (i) => 0.25 + 0.2 * Math.sin(i * 0.9) * Math.sin(i * 0.23) + 0.1 * Math.sin(i * 2.7);

function quadroEstudio(agoraMs) {
  EST.raf = 0;
  const cv = $("#cEstLinha");
  if (!cv || !EST.estado || $("#abaCortes").hidden) return;
  const { e, rodando, agora } = EST.estado;
  const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = 190;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = H * dpr; cv.style.height = `${H}px`; }
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#0a0a0c"; ctx.fillRect(0, 0, W, H);
  const ROT = 74, L = W - ROT - 10, t = agoraMs / 1000;
  const dur = e.info?.duracao || EST.energia?.dur || 1, desl = e.deslocamento || 0;
  const X = (s) => ROT + (Math.max(0, Math.min(dur, s)) / dur) * L;
  // faixas e régua
  const Y = { regua: 4, onda: 46, ondaH: 62, v: 128, l: 158 };
  ctx.font = "11px Barlow, sans-serif"; ctx.textBaseline = "middle"; ctx.textAlign = "left";
  for (const [nome, y] of [["Empolgação", Y.onda + Y.ondaH / 2], ["Verticais", Y.v + 10], ["Longos", Y.l + 10]]) { ctx.fillStyle = "#6c6c74"; ctx.fillText(nome, 8, y); }
  ctx.fillStyle = "#2a2a30";
  for (let i = 0; i <= 6; i++) { const x = ROT + (i / 6) * L; ctx.fillRect(x, 20, 1, H - 24); ctx.fillStyle = "#6c6c74"; ctx.fillText(tempoTexto((i / 6) * dur + desl), Math.min(x + 3, W - 40), 12); ctx.fillStyle = "#2a2a30"; }
  [Y.v, Y.l].forEach((y) => { ctx.fillStyle = "#141418"; ctx.fillRect(ROT, y, L, 20); });
  // parte da live pedida (o resto fica apagado)
  const pd = e.pedido;
  if (pd.trecho_de != null || pd.trecho_ate != null) {
    const a = X((pd.trecho_de ?? 0) - desl), b = X((pd.trecho_ate ?? dur + desl) - desl);
    ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(ROT, 20, a - ROT, H - 20); ctx.fillRect(b, 20, ROT + L - b, H - 20);
    ctx.strokeStyle = "#ffcf5c"; ctx.setLineDash([4, 4]); ctx.strokeRect(a, 20, b - a, H - 22); ctx.setLineDash([]);
  }
  // onda de empolgação (antes de medir: uma onda apagada; o que já foi "lido" acende)
  const varrendo = rodando && ["live", "transcricao", "energia", "camera", "momentos"].includes(agora);
  const cabeca = varrendo ? ROT + ((t * (agora === "momentos" ? 0.18 : 0.32)) % 1) * L : null;
  const barras = EST.energia?.barras, n = barras?.length ?? 160, bw = L / n;
  for (let i = 0; i < n; i++) {
    const v = barras ? barras[i] : ruido(i), x = ROT + i * bw, h = Math.max(2, v * Y.ondaH);
    const lido = !!barras && (cabeca == null || x < cabeca || agora === "momentos");
    ctx.fillStyle = barras ? (lido ? `hsl(${165 - v * 40},70%,${38 + v * 22}%)` : "#25463f") : "#24242a";
    ctx.fillRect(x, Y.onda + (Y.ondaH - h) / 2, Math.max(1, bw - 1), h);
  }
  // linha verde varrendo (a IA "lendo" a live)
  if (cabeca != null) {
    const g = ctx.createLinearGradient(cabeca - 80, 0, cabeca, 0);
    g.addColorStop(0, "rgba(59,255,107,0)"); g.addColorStop(1, "rgba(59,255,107,.22)");
    ctx.fillStyle = g; ctx.fillRect(Math.max(ROT, cabeca - 80), 20, Math.min(80, cabeca - ROT), H - 20);
    ctx.fillStyle = "#3bff6b"; ctx.fillRect(cabeca - 1, 20, 2, H - 20);
    pilula(ctx, cabeca, 22, `${agora === "momentos" ? "IA lendo" : "analisando"} ${tempoTexto(((cabeca - ROT) / L) * dur + desl)}`, "#3bff6b");
  }
  // setas nos picos de empolgação
  const picos = EST.energia?.picos ?? [];
  picos.forEach((p, i) => {
    const visto = EST.visto.get(`p${i}`) ?? (EST.visto.set(`p${i}`, t + i * 0.25), t + i * 0.25);
    if (t < visto) return;
    const x = X(p.t), bob = Math.sin(t * 3 + i) * 2;
    if (cabeca != null && Math.abs(x - cabeca) < 40) return;
    seta(ctx, x, 38 + bob, Y.onda + 6 + bob, "#ffd400");
    if (i % 2 === 0 || picos.length < 5) pilula(ctx, x, 22 + bob, `pico ${tempoTexto(p.t + desl)}`);
  });
  // cortes caindo nas faixas, com etiqueta e seta
  const cats = Object.fromEntries((cBase?.categorias ?? []).map((c) => [c.id, c.nome]));
  const vistosV = new Set();
  let ultimaPilula = 0;
  e.cortes.forEach((c, i) => {
    const base = c.id.replace(/-.*$/, "");
    if (c.tipo === "vertical" && vistosV.has(base)) return;
    vistosV.add(base);
    const chegou = EST.visto.get(c.id) ?? (EST.visto.set(c.id, t + i * 0.18), t + i * 0.18);
    const k = Math.min(1, Math.max(0, (t - chegou) / 0.45));
    if (k <= 0) return;
    const y = c.tipo === "longo" ? Y.l : Y.v, queda = (1 - k) * -26;
    for (const tr of c.trechos) {
      const a = X(tr.de), b = Math.max(a + 3, X(tr.ate));
      ctx.globalAlpha = k;
      ctx.fillStyle = c.tipo === "longo" ? "#d9822b" : "#9b3df0";
      ctx.fillRect(a, y + queda + 2, b - a, 16);
      if (EST.alvo && (c.id === EST.alvo || base === EST.alvo.replace(/-.*$/, ""))) { ctx.strokeStyle = "#3bff6b"; ctx.lineWidth = 2; ctx.strokeRect(a - 2, y + queda, b - a + 4, 20); }
      ctx.globalAlpha = 1;
    }
    if (c.tipo === "vertical" && k === 1) {
      const x = X(c.trechos[0].de), alvo = EST.alvo && (c.id === EST.alvo || base === EST.alvo.replace(/-.*$/, ""));
      if (alvo) { seta(ctx, x + 4, Y.onda + Y.ondaH + 2, y, "#3bff6b"); pilula(ctx, x, Y.onda + Y.ondaH - 20, "montando agora", "#3bff6b"); }
      else if (!rodando && x - 40 > ultimaPilula) { const p = pilula(ctx, x + 6, y - 19, `✓ ${cats[c.categoria] ?? c.categoria ?? ""}`.trim()); ultimaPilula = p.x0 + p.w + 4; }
    }
  });
  EST.raf = requestAnimationFrame(quadroEstudio);
}
