// Aba Calendário: os vídeos postados e agendados de cada dia (YouTube e Instagram), a verificação automática da agenda
// (que completa os dias vazios com os melhores cortes) e o aviso quando o Instagram sai da conta.
const CAL = { mes: null, dados: null, sel: null, timer: 0 };
const CAL_MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const CAL_EST = { feito: ["postado", "ok"], esperando: ["agendado", "agenda"], enviando: ["enviando", "envia"], erro: ["deu erro", "erro"] };
const calDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** O estado de verdade: subiu para o YouTube mas a data ainda não chegou = agendado lá (o YouTube publica sozinho). */
const calEst = (i) => (i.estado === "feito" && Date.parse(i.quando) > Date.now() ? ["agendado (já está no YouTube)", "agenda"] : CAL_EST[i.estado] ?? [i.estado, ""]);
const calHora = (d) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const CAL_ICO = {
  youtube: '<svg viewBox="0 0 24 24" width="13" height="13"><rect x="2" y="5" width="20" height="14" rx="4" fill="#ff2d2d"/><path d="M10 9l5 3-5 3z" fill="#fff"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" width="13" height="13"><defs><linearGradient id="calig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset=".5" stop-color="#d62976"/><stop offset="1" stop-color="#4f5bd5"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#calig)"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.2" fill="#fff"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24" width="13" height="13"><rect x="2" y="2" width="20" height="20" rx="6" fill="#111"/><path d="M13 6v8.5a2.5 2.5 0 11-2.5-2.5M13 6c.5 2 2 3 4 3" stroke="#fff" stroke-width="2" fill="none"/></svg>',
};

async function abrirCalendario() {
  if (!CAL.mes) { const h = new Date(); CAL.mes = new Date(h.getFullYear(), h.getMonth(), 1); }
  await carregarCalendario();
}
async function carregarCalendario() {
  clearTimeout(CAL.timer);
  try { CAL.dados = await pedir("/uploads/calendario"); } catch (e) { $("#calGrade").innerHTML = `<p class="miudo">${esc(e.message ?? e)}</p>`; return; }
  desenharCalendario();
  // enquanto a verificação roda ou algo está subindo, atualiza sozinho
  const ocupado = CAL.dados.verificacao?.rodando || CAL.dados.itens.some((i) => i.estado === "enviando");
  if (!$("#abaCalendario").hidden) CAL.timer = setTimeout(carregarCalendario, ocupado ? 4000 : 30000);
}
function desenharCalendario() {
  const { itens, verificacao: v, postagem: cfg, contas } = CAL.dados;
  const m = CAL.mes, hoje = calDia(new Date());
  $("#calMes").textContent = `${CAL_MESES[m.getMonth()]} de ${m.getFullYear()}`;
  // itens por dia
  const porDia = {};
  for (const i of itens) { const d = new Date(i.quando); (porDia[calDia(d)] ??= []).push(i); }
  Object.values(porDia).forEach((l) => l.sort((a, b) => a.quando.localeCompare(b.quando)));
  // resumo do mês
  const doMes = itens.filter((i) => { const d = new Date(i.quando); return d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); });
  const n = (f) => doMes.filter(f).length;
  $("#calResumo").innerHTML = [
    [n((i) => calEst(i)[1] === "ok" && i.rede === "youtube"), "no YouTube", "yt"],
    [n((i) => calEst(i)[1] === "ok" && i.rede === "instagram"), "no Instagram", "ig"],
    [n((i) => ["agenda", "envia"].includes(calEst(i)[1])), "agendados", "ag"],
    [n((i) => i.estado === "erro"), "com erro", "er"],
  ].map(([k, t, c]) => `<div class="cal-num ${c}"><b>${k}</b><small>${t}</small></div>`).join("");
  // aviso da verificação e do Instagram
  const igConta = contas.find((c) => c.id === cfg.instagram);
  const quando = v?.quando ? new Date(v.quando) : null;
  const falta = (v?.faltam ?? []).filter((f) => f.vagas > 0);
  $("#calStatus").innerHTML = `
    ${v?.instagram === "saiu" ? `<div class="cal-alerta"><b>⚠ O Instagram ${esc(igConta?.nome ?? "")} saiu da conta.</b> Os reels não estão sendo postados. <button class="b" type="button" data-cal="entrar">Entrar de novo no Instagram</button><small>Depois de entrar, clique em “Verificar agora”: os reels que deram erro voltam para a fila.</small></div>` : ""}
    <div class="cal-verif">
      <span class="cal-pulso ${v?.rodando ? "on" : ""}"></span>
      <div><b>${v?.rodando ? "Verificando a agenda agora…" : quando ? `Agenda conferida ${calDia(quando) === hoje ? "hoje" : quando.toLocaleDateString("pt-BR")} às ${calHora(quando)}` : "A agenda ainda não foi conferida"}</b>
      <small>${v?.rodando ? "conferindo o Instagram e completando os dias vazios com os melhores cortes" : v ? [v.agendados.length ? `${v.agendados.length} vídeo(s) entraram na agenda` : "nada faltando para entrar", v.devolvidos ? `${v.devolvidos} reel(s) com erro voltaram para a fila` : "", falta.length ? `faltam cortes bons para ${falta.map((f) => `${f.vagas} horário(s) no ${f.rede === "youtube" ? "YouTube" : "Instagram"}`).join(" e ")}` : "", v.erro ? `erro: ${v.erro}` : ""].filter(Boolean).join(" · ") : "ela roda sozinha toda vez que o AINCRAD abre e de 3 em 3 horas"}</small></div>
      <button class="b cinza" type="button" data-cal="verificar" ${v?.rodando ? "disabled" : ""}>↻ Verificar agora</button>
    </div>`;
  // configuração
  const sel = (rede, atual) => `<option value="">não postar</option>${contas.filter((c) => c.rede === rede).map((c) => `<option value="${esc(c.id)}" ${c.id === atual ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}`;
  if (!$("#calCfg").dataset.feito) {
    $("#calCfg").innerHTML = `<summary>Como a agenda é completada</summary><div class="cal-cfg-g">
      <label>YouTube<select id="calYt">${sel("youtube", cfg.youtube)}</select></label>
      <label>Instagram<select id="calIg">${sel("instagram", cfg.instagram)}</select></label>
      <label>Vídeos por dia<input id="calPorDia" type="number" min="1" max="24" value="${cfg.porDia}"></label>
      <label>Do horário<input id="calDe" type="time" value="${esc(cfg.de)}"></label>
      <label>Até<input id="calAte" type="time" value="${esc(cfg.ate)}"></label>
      <label>Nota mínima do corte<input id="calNota" type="number" min="1" max="10" value="${cfg.notaMin}"></label>
      <label>Deixar completos os próximos<select id="calDias">${[1, 2, 3, 4, 5, 7].map((d) => `<option value="${d}" ${d === cfg.dias ? "selected" : ""}>${d} dia${d > 1 ? "s" : ""}</option>`).join("")}</select></label>
      <label class="liga"><input id="calLigado" type="checkbox" ${cfg.ligado ? "checked" : ""}> completar sozinho</label>
      <button class="b" type="button" data-cal="salvar">Salvar</button></div>
      <p class="miudo">Toda vez que o AINCRAD abre (e de 3 em 3 horas) ele confere os próximos dias. Se um dia tem menos vídeos que o combinado, ele pega os cortes prontos de maior nota que ainda não foram para aquela rede, escreve o título e agenda. Cortes que você cancelou não voltam.</p>`;
    $("#calCfg").dataset.feito = "1";
  }
  // grade do mês (começa no domingo)
  const ini = new Date(m.getFullYear(), m.getMonth(), 1 - m.getDay());
  const meta = cfg.porDia;
  let html = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map((d) => `<div class="cal-sem">${d}</div>`).join("");
  for (let k = 0; k < 42; k++) {
    const d = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + k), key = calDia(d), l = porDia[key] ?? [];
    if (k >= 35 && d.getMonth() !== m.getMonth()) break;
    const fora = d.getMonth() !== m.getMonth(), passado = key < hoje;
    const yt = l.filter((i) => i.rede === "youtube" && i.estado !== "erro").length, ig = l.filter((i) => i.rede === "instagram" && i.estado !== "erro").length;
    const cont = (cfg.youtube || cfg.instagram) && !fora && key >= hoje ? `<span class="cal-meta ${(!cfg.youtube || yt >= meta) && (!cfg.instagram || ig >= meta) ? "ok" : "baixo"}" title="vídeos no dia (YouTube / Instagram) e a meta">${cfg.youtube ? `${CAL_ICO.youtube}${yt}` : ""}${cfg.instagram ? `${CAL_ICO.instagram}${ig}` : ""}<i>/${meta}</i></span>` : "";
    html += `<div class="cal-d ${fora ? "fora" : ""} ${key === hoje ? "hoje" : ""} ${passado ? "passado" : ""}" data-dia="${key}">
      <div class="cal-d-topo"><b>${d.getDate()}</b>${cont}</div>
      <div class="cal-d-itens">${l.map((i) => { const [t, c] = calEst(i); return `<button type="button" class="cal-i ${c} ${CAL.sel === i.id ? "sel" : ""}" data-cal-i="${esc(i.id)}" title="${esc(`${t}: ${i.titulo}`)}">${CAL_ICO[i.rede] ?? ""}<time>${calHora(new Date(i.quando))}</time><span>${esc(i.titulo || "(sem título)")}</span></button>`; }).join("")}</div></div>`;
  }
  $("#calGrade").innerHTML = html;
  desenharDetalheCal();
}
function desenharDetalheCal() {
  const box = $("#calDetalhe"), i = CAL.dados?.itens.find((x) => x.id === CAL.sel);
  box.hidden = !i;
  if (!i) return;
  const [t, c] = calEst(i);
  const d = new Date(i.quando);
  const capa = i.projeto ? `<img src="/cortes/${encodeURIComponent(i.projeto)}/capa?id=${encodeURIComponent(i.corte)}" alt="" onerror="this.remove()">` : "";
  box.innerHTML = `<button class="cal-fechar" type="button" data-cal="fechar" title="fechar">✕</button>${capa}
    <div class="cal-det-txt"><span class="cal-tag ${c}">${CAL_ICO[i.rede] ?? ""}${t}${i.estado === "esperando" && i.rede === "youtube" && i.naRede ? " (o YouTube publica sozinho)" : ""}</span>
    <b>${esc(i.titulo || "(sem título)")}</b>
    <small>${d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })} às ${calHora(d)} · ${esc(i.conta ?? "")}${i.auto ? " · agendado pela verificação" : ""}</small>
    ${i.progresso ? `<small>${esc(i.progresso)}</small>` : ""}${i.erro ? `<p class="cal-erro">${esc(i.erro)}</p>` : ""}
    <div class="cal-det-acoes">${i.link ? `<a class="b" href="${esc(i.link)}" target="_blank" rel="noopener">Abrir o post</a>` : ""}${i.estado === "esperando" ? `<button class="b cinza" type="button" data-cal="cancelar" data-id="${esc(i.id)}">Tirar da agenda</button>` : ""}</div></div>`;
}
document.addEventListener("click", async (ev) => {
  if (!ev.target.closest?.("#abaCalendario")) return;
  const it = ev.target.closest("[data-cal-i]");
  if (it) { CAL.sel = CAL.sel === it.dataset.calI ? null : it.dataset.calI; desenharCalendario(); return; }
  const b = ev.target.closest("[data-cal]");
  if (!b) return;
  const a = b.dataset.cal;
  if (a === "ant" || a === "prox") { CAL.mes = new Date(CAL.mes.getFullYear(), CAL.mes.getMonth() + (a === "ant" ? -1 : 1), 1); desenharCalendario(); }
  if (a === "hoje") { const h = new Date(); CAL.mes = new Date(h.getFullYear(), h.getMonth(), 1); desenharCalendario(); }
  if (a === "fechar") { CAL.sel = null; desenharCalendario(); }
  if (a === "verificar") { try { await pedir("/uploads/verificar", { method: "POST" }); avisar("Conferindo a agenda: os dias vazios vão sendo completados."); setTimeout(carregarCalendario, 800); } catch (e) { alerta(e); } }
  if (a === "entrar") { $("nav button[data-aba=uploads]")?.click(); avisar("Na aba Uploads, entre de novo na conta do Instagram."); }
  if (a === "cancelar") { if (!confirmar(b, "Tirar da agenda?")) return; try { await pedir(`/uploads/agenda/${encodeURIComponent(b.dataset.id)}`, { method: "DELETE" }); CAL.sel = null; carregarCalendario(); } catch (e) { alerta(e); } }
  if (a === "salvar") {
    try {
      await pedir("/uploads/postagem", { method: "PUT", corpo: { youtube: $("#calYt").value, instagram: $("#calIg").value, porDia: Number($("#calPorDia").value), de: $("#calDe").value, ate: $("#calAte").value, notaMin: Number($("#calNota").value), dias: Number($("#calDias").value), ligado: $("#calLigado").checked } });
      avisar("Salvo. Clique em “Verificar agora” para completar a agenda com essa regra.");
      $("#calCfg").dataset.feito = ""; carregarCalendario();
    } catch (e) { alerta(e); }
  }
});
