// Aba Cortes: lives viram cortes verticais e vídeos longos. Usa as utilidades da página ($, $$, api, esc, avisar,
// alerta, confirmar). O painel é desenhado uma vez ao abrir a live; o andamento, a câmera e a galeria se atualizam
// sozinhos enquanto algo roda (sem apagar o que a pessoa está digitando).
let cBase = null, cAtual = null, cTimer = null, cEstado = null, cAssinatura = "", cCaixaNova = null;

const C_TIPO_LONGO = { melhores: "Melhores momentos", missao: "Uma missão / partida inteira", livre: "Do meu jeito" };

function esquema(layout, divisao = 0.5, hl = true) {
  const pct = (x) => `${Math.round(x * 100)}%`;
  const blocos = {
    "cam-cima-jogo-baixo": `<i class="cam" style="height:${pct(divisao)}"></i><i class="jogo" style="flex:1"></i>`,
    "jogo-cima-cam-baixo": `<i class="jogo" style="height:${pct(divisao)}"></i><i class="cam" style="flex:1"></i>`,
    "tela-cima-satisfatorio-baixo": `<i style="height:${pct(divisao)};display:flex;align-items:flex-end"><i class="tela" style="width:100%;height:35%"></i></i><i class="sat" style="flex:1"></i>`,
    "cam-cima-satisfatorio-baixo": `<i class="cam" style="height:${pct(divisao)}"></i><i class="sat" style="flex:1"></i>`,
    "jogo-cheio-cam-flutuando": `<i class="jogo" style="flex:1"></i><i class="flut"></i>`,
    "tela-inteira-fundo-borrado": `<i style="flex:1;background:#333"></i><i class="tela" style="position:absolute;left:0;right:0;top:38%;height:24%"></i>`,
    "horizontal-tela-inteira": `<i class="jogo" style="flex:1"></i><i class="canto" style="width:24%;height:30%"></i>`,
    "horizontal-cam-destaque": `<i class="jogo" style="flex:1"></i><i class="canto"></i>`,
  }[layout] ?? "";
  const h = layout.startsWith("horizontal");
  return `<span class="esquema ${h ? "h" : ""}">${blocos}${hl ? `<i class="hl" style="top:${h ? "8%" : "14%"}"></i>` : ""}</span>`;
}

async function abrirCortes() {
  try {
    cBase = await pedir("/cortes");
    desenharListaCortes();
    if (cAtual && cBase.projetos.some((p) => p.nome === cAtual)) await abrirLive(cAtual, true);
  } catch (e) { alerta(e); }
}
function pararCortes() { clearTimeout(cTimer); cTimer = null; }

// lives agrupadas por streamer ("bistecone-aovivo-03" vai para o grupo "bistecone"), com o título e a nota de cada corte
const clAbertos = new Set();
function desenharListaCortes() {
  const l = cBase?.projetos ?? [], busca = ($("#cBusca")?.value ?? "").trim().toLowerCase();
  if (!l.length) { $("#cLista").innerHTML = "<small>Nenhuma live ainda.</small>"; return; }
  const grupos = new Map();
  for (const p of l) {
    const m = p.nome.match(/^(.*)-aovivo-(\d+)$/), g = m ? m[1] : p.nome;
    if (busca && !`${p.nome} ${p.titulo ?? ""}`.toLowerCase().includes(busca)) continue;
    if (!grupos.has(g)) grupos.set(g, []);
    grupos.get(g).push({ ...p, n: m ? Number(m[2]) : null });
  }
  if (!grupos.size) { $("#cLista").innerHTML = "<small>Nada com essa busca.</small>"; return; }
  const atualG = cAtual?.replace(/-aovivo-\d+$/, "");
  $("#cLista").innerHTML = [...grupos].map(([g, ps]) => {
    ps.sort((a, b) => (b.n ?? 0) - (a.n ?? 0));
    const vivo = ps.some((p) => p.rodando), prontos = ps.reduce((s, p) => s + (p.prontos ?? 0), 0), aberto = busca || clAbertos.has(g) || g === atualG;
    const itens = ps.map((p) => `<div class="cl-linha"><button class="cl-item ${p.nome === cAtual ? "ativo" : ""}" data-live="${esc(p.nome)}">
        <span class="cl-n">${p.n != null ? `#${p.n}` : "▶"}</span>
        <span class="cl-tit"><b>${p.rodando ? "● " : ""}${esc(p.titulo || p.nome)}</b><small>${p.cortes ? `${p.prontos}/${p.cortes} vídeo${p.cortes > 1 ? "s" : ""}` : "sem cortes ainda"}</small></span>
        ${p.nota != null ? `<span class="cl-nota ${p.nota < 7 ? "baixa" : ""}">★ ${esc(p.nota)}</span>` : "<span></span>"}</button>
        <button class="apagar-vid cl-apagar" data-apagar-live="${esc(p.nome)}" title="apagar esta live">🗑</button></div>`).join("");
    return `<details class="cl-grupo" data-grupo="${esc(g)}" ${aberto ? "open" : ""}><summary><span class="cl-av">${esc(g.slice(0, 1))}</span>
      <span class="cl-nome"><b>${esc(g.replace(/[-_]/g, " "))}</b><small>${ps.length} corte${ps.length > 1 ? "s" : ""} · ${prontos} pronto${prontos === 1 ? "" : "s"}</small></span>${vivo ? '<span class="cl-vivo" title="ao vivo agora"></span>' : ""}<span class="cl-seta">▶</span></summary>
      <div class="cl-itens">${itens}</div></details>`;
  }).join("");
}
$("#cBusca")?.addEventListener("input", () => desenharListaCortes());
$("#cLista").addEventListener("toggle", (e) => { const g = e.target.closest?.(".cl-grupo"); if (!g) return; if (g.open) clAbertos.add(g.dataset.grupo); else clAbertos.delete(g.dataset.grupo); }, true);

$("#cLista").addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.live) return abrirLive(b.dataset.live);
  if (b.dataset.apagarLive) {
    if (!confirmar(b, "Apagar?")) return;
    try { await pedir(`/cortes/${encodeURIComponent(b.dataset.apagarLive)}`, { method: "DELETE" }); if (cAtual === b.dataset.apagarLive) { cAtual = null; $("#cPainel").innerHTML = ""; } abrirCortes(); } catch (er) { alerta(er); }
  }
});

$("#cNova").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const r = await pedir("/cortes", { method: "POST", corpo: { nome: $("#cNovaNome").value, link: $("#cNovaLink").value } });
    $("#cNovaNome").value = ""; $("#cNovaLink").value = "";
    cAtual = r.nome;
    await abrirCortes();
  } catch (er) { alerta(er); }
};

async function abrirLive(nome, manterPainel = false) {
  cAtual = nome;
  desenharListaCortes();
  try {
    const e = await pedir(`/cortes/${encodeURIComponent(nome)}`);
    if (!manterPainel || !$("#cForm")) desenharPainelCortes(e);
    atualizarCortes(e);
  } catch (er) { alerta(er); }
}

// ---------- o painel da live (desenhado uma vez)
function desenharPainelCortes(e) {
  const pd = e.pedido;
  const verticais = cBase.moldes.filter((m) => m.formato === "9:16");
  const longos = cBase.moldes.filter((m) => m.formato === "16:9");
  const cardMolde = (m, tipo) => `<label class="card-molde" title="${esc(m.descricao)}"><input type="${tipo === "v" ? "checkbox" : "radio"}" name="${tipo === "v" ? "cMoldeV" : "cMoldeL"}" value="${esc(m.id)}" ${tipo === "v" ? (pd.moldes_verticais.includes(m.id) ? "checked" : "") : (pd.molde_longo === m.id ? "checked" : "")}>${esquema(m.layout, m.divisao, m.headline.mostrar)}<span><b>${esc(m.nome)}</b>${m.proprio ? ' <span class="etiqueta">meu canal</span>' : ""}<small>${esc(m.descricao)}</small></span></label>`;
  $("#cPainel").innerHTML = `
  ${estudioHTML()}
  <form id="cForm" class="largo" style="display:contents">
  <section class="passo"><h2><b>1</b>A live</h2>
    <label>Link da live (YouTube, Twitch, Kick...)</label><input id="cLink" value="${esc(pd.link)}" placeholder="https://www.youtube.com/watch?v=...">
    <label>Ou envie o arquivo do vídeo</label>
    <div class="solta" id="cSolta">Solte aqui o vídeo da live<br><small>mp4, mkv, mov... de qualquer tamanho</small></div><div class="barra"><i id="cBarra"></i></div>
    <p id="cFonte" class="suave" style="margin:8px 0 0"></p>
    <label>Nomes difíceis (opcional): streamer, jogo, personagens</label><input id="cNomes" value="${esc(pd.nomes)}" placeholder="ex.: Gaules, GTA VI, Lucia, Vice City">
    <label>Que parte da live</label>
    <div class="conselhos" id="cParte"><label><input type="radio" name="cParte" value="toda" ${pd.trecho_de == null && pd.trecho_ate == null ? "checked" : ""}> A live toda</label><label><input type="radio" name="cParte" value="parte" ${pd.trecho_de != null || pd.trecho_ate != null ? "checked" : ""}> Só uma parte</label></div>
    <div class="linha2" id="cParteTempos" ${pd.trecho_de == null && pd.trecho_ate == null ? "hidden" : ""} style="margin-top:6px"><div><label>Do minuto</label><input id="cParteDe" placeholder="30:00" value="${pd.trecho_de != null ? tempoTexto(pd.trecho_de) : ""}"></div><div><label>Até o minuto</label><input id="cParteAte" placeholder="45:00 (vazio = até o fim)" value="${pd.trecho_ate != null ? tempoTexto(pd.trecho_ate) : ""}"></div></div>
    <p class="miudo">Com link, o AINCRAD baixa só essa parte (bem mais rápido em live longa). Use h:mm:ss se passar de 1 hora.</p>
  </section>
  <section class="passo"><h2><b>2</b>Quantos vídeos</h2>
    <div class="linha2"><div><label>Verticais (Shorts, Reels, TikTok)</label><input id="cNV" type="number" min="0" max="60" value="${pd.verticais}"></div>
    <div><label>Duração de cada (segundos)</label><div class="linha2" style="gap:4px"><input id="cMinV" type="number" min="5" max="170" value="${pd.min_vertical}" title="mínimo" ${pd.duracao_auto !== false ? "disabled" : ""}><input id="cMaxV" type="number" min="10" max="180" value="${pd.max_vertical}" title="máximo" ${pd.duracao_auto !== false ? "disabled" : ""}></div>
      <label class="liga"><input type="checkbox" id="cDurAuto" ${pd.duracao_auto !== false ? "checked" : ""} onchange="document.querySelector('#cMinV').disabled=document.querySelector('#cMaxV').disabled=this.checked"> Automática (cada corte dura o que o momento pede, sem enrolar)</label></div></div>
    <div class="linha2"><div><label>Longos (YouTube, 16:9)</label><input id="cNL" type="number" min="0" max="10" value="${pd.longos}"></div>
    <div><label>Minutos de cada longo</label><input id="cMinL" type="number" min="1" max="180" value="${pd.minutos_longo}"></div></div>
    <label>Como montar o longo</label>
    <div class="conselhos" id="cTipoL">${Object.entries(C_TIPO_LONGO).map(([k, v]) => `<label><input type="radio" name="cTipoL" value="${k}" ${pd.tipo_longo === k ? "checked" : ""}> ${v}</label>`).join("")}</div>
    <textarea id="cTextoL" rows="2" placeholder="Do meu jeito: ex.: só a parte do assalto ao banco, do começo ao fim" style="margin-top:8px" ${pd.tipo_longo === "livre" ? "" : "hidden"}>${esc(pd.texto_longo)}</textarea>
  </section>
  <section class="passo"><h2><b>3</b>Que momentos procurar</h2>
    <div class="conselhos" id="cCats">${cBase.categorias.map((c) => `<label title="${esc(c.dica)}"><input type="checkbox" value="${c.id}" ${pd.categorias.includes(c.id) ? "checked" : ""}> ${esc(c.nome)}</label>`).join("")}</div>
    <label>Ou escreva o momento que você quer</label>
    <textarea id="cTexto" rows="3" placeholder="ex.: quando ele entra num tiroteio com a polícia; quando ele lê doação e ri">${esc(pd.texto)}</textarea>
    <p class="miudo">Não marcou nada? A IA analisa o vídeo inteiro e acha sozinha os melhores momentos. Se marcar e a live não tiver aquele tipo, ela avisa e pula, sem inventar.</p>
  </section>
  <section class="passo largo"><h2><b>4</b>Moldes</h2>
    <p class="suave" style="margin:0 0 8px">Verticais: deixe no Automático (a IA escolhe o melhor para cada vídeo: talking head quando é a pessoa falando, jogo quando é a jogada) ou marque os seus.</p>
    <div class="cards">${cardAuto("v", pd.moldes_verticais.includes("auto"))}${verticais.map((m) => cardMolde(m, "v")).join("")}</div>
    <label class="ia-op" style="display:flex;gap:8px;align-items:center;color:var(--texto)"><input type="checkbox" id="cTodos" style="width:auto" ${pd.todos_moldes ? "checked" : ""}> Cada corte em todos os moldes marcados (mais vídeos, várias versões do mesmo momento)</label>
    <p class="suave" style="margin:14px 0 8px">Longo: escolha um.</p>
    <div class="cards">${cardAuto("l", pd.molde_longo === "auto")}${longos.map((m) => cardMolde(m, "l")).join("")}</div>
    <p class="suave" style="margin:12px 0 0">Quer o estilo do seu canal? Crie um molde seu lá embaixo, em "Moldes do meu canal".</p>
  </section>
  <section class="passo largo"><h2><b>5</b>Som e cenas</h2>
    <div class="linha2"><div>
      <label>Música de fundo (fica baixinha e abaixa quando alguém fala)</label>
      <div class="conselhos" id="cMusica">${[["auto", "Biblioteca do YouTube sem direito autoral (a música combina com o tema de cada vídeo)"], ["minhas", "Minhas músicas"], ["nenhuma", "Sem música"]].map(([k, v]) => `<label><input type="radio" name="cMusica" value="${k}" ${pd.musica === k ? "checked" : ""}> ${v}</label>`).join("")}</div>
      <label class="liga" style="margin-top:10px"><input type="checkbox" id="cEfeitos" ${pd.efeitos !== false ? "checked" : ""}> Efeitos sonoros automáticos (whoosh nas cenas, impacto na headline)</label>
      <div id="cMinhasMus" ${pd.musica === "minhas" ? "" : "hidden"}>
        <label>Pasta das minhas músicas (qualquer pasta do PC)</label>
        <div style="display:flex;gap:6px"><input id="cMusPasta" placeholder="ex.: D:\Músicas\para vídeos"><button class="b cinza" type="button" id="cMusPastaOk">Usar esta pasta</button></div>
        <label>Cole o link da sua playlist (YouTube ou outra) e eu baixo as músicas</label>
        <div style="display:flex;gap:6px"><input id="cPlaylist" placeholder="https://www.youtube.com/playlist?list=..."><button class="b cinza" type="button" id="cBaixarPl">Baixar</button></div>
        <div class="solta" id="cMusSolta" style="margin-top:8px">Ou solte aqui seus arquivos de música (mp3, wav...)</div><div class="barra"><i id="cMusBarra"></i></div>
        <small class="suave" id="cMusLista"></small>
        <p class="miudo">Use músicas que você pode usar no seu canal: música "sem direito autoral" do YouTube às vezes ainda dá Content ID.</p>
      </div>
    </div><div>
      <label>Banco de cenas: quando a pessoa fala de algo (ex.: o Jason roubando um carro), a cena entra no vídeo</label>
      <div class="solta" id="cCenaSolta">Solte aqui seus clipes (trailer, gameplay...)</div><div class="barra"><i id="cCenaBarra"></i></div>
      <div id="cCenas" class="cenas-lista"></div>
      <p class="miudo">A IA assiste cada clipe uma vez e anota o que acontece nele.</p>
      <label class="liga"><input type="checkbox" id="cBrolls" ${pd.brolls !== false ? "checked" : ""}> Usar B-rolls (o agente diretor põe uma cena quando a fala cita algo)</label>
      <label class="liga"><input type="checkbox" id="cBrollNet" ${pd.broll_internet ? "checked" : ""}> Se não tiver no meu banco, buscar o B-roll no YouTube (baixa um pedaço de 8 s)</label>
    </div></div>
  </section>
  <section class="largo"><button class="b gerar" id="cGerar" type="button">Gerar cortes</button>
    <p class="miudo">Use lives de quem libera cortes.</p></section>
  </form>
  <section id="cCamSec" hidden><h2>Câmera do streamer</h2><p class="suave" style="margin-top:0" id="cCamTxt"></p>
    <div class="cam-box" id="cCamBox"><img id="cCamImg" alt="quadro da live"><div id="cCamRet" hidden></div></div>
    <div class="acoes"><button class="b" type="button" id="cCamSalvar" hidden>Salvar câmera</button><button class="b cinza" type="button" id="cCamDeNovo">Procurar de novo</button><button class="b cinza" type="button" id="cCamSem">Não tem câmera</button></div></section>
  <section class="largo avisos" id="cAvisos" hidden></section>
  <section class="largo" id="cEditor" hidden></section>
  <section class="largo" id="cGaleriaSec" hidden><h2>Seus vídeos</h2><div class="acoes" style="margin:0 0 12px"><button class="b cinza" type="button" id="cAbrirPasta">Abrir a pasta dos vídeos</button><button class="b cinza" type="button" id="cRefazerTudo">Montar todos de novo</button></div><div class="galeria" id="cGaleria"></div></section>
  <section class="largo" id="cBancoSec"><h2>Meus vídeos satisfatórios</h2><p class="suave" style="margin-top:0">Envie os seus vídeos (areia, slime, parkour, corrida...). Nos moldes com satisfatório, escolha "Meus vídeos" ou um vídeo específico no editor de cada corte.</p>
    <div class="solta" id="cBancoSolta">Solte aqui um ou mais vídeos satisfatórios</div><div class="barra"><i id="cBancoBarra"></i></div><div id="cBanco" class="banco"></div></section>
  <section class="largo" id="cMeusMoldes"><h2>Moldes do meu canal</h2>${formMoldeCanal()}</section>
  <section class="largo" id="cCerebro"><h2>Cérebro do AINCRAD</h2><p class="suave" style="margin-top:0">O que ele já sabe e o que aprendeu com você: seus pedidos ("sempre…", "nunca…"), suas correções no editor, as views dos cortes postados, o revisor e os virais que o estagiário estudou. Os agentes leem isto antes de cada vídeo.</p>
    <div class="linha2" style="align-items:end"><div><label>Ensinar uma regra</label><input id="cCbTexto" placeholder="ex.: sempre termine o corte logo depois da risada"></div><div><button class="b" type="button" id="cCbEnsinar">Ensinar</button></div></div>
    <div id="cCerebroLista"><small>carregando…</small></div></section>`;
  ligarPainelCortes();
  organizarPainel(e);
}

/**
 * A live em seções, como num app: Estúdio (o show e o editor), Novo corte (o pedido), Vídeos (a galeria), Postar e
 * Recursos (satisfatórios e moldes do canal). Cada parte do painel diz em que seção mora (data-grupo); a escolhida
 * fica guardada por live.
 */
const SUBS = [["estudio", "Estúdio"], ["novo", "Novo corte"], ["videos", "Vídeos"], ["postar", "Postar"], ["recursos", "Recursos"]];
function organizarPainel(e) {
  const pn = $("#cPainel");
  if (!pn) return;
  const grupo = (sel, g) => { const el = typeof sel === "string" ? pn.querySelector(sel) : sel; if (el) el.dataset.grupo = g; };
  grupo("#cAndamento", "estudio"); grupo("#cAvisos", "estudio novo"); grupo("#cEditor", "estudio");
  grupo("#cForm", "novo"); grupo("#cCamSec", "novo");
  grupo("#cGaleriaSec", "videos");
  grupo("#cPostar", "postar");
  grupo("#cBancoSec", "recursos"); grupo("#cMeusMoldes", "recursos");
  grupo("#cCerebro", "recursos"); carregarCerebro();
  if (!pn.querySelector(".sub-nav")) pn.insertAdjacentHTML("afterbegin", `<div class="sub-nav"><div class="nome-live" id="cNomeLive"></div><div class="seg">${SUBS.map(([id, nome]) => `<button type="button" data-sub="${id}">${ico(id)}${nome}</button>`).join("")}</div></div>`);
  pn.querySelector(".sub-nav").onclick = (ev) => { const b = ev.target.closest("[data-sub]"); if (b) irParaSub(b.dataset.sub); };
  let guardada = null; try { guardada = localStorage.getItem(`sharingan.sub.${cAtual}`); } catch { /* sem armazenamento */ }
  irParaSub(guardada ?? (e?.cortes?.length || e?.job?.rodando ? "estudio" : "novo"), false);
  const n = $("#cNomeLive"); if (n) n.innerHTML = `${esc(cAtual ?? "")}<small>${e?.cortes?.length ? `${e.cortes.length} vídeo${e.cortes.length > 1 ? "s" : ""}` : "sem vídeos ainda"}</small>`;
}
// ---------- cérebro: o que o AINCRAD sabe e aprendeu (base do zip + aprendido aqui), ajustes que ele mudou e histórico
async function carregarCerebro() {
  const el = $("#cCerebroLista");
  if (!el) return;
  try { desenharCerebro(await pedir("/cerebro")); } catch (er) { el.innerHTML = `<small>${esc(er.message ?? er)}</small>`; }
  const b = $("#cCbEnsinar");
  if (b && !b.dataset.ligado) {
    b.dataset.ligado = "1";
    b.onclick = async () => { try { desenharCerebro(await pedir("/cerebro", { method: "POST", corpo: { texto: $("#cCbTexto").value } })); $("#cCbTexto").value = ""; avisar("Aprendido. Vale já no próximo vídeo."); } catch (er) { alerta(er); } };
    el.addEventListener("click", async (ev) => {
      const x = ev.target.closest("[data-cb-esquecer]"), d = ev.target.closest("[data-cb-desfazer]");
      try {
        if (x && confirmar(x, "Esquecer?")) desenharCerebro(await pedir("/cerebro", { method: "DELETE", corpo: { texto: x.dataset.cbEsquecer } }));
        if (d) { await pedir("/cerebro/desfazer", { method: "POST", corpo: { chave: d.dataset.cbDesfazer } }); carregarCerebro(); avisar("Desfeito."); }
      } catch (er) { alerta(er); }
    });
  }
}
function desenharCerebro(c) {
  const el = $("#cCerebroLista");
  if (!el) return;
  const secoes = (o) => Object.entries(o ?? {}).filter(([, l]) => l.length);
  const aprendidas = secoes(c.aprendidas), base = secoes(c.base);
  const nomeAj = { musica_volume: (v) => `Volume da música: ${Math.round(v * 100)}%`, corte_max_s: (v) => `Duração preferida dos cortes: até ${v} s` };
  const ajustes = Object.entries(c.ajustes ?? {});
  el.innerHTML = `
    <h3 style="margin:14px 0 6px">Aprendido aqui (${aprendidas.reduce((s, [, l]) => s + l.length, 0)})</h3>
    ${aprendidas.length ? aprendidas.map(([s, l]) => `<p class="suave" style="margin:8px 0 2px"><b>${esc(s)}</b></p><ul class="pedidos">${l.map((r) => `<li>${esc(r)} <button class="b2" type="button" data-cb-esquecer="${esc(r)}">esquecer</button></li>`).join("")}</ul>`).join("") : "<small>Ainda nada: ensine uma regra acima, peça \"sempre…\" ou \"nunca…\" para a IA, ou corrija os cortes no editor.</small>"}
    ${ajustes.length ? `<h3 style="margin:14px 0 6px">Padrões que ele mudou sozinho</h3><ul class="pedidos">${ajustes.map(([k, v]) => `<li>${esc((nomeAj[k] ?? ((x) => `${k}: ${x}`))(v))} <button class="b2" type="button" data-cb-desfazer="${esc(k)}">desfazer</button></li>`).join("")}</ul>` : ""}
    ${(c.historico ?? []).length ? `<details><summary>Histórico do cérebro</summary><ul class="pedidos">${c.historico.slice(0, 20).map((h) => `<li><small>${esc(new Date(h.em).toLocaleString("pt-BR"))}</small> ${esc(h.tipo === "regra" ? `aprendeu (${h.origem}): ${h.texto}` : h.tipo === "ajuste" ? `mudou ${h.chave}: ${h.antes ?? "padrão"} → ${h.depois} (${h.motivo})` : h.tipo === "desfez" ? `desfez ${h.chave}` : `esqueceu: ${h.texto}`)}</li>`).join("")}</ul></details>` : ""}
    <details><summary>O que ele já sabe de fábrica (${base.reduce((s, [, l]) => s + l.length, 0)} regras)</summary>${base.map(([s, l]) => `<p class="suave" style="margin:8px 0 2px"><b>${esc(s)}</b></p><ul class="pedidos">${l.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>`).join("")}</details>`;
}

function irParaSub(sub, guardar = true) {
  const pn = $("#cPainel");
  if (!pn || !pn.querySelector(".sub-nav")) return;
  pn.dataset.sub = sub;
  for (const b of pn.querySelectorAll(".sub-nav [data-sub]")) b.classList.toggle("ativo", b.dataset.sub === sub);
  if (guardar) try { localStorage.setItem(`sharingan.sub.${cAtual}`, sub); } catch { /* sem armazenamento */ }
}

function lerFormCortes() {
  const n = (s) => Number($(s).value);
  return {
    link: $("#cLink").value.trim(), nomes: $("#cNomes").value,
    verticais: n("#cNV"), min_vertical: n("#cMinV"), max_vertical: n("#cMaxV"), duracao_auto: $("#cDurAuto").checked,
    longos: n("#cNL"), minutos_longo: n("#cMinL"), tipo_longo: $("[name=cTipoL]:checked")?.value ?? "melhores", texto_longo: $("#cTextoL").value,
    categorias: $$("#cCats input:checked").map((i) => i.value), texto: $("#cTexto").value,
    moldes_verticais: $$("[name=cMoldeV]:checked").map((i) => i.value), molde_longo: $("[name=cMoldeL]:checked")?.value ?? "longo-legendado",
    todos_moldes: $("#cTodos").checked,
    musica: $("[name=cMusica]:checked")?.value ?? "auto", efeitos: $("#cEfeitos").checked,
    brolls: $("#cBrolls").checked, broll_internet: $("#cBrollNet").checked,
    ...parteDaLive(),
  };
}
/** "1:02:03", "45:00", "45" (minutos) → segundos; vazio → null. */
function lerTempo(s) {
  const t = String(s ?? "").trim().replace(",", ".");
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t) * 60;
  const p = t.split(":").map(Number);
  if (p.some((n) => Number.isNaN(n))) return NaN;
  return p.reduce((a, n) => a * 60 + n, 0);
}
function tempoTexto(s, decimos = false) {
  const t = Math.max(0, s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
  const ss = decimos ? x.toFixed(1).padStart(4, "0") : String(Math.floor(x)).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
function parteDaLive() {
  if ($("[name=cParte]:checked")?.value !== "parte") return { trecho_de: null, trecho_ate: null };
  const de = lerTempo($("#cParteDe").value), ate = lerTempo($("#cParteAte").value);
  return { trecho_de: Number.isFinite(de) ? de : null, trecho_ate: Number.isFinite(ate) ? ate : null };
}
const urlLive = (resto = "") => `/cortes/${encodeURIComponent(cAtual)}${resto}`;
async function salvarPedidoCortes() { return pedir(urlLive("/pedido"), { method: "PUT", corpo: lerFormCortes() }); }

function ligarPainelCortes() {
  let espera = null;
  $("#cForm").addEventListener("change", (ev) => {
    if (ev.target.name === "cTipoL") $("#cTextoL").hidden = ev.target.value !== "livre";
    if (ev.target.name === "cParte") $("#cParteTempos").hidden = ev.target.value !== "parte";
    if (["cParteDe", "cParteAte"].includes(ev.target.id) && ev.target.value.trim() && !Number.isFinite(lerTempo(ev.target.value))) return avisar("Escreva o tempo assim: 30:00 ou 1:05:00");
    clearTimeout(espera);
    espera = setTimeout(() => salvarPedidoCortes().then(atualizarCortes).catch(alerta), 400);
  });
  $("#cGerar").onclick = async () => {
    const f = lerFormCortes();
    if (!f.link && !cEstado?.fonte) return avisar("Cole o link da live ou envie o arquivo.");
    if (!f.verticais && !f.longos) return avisar("Peça pelo menos um vídeo.");
    if (!f.moldes_verticais.length && f.verticais) return avisar("Deixe o molde no Automático ou marque um molde vertical.");
    if ($("[name=cParte]:checked")?.value === "parte" && f.trecho_de == null && f.trecho_ate == null) return avisar("Diga de que minuto a que minuto, ou marque A live toda.");
    if (cEstado?.cortes?.length && !confirmar($("#cGerar"), "Isso troca os cortes atuais. Clique de novo")) return;
    try {
      await salvarPedidoCortes();
      // live já analisada: só escolhe de novo e monta
      const ja = cEstado?.etapas?.find((x) => x.id === "transcricao")?.pronto && cEstado?.etapas?.find((x) => x.id === "camera")?.pronto;
      atualizarCortes(await pedir(urlLive("/rodar"), { method: "POST", corpo: { etapa: ja ? "escolher" : "tudo" } }));
      avisar(ja ? "Escolhendo os momentos de novo." : "Começou. Uma live de 1 hora leva alguns minutos para baixar e transcrever.");
      irParaSub("estudio");
      $("#cShow")?.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (er) { alerta(er); }
  };
  // envio do arquivo da live, com barra
  const solta = $("#cSolta");
  const enviar = (arq) => {
    if (!arq) return;
    const x = new XMLHttpRequest();
    x.open("PUT", `${urlLive(`/arquivo?arquivo=${encodeURIComponent(arq.name)}`)}`);
    x.upload.onprogress = (ev) => { $("#cBarra").style.width = `${(ev.loaded / ev.total) * 100}%`; };
    x.onload = () => { $("#cBarra").style.width = "0"; try { const j = JSON.parse(x.responseText); if (x.status >= 400) throw new Error(j.erro); $("#cLink").value = ""; atualizarCortes(j); avisar("Live recebida."); } catch (er) { alerta(er); } };
    x.onerror = () => alerta("o envio caiu: tente de novo");
    x.send(arq);
  };
  solta.onclick = () => { const i = document.createElement("input"); i.type = "file"; i.accept = "video/*"; i.onchange = () => enviar(i.files[0]); i.click(); };
  solta.ondragover = (ev) => { ev.preventDefault(); solta.classList.add("sobre"); };
  solta.ondragleave = () => solta.classList.remove("sobre");
  solta.ondrop = (ev) => { ev.preventDefault(); solta.classList.remove("sobre"); enviar(ev.dataTransfer.files[0]); };
  // câmera: arraste na imagem para desenhar a caixa
  const box = $("#cCamBox");
  let ini = null;
  const ponto = (ev) => { const r = $("#cCamImg").getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)) }; };
  box.onmousedown = (ev) => { ev.preventDefault(); ini = ponto(ev); };
  window.addEventListener("mousemove", (ev) => {
    if (!ini || !cEstado?.camera) return;
    const a = ponto(ev);
    cCaixaNova = { x: Math.min(ini.x, a.x), y: Math.min(ini.y, a.y), w: Math.abs(a.x - ini.x), h: Math.abs(a.y - ini.y) };
    mostrarCaixa(cCaixaNova);
  });
  window.addEventListener("mouseup", () => { if (ini) { ini = null; if (cCaixaNova) $("#cCamSalvar").hidden = false; } });
  $("#cCamSalvar").onclick = async () => {
    const c = cEstado.camera, k = cCaixaNova;
    try { atualizarCortes(await pedir(urlLive("/camera"), { method: "PUT", corpo: { caixa: { x: k.x * c.largura, y: k.y * c.altura, w: k.w * c.largura, h: k.h * c.altura } } })); cCaixaNova = null; $("#cCamSalvar").hidden = true; avisar("Câmera salva. Para os vídeos já prontos usarem ela, clique em Montar todos de novo."); } catch (er) { alerta(er); }
  };
  $("#cCamSem").onclick = async () => { try { atualizarCortes(await pedir(urlLive("/camera"), { method: "PUT", corpo: { caixa: null } })); avisar("Ok: os moldes com câmera viram tela inteira."); } catch (er) { alerta(er); } };
  $("#cCamDeNovo").onclick = async () => { try { atualizarCortes(await pedir(urlLive("/rodar"), { method: "POST", corpo: { etapa: "camera" } })); } catch (er) { alerta(er); } };
  $("#cAbrirPasta").onclick = () => pedir(urlLive("/pasta"), { method: "POST" }).catch(alerta);
  $("#cRefazerTudo").onclick = async (ev) => { if (!confirmar(ev.target, "Clique de novo para montar todos")) return; try { atualizarCortes(await pedir(urlLive("/rodar"), { method: "POST", corpo: { etapa: "montar" } })); } catch (er) { alerta(er); } };
  $("#cGaleria").addEventListener("click", cliqueGaleria);
  // headline: clica em cima do vídeo, escreve, Enter salva e monta de novo (Esc desiste)
  // (a headline original fica em data-orig desde o desenho: não depende do evento de foco)
  const salvarHl = async (h) => {
    if (h.dataset.salvando) return;
    const novo = h.textContent.trim(), orig = h.dataset.orig;
    if (novo === orig || (!novo && !orig) || novo === "+ headline") { h.textContent = orig || "+ headline"; return; }
    h.dataset.salvando = "1";
    try { atualizarCortes(await pedir(urlLive("/corte"), { method: "PUT", corpo: { id: h.dataset.hl, headline: novo } })); avisar("Headline trocada. Montando de novo."); }
    catch (er) { alerta(er); h.textContent = orig || "+ headline"; }
    delete h.dataset.salvando;
  };
  $("#cGaleria").addEventListener("click", (ev) => { const h = ev.target.closest?.("[data-hl]"); if (h && h.textContent === "+ headline") h.textContent = ""; });
  $("#cGaleria").addEventListener("keydown", (ev) => {
    const h = ev.target.closest?.("[data-hl]");
    if (!h) return;
    if (ev.key === "Enter") { ev.preventDefault(); salvarHl(h); h.blur(); }
    if (ev.key === "Escape") { h.textContent = h.dataset.orig || "+ headline"; h.blur(); }
  });
  $("#cGaleria").addEventListener("focusout", (ev) => { const h = ev.target.closest?.("[data-hl]"); if (h) salvarHl(h); });
  ligarBanco();
  ligarSomCenas();
  ligarMoldeCanal();
  ligarShow();
}

function mostrarCaixa(k) {
  const d = $("#cCamRet");
  if (!k) return void (d.hidden = true);
  Object.assign(d.style, { left: `${k.x * 100}%`, top: `${k.y * 100}%`, width: `${k.w * 100}%`, height: `${k.h * 100}%` });
  d.hidden = false;
}

// ---------- o que muda enquanto roda
function atualizarCortes(e) {
  if (!e || e.nome !== cAtual) return;
  cEstado = e;
  const j = e.job;
  $("#cFonte").textContent = e.fonte ? `Live no PC: ${e.titulo || e.fonte.arquivo} (${e.fonte.mb} MB${e.info ? `, ${Math.round(e.info.duracao / 60)} min` : ""})` : e.pedido.link ? "A live vai ser baixada quando você clicar em Gerar cortes." : "";
  atualizarEstudio(e);
  $("#cAcoesJob").innerHTML = j?.rodando ? '<button class="b cinza" type="button" id="cCancelar">Cancelar</button>' : j && j.codigo && j.codigo !== 0 ? '<span class="aviso">Parou com erro. Veja o fim do log abaixo.</span>' : "";
  if ($("#cCancelar")) $("#cCancelar").onclick = () => pedir(urlLive("/cancelar"), { method: "POST" }).then(atualizarCortes, alerta);
  const log = $("#cLog");
  if (j?.log) { const fim = log.scrollTop + log.clientHeight >= log.scrollHeight - 20; log.textContent = j.log.slice(-6000); if (fim) log.scrollTop = log.scrollHeight; }
  $("#cGerar").disabled = !!j?.rodando;
  // câmera
  const cam = e.camera;
  $("#cCamSec").hidden = !cam;
  if (cam) {
    const img = $("#cCamImg");
    const src = `${urlLive(`/camera?v=${e.cameraVersao}`)}`;
    if (img.getAttribute("src") !== src) img.src = src;
    $("#cCamTxt").textContent = cam.tipo === "nenhuma" ? "Não achei câmera nesta live. Se tiver, arraste na imagem em volta dela." : cam.tipo === "cheia" ? "A live é quase toda a câmera (conversa)." : `${cam.manual ? "Marcada por você." : `Achei a câmera (confiança ${Math.round(cam.confianca * 100)}%).`} Se a caixa verde não pegar a câmera certinho, arraste na imagem para desenhar de novo.`;
    if (!cCaixaNova) mostrarCaixa(cam.caixa ? { x: cam.caixa.x / cam.largura, y: cam.caixa.y / cam.altura, w: cam.caixa.w / cam.largura, h: cam.caixa.h / cam.altura } : null);
  }
  $("#cAvisos").hidden = !e.avisos.length;
  $("#cAvisos").innerHTML = `<h2>Avisos</h2>${e.avisos.map((a) => `<p class="aviso">${esc(a)}</p>`).join("")}`;
  desenharGaleria(e);
  clearTimeout(cTimer);
  if (j?.rodando && !$("#abaCortes").hidden) cTimer = setTimeout(() => pedir(urlLive()).then(atualizarCortes).catch(() => {}), 2000);
  else if (cBase && cBase.projetos.find((p) => p.nome === cAtual)?.rodando !== !!j?.rodando) pedir("/cortes").then((b) => { cBase = b; desenharListaCortes(); });
}

function desenharGaleria(e) {
  const ass = JSON.stringify(e.cortes.map((c) => [c.id, c.pronto, c.versao, c.headline, c.molde, c.pedidos.length])) + (e.job?.rodando ? e.job.etapa : "");
  $("#cGaleriaSec").hidden = !e.cortes.length;
  if (ass === cAssinatura) return;
  cAssinatura = ass;
  const moldes = (fmt) => cBase.moldes.filter((m) => m.formato === fmt);
  const mm = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const nomeCat = (id) => cBase.categorias.find((c) => c.id === id)?.nome ?? (id === "pedido" ? "seu pedido" : id);
  const ordem = [...e.cortes].sort((a, b) => (a.tipo === b.tipo ? a.id.localeCompare(b.id) : a.tipo === "longo" ? -1 : 1));
  $("#cGaleria").innerHTML = ordem.map((c) => {
    const longo = c.tipo === "longo";
    const ini = c.trechos[0].de;
    return `<div class="corte ${longo ? "longo" : ""}" data-id="${esc(c.id)}">
      <div class="vwrap">${c.pronto ? `<video controls preload="metadata" src="${urlLive(`/video?id=${encodeURIComponent(c.id)}&v=${c.versao}`)}" poster="${urlLive(`/img?id=${encodeURIComponent(c.id)}&v=${c.versao}`)}"></video>` : `<div class="espera">${e.job?.rodando ? "montando…" : "ainda não montado"}</div>`}</div>
      <div class="acoes" style="margin-top:0"><button class="b" type="button" data-acao="editar">Editar à mão</button><button class="b cinza" type="button" data-acao="show">▶ Ver montagem</button></div>
      <h3>${esc(c.titulo)}</h3>
      <div><span class="etiqueta">${longo ? "longo" : "vertical"}</span>${c.categoria && !longo ? `<span class="etiqueta">${esc(nomeCat(c.categoria))}</span>` : ""}${c.revisao ? `<span class="etiqueta" title="${esc([c.revisao.historia, ...(c.revisao.corrigido ?? [])].filter(Boolean).join(" · "))}" style="${c.revisao.descartado ? "background:#7f1d1d" : (c.revisao.nota_final ?? c.revisao.nota) >= 8 ? "background:#14532d" : ""}">${c.revisao.descartado ? "reprovado pelo revisor" : `revisor ${c.revisao.nota_final ?? c.revisao.nota}/10${(c.revisao.nota_final ?? c.revisao.nota) >= 8 ? " · aprovado" : ""}`}</span>` : ""}<small class="suave">${mm(c.segundos)} · da live em ${mm(ini)}${longo ? ` · ${c.trechos.length} partes` : ""}</small></div>
      ${c.por_que ? `<small class="suave">${esc(c.por_que)}</small>` : ""}
      <label style="margin:4px 0 0">Headline</label><input data-campo="headline" value="${esc(c.headline)}">
      <label style="margin:4px 0 0">Molde</label><select data-campo="molde">${moldes(longo ? "16:9" : "9:16").map((m) => `<option value="${esc(m.id)}" ${m.id === c.molde ? "selected" : ""}>${esc(m.nome)}</option>`).join("")}</select>
      <div class="acoes" style="margin-top:4px"><button class="b cinza" type="button" data-acao="trocar">Salvar e montar de novo</button>${c.pronto ? `<button class="b cinza" type="button" data-acao="pasta">Abrir na pasta</button>` : ""}</div>
      <label style="margin:6px 0 0">O que mudar neste vídeo?</label><textarea data-campo="pedido" rows="2" placeholder="ex.: começa 5 s antes; termina logo depois da risada; troca a headline por algo mais curioso"></textarea>
      <div class="acoes" style="margin-top:4px"><button class="b" type="button" data-acao="pedir">Pedir mudança à IA</button></div>
      ${c.pedidos.length ? `<ul class="pedidos">${c.pedidos.map((x) => `<li>${esc(x.texto)}${x.resposta ? ` → <i>${esc(x.resposta)}</i>` : ""}</li>`).join("")}</ul>` : ""}
    </div>`;
  }).join("");
}

async function cliqueGaleria(ev) {
  const b = ev.target.closest("button[data-acao]");
  if (!b) return;
  const card = b.closest(".corte"), id = card.dataset.id;
  try {
    // Editar: vai para o Estúdio e já abre a tela do editor com este vídeo, rolando até ela
    if (b.dataset.acao === "editar") { irParaSub("estudio"); await abrirEditor(id); return $("#cEditor")?.scrollIntoView({ behavior: "smooth", block: "start" }); }
    if (b.dataset.acao === "show") return verMontagem(id);
    if (b.dataset.acao === "pasta") return void (await pedir(urlLive(`/pasta?id=${encodeURIComponent(id)}`), { method: "POST" }));
    if (b.dataset.acao === "trocar") {
      atualizarCortes(await pedir(urlLive("/corte"), { method: "PUT", corpo: { id, headline: $("[data-campo=headline]", card).value, molde: $("[data-campo=molde]", card).value } }));
      return avisar("Montando de novo.");
    }
    if (b.dataset.acao === "pedir") {
      const texto = $("[data-campo=pedido]", card).value.trim();
      if (!texto) return avisar("Escreva o que mudar.");
      atualizarCortes(await pedir(urlLive("/ajustar"), { method: "POST", corpo: { id, texto } }));
      avisar("A IA está ajustando e o vídeo vai ser montado de novo.");
    }
  } catch (er) { alerta(er); }
}

// ---------- moldes do canal
function formMoldeCanal() {
  const opt = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}" ${k === sel ? "selected" : ""}>${esc(v)}</option>`).join("");
  const meus = cBase.moldes.filter((m) => m.proprio);
  return `<p class="suave" style="margin-top:0">Descreva o estilo do seu canal e a IA monta o molde, ou monte você mesmo. Ele aparece nos moldes acima.</p>
  <div class="conteudo" style="padding:0;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
    <div><label>Descreva para a IA</label><textarea id="cMIa" rows="4" placeholder="ex.: meu canal é de GTA RP, quero o jogo em cima e a minha cara embaixo, headline amarela com fundo preto o vídeo todo, legenda verde estilo karaokê"></textarea>
      <label>Partir do molde</label><select id="cMBase">${cBase.moldes.map((m) => `<option value="${esc(m.id)}">${esc(m.nome)}</option>`).join("")}</select>
      <div class="acoes"><button class="b" type="button" id="cMCriarIa">Criar com a IA</button></div>
      ${meus.length ? `<label>Seus moldes</label>${meus.map((m) => `<div class="linha-vid"><span style="flex:1">${esquema(m.layout, m.divisao, m.headline.mostrar)} ${esc(m.nome)}</span><button class="apagar-vid" type="button" data-apagar-molde="${esc(m.id)}" title="apagar">${ico("fechar")}</button></div>`).join("")}` : ""}</div>
    <div><label>Ou monte você: nome</label><input id="cMNome" placeholder="ex.: Meu canal GTA">
      <label>Tela</label><select id="cMLayout">${cBase.layouts.map((l) => `<option value="${l.id}">${esc(l.nome)}</option>`).join("")}</select>
      <label>Altura da parte de cima: <b id="cMDivV">45%</b></label><input type="range" id="cMDiv" min="25" max="75" value="45">
      <div class="linha2"><div><label>Headline: texto e fundo</label><div class="cor"><input type="color" id="cMHCor" value="#ffffff"><input type="color" id="cMHFundo" value="#f5a524"></div></div>
      <div><label>Headline fica (s, 0 = o vídeo todo)</label><input type="number" id="cMHSeg" min="0" max="600" value="4"></div></div>
      <div class="linha2"><div><label>Legenda</label><select id="cMLeg">${opt(cBase.legendas, "amarela")}<option value="">Sem legenda</option></select></div>
      <div><label>Fonte</label><select id="cMFonte"><option>Anton</option><option>Bebas Neue</option><option>Barlow</option></select></div></div>
      <label>Altura da legenda: <b id="cMPosV">62%</b></label><input type="range" id="cMPos" min="10" max="90" value="62">
      <label>Vídeo satisfatório</label><select id="cMSat">${opt(cBase.satisfatorios, "gradiente")}</select>
      <div class="acoes"><button class="b cinza" type="button" id="cMSalvar">Salvar molde</button></div></div>
  </div>`;
}

function ligarMoldeCanal() {
  const sec = $("#cMeusMoldes");
  sec.addEventListener("input", (ev) => { if (ev.target.id === "cMDiv") $("#cMDivV").textContent = `${ev.target.value}%`; if (ev.target.id === "cMPos") $("#cMPosV").textContent = `${ev.target.value}%`; });
  const depois = async (m, texto) => {
    cBase = await pedir("/cortes");
    const pedido = lerFormCortes();
    // o molde novo já entra marcado
    if (m.layout.startsWith("horizontal")) pedido.molde_longo = m.id; else pedido.moldes_verticais = [...new Set([...pedido.moldes_verticais, m.id])];
    await pedir(urlLive("/pedido"), { method: "PUT", corpo: pedido });
    await abrirLive(cAtual);
    avisar(texto);
  };
  sec.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    try {
      if (b.id === "cMCriarIa") {
        const t = $("#cMIa").value.trim();
        if (!t) return avisar("Descreva o estilo do seu canal.");
        b.disabled = true; b.textContent = "Criando…";
        const m = await pedir("/cortes/_moldes", { method: "POST", corpo: { ia: t, base: $("#cMBase").value } });
        await depois(m, `Molde "${m.nome}" criado e marcado.`);
      } else if (b.id === "cMSalvar") {
        const nome = $("#cMNome").value.trim();
        if (!nome) return avisar("Dê um nome ao molde.");
        const leg = $("#cMLeg").value;
        const m = await pedir("/cortes/_moldes", { method: "POST", corpo: { molde: { nome, layout: $("#cMLayout").value, divisao: Number($("#cMDiv").value) / 100, headline: { cor: $("#cMHCor").value.toUpperCase(), fundo: $("#cMHFundo").value.toUpperCase(), segundos: Number($("#cMHSeg").value), fonte: $("#cMFonte").value }, legenda: { mostrar: !!leg, estilo: leg || "amarela", fonte: $("#cMFonte").value, posicao: Number($("#cMPos").value) / 100 }, satisfatorio: $("#cMSat").value } } });
        await depois(m, `Molde "${m.nome}" salvo e marcado.`);
      } else if (b.dataset.apagarMolde) {
        if (!confirmar(b, "Apagar?")) return;
        await pedir(`/cortes/_moldes/${encodeURIComponent(b.dataset.apagarMolde)}`, { method: "DELETE" });
        cBase = await pedir("/cortes");
        await abrirLive(cAtual);
      }
    } catch (er) { alerta(er); b.disabled = false; if (b.id === "cMCriarIa") b.textContent = "Criar com a IA"; }
  });
}

// ---------- banco de vídeos satisfatórios da pessoa
function desenharBanco() {
  const l = cBase?.banco ?? [];
  $("#cBanco").innerHTML = l.length ? l.map((f) => `<div><video muted loop playsinline preload="metadata" src="/cortes/_satisfatorios/${encodeURIComponent(f)}"></video>${esc(f)} <button class="apagar-vid" type="button" data-apagar-sat="${esc(f)}" title="tirar do banco">${ico("fechar")}</button></div>`).join("") : '<small class="suave">Nenhum vídeo seu ainda. Sem eles, o satisfatório é gerado por código.</small>';
}
function ligarBanco() {
  desenharBanco();
  const solta = $("#cBancoSolta"), barra = $("#cBancoBarra");
  const enviarUm = (arq) => new Promise((ok, erro) => {
    const x = new XMLHttpRequest();
    x.open("PUT", `/cortes/_satisfatorios?arquivo=${encodeURIComponent(arq.name)}`);
    x.upload.onprogress = (ev) => { barra.style.width = `${(ev.loaded / ev.total) * 100}%`; };
    x.onload = () => { barra.style.width = "0"; try { const j = JSON.parse(x.responseText); if (x.status >= 400) throw new Error(j.erro); ok(j); } catch (er) { erro(er); } };
    x.onerror = () => erro(new Error("o envio caiu: tente de novo"));
    x.send(arq);
  });
  const enviar = async (arqs) => {
    for (const a of arqs) { try { cBase.banco = await enviarUm(a); desenharBanco(); } catch (er) { alerta(er); } }
    if (arqs.length) avisar(`${arqs.length} vídeo(s) no seu banco. Escolha "Meus vídeos" no molde ou um vídeo no editor do corte.`);
  };
  solta.onclick = () => { const i = document.createElement("input"); i.type = "file"; i.accept = "video/*"; i.multiple = true; i.onchange = () => enviar([...i.files]); i.click(); };
  solta.ondragover = (ev) => { ev.preventDefault(); solta.classList.add("sobre"); };
  solta.ondragleave = () => solta.classList.remove("sobre");
  solta.ondrop = (ev) => { ev.preventDefault(); solta.classList.remove("sobre"); enviar([...ev.dataTransfer.files]); };
  $("#cBanco").addEventListener("mouseover", (ev) => { if (ev.target.tagName === "VIDEO") ev.target.play().catch(() => {}); });
  $("#cBanco").addEventListener("mouseout", (ev) => { if (ev.target.tagName === "VIDEO") ev.target.pause(); });
  $("#cBanco").addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-apagar-sat]");
    if (!b || !confirmar(b, "Tirar?")) return;
    try { cBase.banco = await pedir(`/cortes/_satisfatorios/${encodeURIComponent(b.dataset.apagarSat)}`, { method: "DELETE" }); desenharBanco(); } catch (er) { alerta(er); }
  });
}

// ---------- molde automático, músicas e banco de cenas
function cardAuto(tipo, marcado) {
  const v = tipo === "v";
  return `<label class="card-molde auto"><input type="${v ? "checkbox" : "radio"}" name="${v ? "cMoldeV" : "cMoldeL"}" value="auto" ${marcado ? "checked" : ""}><span class="esquema ${v ? "" : "h"}" style="display:grid;place-items:center;background:#0f1d36;color:#ff9a9a;font:700 11px Barlow">IA</span><span><b>Automático</b><small>A IA escolhe o melhor molde para cada vídeo.${v ? " Se marcar outros junto, ela escolhe entre eles." : ""}</small></span></label>`;
}
function enviarArquivos(arqs, rota, barra, depois) {
  const um = (arq) => new Promise((ok, erro) => {
    const x = new XMLHttpRequest();
    x.open("PUT", `${rota}?arquivo=${encodeURIComponent(arq.name)}`);
    x.upload.onprogress = (ev) => { barra.style.width = `${(ev.loaded / ev.total) * 100}%`; };
    x.onload = () => { barra.style.width = "0"; try { const j = JSON.parse(x.responseText); if (x.status >= 400) throw new Error(j.erro); ok(j); } catch (er) { erro(er); } };
    x.onerror = () => erro(new Error("o envio caiu: tente de novo"));
    x.send(arq);
  });
  return (async () => { for (const a of arqs) { try { depois(await um(a)); } catch (er) { alerta(er); } } })();
}
function soltaMultipla(el, aceitar, enviar) {
  el.onclick = () => { const i = document.createElement("input"); i.type = "file"; i.accept = aceitar; i.multiple = true; i.onchange = () => enviar([...i.files]); i.click(); };
  el.ondragover = (ev) => { ev.preventDefault(); el.classList.add("sobre"); };
  el.ondragleave = () => el.classList.remove("sobre");
  el.ondrop = (ev) => { ev.preventDefault(); el.classList.remove("sobre"); enviar([...ev.dataTransfer.files]); };
}
let timerPlaylist = null;
function desenharMusicas(r) {
  const l = r?.lista ?? [];
  const pl = r?.playlist;
  $("#cMusLista").innerHTML = `${pl?.rodando ? `<b style="color:#3bff6b">Baixando a playlist…</b> ` : ""}${l.length ? `${l.length} música(s): ${l.slice(0, 6).map(esc).join(" · ")}${l.length > 6 ? " …" : ""}` : "Nenhuma música sua ainda."}`;
  clearTimeout(timerPlaylist);
  if (pl?.rodando) timerPlaylist = setTimeout(() => pedir("/cortes/_musicas").then(desenharMusicas).catch(() => {}), 3000);
}
function desenharCenas(r) {
  const l = r?.lista ?? [];
  $("#cCenas").innerHTML = l.length ? l.map((c) => `<div class="cena-item"><video muted loop playsinline preload="metadata" src="/cortes/_cenas/${encodeURIComponent(c.arquivo)}"></video><div><b>${esc(c.arquivo)}</b><small>${c.descricao ? esc(c.descricao) : "a IA olha quando você gerar os cortes"}</small></div><button class="apagar-vid" type="button" data-tirar-cena="${esc(c.arquivo)}" title="tirar do banco">${ico("fechar")}</button></div>`).join("") : '<small class="suave">Nenhuma cena ainda.</small>';
}
function ligarSomCenas() {
  pedir("/cortes/_musicas").then((r) => { desenharMusicas(r); if ($("#cMusPasta") && r?.pasta) $("#cMusPasta").value = r.pasta; }).catch(() => {});
  if ($("#cMusPastaOk")) $("#cMusPastaOk").onclick = async () => {
    try { const r = await pedir("/cortes/_musicas/pasta", { method: "POST", corpo: { pasta: $("#cMusPasta").value } }); desenharMusicas(r); avisar(`Usando as músicas de ${r.pasta}`); } catch (er) { alerta(er); }
  };
  pedir("/cortes/_cenas").then(desenharCenas).catch(() => {});
  $("#cMusica").addEventListener("change", (ev) => { $("#cMinhasMus").hidden = ev.target.value !== "minhas"; });
  $("#cBaixarPl").onclick = async () => {
    try { desenharMusicas(await pedir("/cortes/_musicas/playlist", { method: "POST", corpo: { link: $("#cPlaylist").value } })); avisar("Baixando sua playlist. As músicas aparecem aqui conforme chegam."); } catch (er) { alerta(er); }
  };
  soltaMultipla($("#cMusSolta"), "audio/*", (arqs) => enviarArquivos(arqs, "/cortes/_musicas", $("#cMusBarra"), desenharMusicas));
  soltaMultipla($("#cCenaSolta"), "video/*", (arqs) => enviarArquivos(arqs, "/cortes/_cenas", $("#cCenaBarra"), desenharCenas));
  $("#cCenas").addEventListener("mouseover", (ev) => { if (ev.target.tagName === "VIDEO") ev.target.play().catch(() => {}); });
  $("#cCenas").addEventListener("mouseout", (ev) => { if (ev.target.tagName === "VIDEO") ev.target.pause(); });
  $("#cCenas").addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-tirar-cena]");
    if (!b || !confirmar(b, "Tirar?")) return;
    try { desenharCenas(await pedir(`/cortes/_cenas/${encodeURIComponent(b.dataset.tirarCena)}`, { method: "DELETE" })); } catch (er) { alerta(er); }
  });
}


// ---------- agente ao vivo: assiste a live enquanto ela acontece e solta os cortes prontos aqui
let avTimer = null;
const avEstado = { conectando: "conectando na live…", gravando: "assistindo ao vivo", terminando: "live acabou, montando os últimos cortes", terminou: "terminou", parado: "parado", erro: "deu erro" };
$("#cAoVivoBtn").onclick = () => { $("nav button[data-aba=aovivo]")?.click(); };
// aba Ao vivo (na barra do topo): a tela das lives sendo assistidas, sem a lista de lives do lado
function abrirAbaAoVivo() { cAtual = null; desenharListaCortes(); abrirAoVivo(); }
async function abrirAoVivo() {
  clearTimeout(avTimer);
  fecharShowLive();
  $("#cPainel").removeAttribute("data-sub");
  $("#cPainel").innerHTML = `
  <div class="av-palco">
    <section class="passo av-agora" id="avAgora" hidden><div class="av-sec-topo"><h2><span class="av-pino">📌</span>Assistindo agora</h2><small class="miudo">a live que o AINCRAD está assistindo fica fixa aqui em cima</small></div><div id="avAgoraLista"></div></section>
    <section class="passo av-col av-lives-sec"><div class="av-sec-topo"><h2><span class="av-radar"></span>Lives</h2><small class="miudo">o agente olha a live a cada 2 minutos e corta sozinho o que vale</small></div>
      <details class="av-nova" id="avNova"><summary><span class="av-mais">＋</span>Assistir uma live nova</summary>
        <p class="miudo">O agente entra na live e, a cada 2 minutos, olha o que rolou. Quando acontece um momento que vale corte, ele monta o vertical na hora (câmera, agente diretor, legenda, B-roll) e continua assistindo.</p>
        <form id="avForm">
          <div class="linha2"><div><label>Link da live</label><input id="avLink" placeholder="https://www.youtube.com/watch?v=...  ou  twitch.tv/..." required></div>
          <div><label>Nome</label><input id="avNome" placeholder="ex.: gta6-ao-vivo"></div></div>
          <div class="linha2"><div><label>Exigência (nota mínima: 5 = muitos cortes, 6 = bons, 7 = só os muito bons)</label><input id="avForca" type="number" min="1" max="10" value="6"></div>
          <div><label>Máximo de cortes</label><input id="avMax" type="number" min="1" max="100" value="20"></div></div>
          <div class="linha2"><div><label>Nota mínima do corte pronto para postar (o revisor dá de 1 a 10)</label><input id="avNotaMin" type="number" min="1" max="10" value="8"></div><div></div></div>
          <label>O que você quer que vire corte (opcional)</label><input id="avTexto" placeholder="ex.: quando ele reagir ao trailer, quando o chat perguntar do lançamento">
          <label>Nomes difíceis (para a legenda acertar)</label><input id="avNomes" placeholder="ex.: Dava Jones, Lucia, Vice City">
          <label class="liga"><input type="checkbox" id="avBrolls" checked> B-rolls (o diretor põe cenas quando a fala cita algo)</label>
          <label class="liga"><input type="checkbox" id="avNet" checked> Buscar B-roll no YouTube quando não tiver no meu banco</label>
          <label>Duração mínima de cada corte (segundos; 0 = o que o momento pede)</label><input id="avMinDur" type="number" min="0" max="170" value="0">
          <div class="linha2"><div><label>Postar sozinho no YouTube</label><select id="avPostar"><option value="">não, só montar</option></select></div>
          <div><label>Vídeos por dia</label><input id="avPorDia" type="number" min="1" max="24" value="3"></div></div>
          <label>Postar sozinho no Instagram (mesmo horário; o PC precisa estar ligado na hora)</label><select id="avPostarIg"><option value="">não</option></select>
          <label>Música de fundo dos cortes</label><select id="avMusica"><option value="auto">Biblioteca do YouTube sem direito autoral (combina com o tema)</option><option value="minhas">Minhas músicas</option><option value="nenhuma">Sem música</option></select>
          <button class="av-btn comecar"><span class="av-ponto"></span>Começar a assistir</button>
        </form>
      </details>
      <div id="avLista"><small>carregando…</small></div>
    </section>
    <section class="passo av-col av-mesa-sec"><h2>Mesa de edição</h2>
      <p class="miudo">Quando o agente acha um momento na live, o corte aparece aqui e você vê ele sendo montado na hora.</p>
      <div id="avMesa"><small>Nenhum corte ainda: o agente está assistindo.</small></div>
    </section>
  </div>`;
  $("#avForm").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await pedir("/aovivo", { method: "POST", corpo: { link: $("#avLink").value, nome: $("#avNome").value, forca: Number($("#avForca").value), nota_min: Number($("#avNotaMin").value), max: Number($("#avMax").value), min_dur: Number($("#avMinDur").value), texto: $("#avTexto").value, nomes: $("#avNomes").value, brolls: $("#avBrolls").checked, internet: $("#avNet").checked, postar: $("#avPostar").value, postar_ig: $("#avPostarIg").value, por_dia: Number($("#avPorDia").value), musica: $("#avMusica").value } });
      $("#avLink").value = "";
      $("#avNova").open = false;
      atualizarAoVivo();
    } catch (er) { alerta(er); }
  };
  // os canais do YouTube conectados (aba Uploads)
  pedir("/uploads").then((u) => {
    const yt = (u.contas ?? []).filter((c) => c.rede === "youtube"), ig = (u.contas ?? []).filter((c) => c.rede === "instagram");
    $("#avPostar").insertAdjacentHTML("beforeend", yt.map((c) => `<option value="${esc(c.id)}">postar em ${esc(c.nome)}</option>`).join(""));
    $("#avPostarIg").insertAdjacentHTML("beforeend", ig.map((c) => `<option value="${esc(c.id)}">postar em @${esc(c.usuario || c.nome)}</option>`).join(""));
  }).catch(() => {});
  atualizarAoVivo();
}

const mmssAv = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
// a prévia: a live DE VERDADE, no player da própria plataforma (YouTube, Twitch, Kick), com o que o agente ouviu,
// o volume e a análise por cima. Sem player (arquivo do PC, site sem player): o quadro que o agente vê, a cada meio segundo.
const avQuadros = {}, avVistos = {};
function playerAoVivo(link) {
  let u; try { u = new URL(link); } catch { return null; }
  const h = u.hostname.replace(/^www\.|^m\./, ""), partes = u.pathname.split("/").filter(Boolean);
  if (h === "youtu.be" || h.endsWith("youtube.com")) {
    const id = h === "youtu.be" ? partes[0] : u.searchParams.get("v") || (["live", "embed", "shorts"].includes(partes[0]) ? partes[1] : null);
    return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&mute=1&playsinline=1&rel=0` : null;
  }
  if (h.endsWith("twitch.tv") && partes[0]) return `https://player.twitch.tv/?channel=${encodeURIComponent(partes[0])}&parent=${encodeURIComponent(location.hostname)}&muted=true&autoplay=true`;
  if (h.endsWith("kick.com") && partes[0]) return `https://player.kick.com/${encodeURIComponent(partes[0])}?muted=true&autoplay=true`;
  return null;
}
// o que o ninja diz no balão, pelo que o agente está fazendo agora
function falaNinja(v, novo) {
  if (novo) return "ACHEI UM CORTE!";
  if (v.estado === "conectando") return "entrando na live…";
  if (v.estado === "terminando") return "montando os últimos…";
  if (v.analisando) return "hmm… analisando!";
  if (v.clipes.some((c) => c.estado === "montando")) return "montando um corte!";
  return ["ouvindo tudo…", "de olho no chat…", "esperando o momento…"][Math.floor(Date.now() / 9000) % 3];
}
/** O corte que acabou de sair desta live (uma vez só por corte), para o balão comemorar e o aviso aparecer. */
function corteNovo(v) {
  if (!avVistos[v.nome]) { avVistos[v.nome] = new Set(v.clipes.map((c) => c.n)); return null; }
  const novo = v.clipes.filter((c) => !avVistos[v.nome]?.has(c.n)).at(-1);
  avVistos[v.nome] ??= new Set(v.clipes.map((c) => c.n));
  if (novo) avVistos[v.nome].add(novo.n);
  return novo;
}
function hudAoVivo(v, novo) {
  const fala = (v.fala ?? []).slice(-2);
  return `<div class="av-hud-topo"><span class="av-ao-vivo"><span class="av-ponto"></span>AO VIVO</span><span class="av-hud-tempo">${mmssAv(v.gravado_s)} assistidos · ouvi até ${mmssAv(v.transcrito_s)}</span>${v.analisando ? '<span class="av-hud-scan">◎ ANALISANDO</span>' : ""}</div>
    <div class="av-fala">${fala.map((f) => `<p><small>${mmssAv(f.t)}</small> ${esc(f.texto)}</p>`).join("") || "<p><small>ouvindo…</small></p>"}</div>
    ${novo ? `<div class="av-toast">✂ Corte novo: <b>${esc(novo.titulo)}</b> · nota ${novo.forca}</div>` : ""}`;
}
function tvAoVivo(v) {
  const pl = playerAoVivo(v.link);
  const tv = document.createElement("div");
  tv.className = "av-tv";
  if (pl) tv.innerHTML = `<iframe src="${esc(pl)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="live ao vivo"></iframe>`;
  else { tv.dataset.tv = v.nome; tv.innerHTML = `<img alt="" src="${avQuadros[v.nome] ?? ""}">`; }
  // os efeitos ficam fixos (não recomeçam a cada atualização): linhas de TV, a linha verde varrendo, a grade e os cantos da mira
  tv.insertAdjacentHTML("beforeend", `<div class="av-fx"><div class="av-linhas"></div><div class="av-grade-scan"></div><div class="ave-varre"></div><i class="av-canto c1"></i><i class="av-canto c2"></i><i class="av-canto c3"></i><i class="av-canto c4"></i></div>
    <div class="av-hud"></div><span class="ave-olha">lendo a fala…</span>`);
  return tv;
}

// ---------- o estúdio da live (igual ao Estúdio da aba Cortes): balão com o que o agente faz, o espadachim com a
// lupa, a live na TV com a linha verde, a onda da voz, os agentes e, embaixo, a live inteira numa linha do tempo
function balaoLive(v, novo) {
  if (novo) return "ACHEI UM CORTE!";
  if (v.estado === "conectando") return "ENTRANDO NA LIVE...";
  if (v.estado === "terminando") return "MONTANDO OS ÚLTIMOS CORTES...";
  if (v.analisando) return "ESCOLHENDO OS MELHORES MOMENTOS...";
  if (v.clipes.some((c) => c.estado === "montando")) return "MONTANDO UM CORTE...";
  return ["ASSISTINDO A LIVE...", "DE OLHO NO CHAT...", "ESPERANDO O MOMENTO..."][Math.floor(Date.now() / 9000) % 3];
}
function agentesLive(v) {
  const mont = v.clipes.find((c) => c.estado === "montando"), etapa = mont?.etapa;
  const prontos = v.clipes.some((c) => c.estado === "pronto"), lig = v.rodando;
  const passou = (id) => v.clipes.some((c) => c.estado === "pronto" || (c.estado === "montando" && AV_PASSOS.findIndex(([x]) => x === c.etapa) > AV_PASSOS.findIndex(([x]) => x === id)));
  const AG = [
    ["conexão", v.gravado_s > 0, lig && v.estado === "conectando"],
    ["transcrição", v.transcrito_s > 0, lig && v.estado === "gravando" && !v.analisando && !mont],
    ["empolgação", (v.volume ?? []).length > 0 || (v.energia ?? []).length > 0, false],
    ["câmera", passou("camera"), etapa === "camera"],
    ["diretor (IA)", v.procurado_ate_s > 0 || passou("dirigir"), !!v.analisando || etapa === "dirigir"],
    ["montagem", prontos, etapa === "montar" || etapa === "analisar"],
  ];
  return AG.map(([nome, ok, ativo]) => `<span class="ave-ag ${ativo ? "ativo" : ok ? "ok" : ""}"><i>${ativo ? "" : ok ? "✓" : ""}</i>${nome}</span>`).join("");
}
function estudioLive(card, v, novo) {
  const bal = card.querySelector(".ave-balao");
  if (bal) {
    const t = balaoLive(v, novo), sub = String(v.log.at(-1) ?? "").replace(/^\d{1,2}:\d{2}(:\d{2})?\s+/, "").trim();
    const b = bal.querySelector("b");
    if (b.textContent !== t) { b.textContent = t; bal.classList.remove("pop"); void bal.offsetWidth; bal.classList.add("pop"); }
    bal.querySelector("small").textContent = sub;
    bal.classList.toggle("festa", !!novo);
  }
  const ninja = card.querySelector(".ave-ninja");
  if (ninja) { ninja.dataset.lupa = v.analisando ? "rapida" : "1"; if (novo) ninja.dataset.festa = String(Date.now()); }
  const tv = card.querySelector(".av-tv");
  if (tv) tv.classList.toggle("analisando", !!v.analisando);
  const onda = card.querySelector(".ave-onda");
  if (onda) {
    const vol = (v.volume ?? []).slice(-60);
    onda.innerHTML = Array.from({ length: 60 }, (_, i) => { const d = vol[i - (60 - vol.length)]; return d == null ? "<i></i>" : `<i style="height:${Math.max(6, Math.min(100, (d + 60) * 2))}%" class="${d > -18 ? "alto" : ""}"></i>`; }).join("") + "<b></b>";
  }
  const sob = card.querySelector(".ave-sob");
  if (sob) sob.innerHTML = `<span>${esc(v.titulo || v.nome)}</span><span>${mmssAv(v.gravado_s)} assistidos · IA olhou até ${mmssAv(v.procurado_ate_s ?? 0)}</span>`;
  const ag = card.querySelector(".ave-agentes");
  if (ag) ag.innerHTML = agentesLive(v);
  linhaLive(card.querySelector(".ave-linha"), v);
}
/** A live inteira como linha do tempo: a onda de empolgação, os picos com etiqueta amarela, até onde a IA olhou
 *  (caixa tracejada) e os cortes caindo na faixa de baixo. */
function linhaLive(cv, v) {
  if (!cv || !cv.clientWidth) return;
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = 190;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const E = 92, D = W - 14, dur = Math.max(60, v.gravado_s || 0), X = (s) => E + (Math.min(s, dur) / dur) * (D - E);
  const O = { y: 50, h: 70 }, C = { y: 140, h: 28 };
  ctx.font = "600 12px Barlow, sans-serif"; ctx.textBaseline = "middle"; ctx.textAlign = "left";
  ctx.fillStyle = "#8b93a7"; ctx.fillText("Empolgação", 6, O.y + O.h / 2); ctx.fillText("Cortes", 6, C.y + C.h / 2);
  // marcas de tempo
  ctx.strokeStyle = "rgba(255,255,255,.07)"; ctx.lineWidth = 1; ctx.textAlign = "center"; ctx.fillStyle = "#6b7287";
  for (let k = 0; k <= 4; k++) { const s = (dur * k) / 4, x = X(s); ctx.beginPath(); ctx.moveTo(x, O.y - 6); ctx.lineTo(x, C.y + C.h); ctx.stroke(); ctx.fillText(mmssAv(s), Math.min(D - 16, Math.max(E + 14, x)), O.y - 14); }
  // a onda: uma barra a cada 10 s
  const en = v.energia ?? [];
  if (en.length) {
    const bw = Math.max(1.5, ((D - E) / (dur / 10)) - 1);
    const vivos = en.filter((d) => d > -70), lo = Math.min(...vivos, -40), hi = Math.max(...vivos, lo + 6);
    en.forEach((d, i) => { const k = Math.max(0.06, Math.min(1, 0.1 + 0.9 * Math.pow((d - lo) / (hi - lo), 1.6))), h = k * O.h, x = X(i * 10); ctx.fillStyle = `hsl(${140 - k * 15},${70 + k * 25}%,${35 + k * 25}%)`; ctx.fillRect(x, O.y + (O.h - h) / 2, bw, h); });
    // os picos: os 3 mais altos, longe um do outro
    const media = en.filter((d) => d > -60).reduce((a, b, _, l) => a + b / l.length, 0);
    const picos = [];
    [...en.keys()].sort((a, b) => en[b] - en[a]).forEach((i) => { if (picos.length < 3 && en[i] > media + 5 && picos.every((p) => Math.abs(p - i) * 10 > dur / 6)) picos.push(i); });
    picos.forEach((i) => { const x = X(i * 10 + 5); pilulaLinha(ctx, x, 6, `pico ${mmssAv(i * 10)}`, "#ffd400"); ctx.fillStyle = "#ffd400"; ctx.beginPath(); ctx.moveTo(x - 5, O.y - 4); ctx.lineTo(x + 5, O.y - 4); ctx.lineTo(x, O.y + 4); ctx.fill(); });
  } else { ctx.fillStyle = "#4b5263"; ctx.textAlign = "left"; ctx.fillText(v.rodando ? "a onda aparece assim que o primeiro minuto for ouvido…" : "(a onda de empolgação aparece nas lives assistidas a partir de agora)", E + 8, O.y + O.h / 2); }
  // até onde a IA já olhou: a caixa tracejada amarela
  const ia = Math.min(dur, v.procurado_ate_s ?? 0);
  if (ia > 0) { ctx.strokeStyle = "#ffd400"; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.strokeRect(E - 2, O.y - 4, X(ia) - E + 4, C.y + C.h - O.y + 8); ctx.setLineDash([]); }
  // os cortes
  const COR = { pronto: "#3bff6b", montando: "#ffd400", "na fila": "#7c8499", erro: "#ff3d6e", cancelado: "#3a3f4d" };
  ctx.fillStyle = "rgba(255,255,255,.04)"; ctx.fillRect(E, C.y, D - E, C.h);
  v.clipes.forEach((c) => {
    if (c.de > dur) return;
    const x = X(c.de), w = Math.max(6, X(c.ate) - x);
    ctx.fillStyle = COR[c.estado] ?? "#7c8499"; rrLinha(ctx, x, C.y + 3, w, C.h - 6, 5); ctx.fill();
    ctx.fillStyle = "#0b0b0e"; ctx.font = "700 11px Barlow, sans-serif"; ctx.textAlign = "center"; if (w > 18) ctx.fillText(`#${c.n}`, x + w / 2, C.y + C.h / 2 + 1);
  });
  // onde a live está agora
  if (v.rodando) { const x = X(v.gravado_s); ctx.fillStyle = "#ff3d6e"; ctx.fillRect(x - 1.5, O.y - 8, 3, C.y + C.h - O.y + 12); pilulaLinha(ctx, Math.min(D - 30, x), C.y + C.h + 4, "AO VIVO", "#ff3d6e", "#fff"); }
}
function rrLinha(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function pilulaLinha(ctx, x, y, txt, cor, corTxt = "#111") {
  ctx.font = "700 11px Barlow, sans-serif";
  const w = ctx.measureText(txt).width + 14, x0 = Math.max(2, Math.min(ctx.canvas.clientWidth - w - 2, x - w / 2));
  ctx.fillStyle = cor; rrLinha(ctx, x0, y, w, 18, 9); ctx.fill();
  ctx.fillStyle = corTxt; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, x0 + w / 2, y + 9.5);
}
window.addEventListener("resize", () => { clearTimeout(window.__avRz); window.__avRz = setTimeout(() => document.querySelectorAll(".av-live").forEach((card) => { const v = AV_ULTIMO[card.dataset.live]; if (v) linhaLive(card.querySelector(".ave-linha"), v); }), 150); });
const AV_ULTIMO = {};
// ---------- o show da montagem (o mesmo do Estúdio) dentro da tela Ao vivo: cada corte da live é um projeto de
// cortes; o show abre no lugar da TV (a live continua carregada por trás, sem recarregar) e passa a montagem dele.
const AV_SHOW = { card: null, projeto: null, vistos: new Map(), auto: (() => { try { return localStorage.getItem("aincrad-show-auto") !== "0"; } catch { return true; } })() };
async function showNaLive(card, projeto) {
  fecharShowLive();
  try {
    if (!cBase) cBase = await pedir("/cortes");
    const e = await pedir(`/cortes/${encodeURIComponent(projeto)}`);
    const c = e.cortes.find((x) => x.pronto) ?? e.cortes[0];
    if (!c) return avisar("Esse corte ainda não tem vídeo.");
    if (!card.isConnected) return;
    const palco = card.querySelector(".ave-palco"), box = document.createElement("div");
    box.className = "ave-show";
    box.innerHTML = `<div class="ave-show-topo"><span class="ave-show-tag">✂ SHOW DA MONTAGEM</span><b>${esc(c.titulo ?? projeto)}</b><button class="b cinza" type="button" data-ave-fechar>${ico("fechar")}Voltar para a live</button></div>${showHTML()}`;
    palco.append(box); palco.classList.add("com-show");
    Object.assign(AV_SHOW, { card, projeto });
    cAtual = projeto; // o show lê o projeto do corte (geometria, palavras, vídeo)
    ligarShow();
    $("#cShowEditar").onclick = () => { fecharShowLive(); clearTimeout(avTimer); irParaCortes(); abrirLive(projeto); };
    $("#cShowCheia").onclick = () => telaCheia(box.querySelector(".show"), $("#cShowCheia"));
    box.querySelector("[data-ave-fechar]").onclick = fecharShowLive;
    atualizarShow(e);
    verMontagem(c.id);
    box.scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (er) { fecharShowLive(); alerta(er); }
}
function fecharShowLive() {
  if (!AV_SHOW.card) return;
  const palco = AV_SHOW.card.querySelector(".ave-palco");
  try { SHOW.final?.pause(); SHOW.vivo?.pause(); } catch {}
  cancelAnimationFrame(SHOW.raf);
  Object.assign(SHOW, { raf: 0, e: null, cena: null, fila: [], live: null, chave: null, vivo: null, final: null });
  palco?.querySelector(".ave-show")?.remove(); palco?.classList.remove("com-show");
  if (cAtual === AV_SHOW.projeto) cAtual = null;
  AV_SHOW.card = null; AV_SHOW.projeto = null;
}
/** Som da live: o player volta com ou sem áudio (cada site tem o seu jeito de pedir). */
function somLive(card, botao) {
  const f = card.querySelector(".av-tv iframe");
  if (!f) return avisar("Essa live não tem player com som aqui.");
  const ligar = card.dataset.som !== "1";
  card.dataset.som = ligar ? "1" : "";
  f.src = f.src.replace(/([?&])mute=[01]/, `$1mute=${ligar ? 0 : 1}`).replace(/([?&])muted=(true|false)/, `$1muted=${ligar ? "false" : "true"}`);
  botao.innerHTML = `${ico(ligar ? "som" : "mudo")}Som`;
}
// o ninja assistindo: um laço só desenha todos (pixel art do show, com a lupa varrendo a tela)
(function lacoNinjas() {
  const t = performance.now() / 1000;
  if (typeof ninjaShow === "function") document.querySelectorAll(".av-ninja").forEach((cv) => {
    const ctx = cv.getContext("2d"), festa = Date.now() - Number(cv.dataset.festa || 0) < 4000;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.beginPath(); ctx.ellipse(45, 106, 36, 6, 0, 0, Math.PI * 2); ctx.fill();
    ninjaShow(ctx, 4, 20, 6, festa ? "comemora" : cv.dataset.pose || "parado", cv.dataset.lupa === "rapida" ? t * 2.4 : t, !festa);
  });
  requestAnimationFrame(lacoNinjas);
})();
// sem player: troca o quadro sem piscar (carrega a imagem nova por trás e só então mostra)
setInterval(() => {
  document.querySelectorAll(".av-tv[data-tv]").forEach((tv) => {
    const nome = tv.dataset.tv, img = new Image();
    img.onload = () => { avQuadros[nome] = img.src; const el = tv.querySelector("img"); if (el) el.src = img.src; };
    img.src = `/aovivo/${encodeURIComponent(nome)}/quadro?t=${Date.now()}`;
  });
}, 500);

const AV_ICO = {
  parar: '<svg viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="3" width="10" height="10" rx="2" fill="currentColor"/></svg>',
  lixo: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v4.5M9.2 6.5v4.5"/></svg>',
  link: '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 013.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 014.5 9l1-1"/></svg>',
};
const AV_COR_ESTADO = { conectando: "ciano", gravando: "vivo", terminando: "amarelo", terminou: "cinza", parado: "cinza", erro: "erro" };
// chip de nota com − e + (live rodando: muda na hora; parada: só mostra)
function chipNota(v, campo, rotulo, padrao, dica) {
  const val = (campo === "forca" ? v.opcoes?.forca : v.opcoes?.notaMinima) ?? padrao;
  if (!v.rodando) return `<span class="av-chip" title="${esc(dica)}"><small>${rotulo}</small><b>${val}</b></span>`;
  const b = (d, txt, off) => `<button class="av-exig-b" data-av-exig="${esc(v.nome)}" data-campo="${campo}" data-d="${d}" ${off ? "disabled" : ""}>${txt}</button>`;
  return `<span class="av-chip av-exig" title="${esc(dica)}"><small>${rotulo}</small><span class="av-exig-ctl">${b(-1, "−", val <= 1)}<b>${val}</b>${b(1, "+", val >= 10)}</span></span>`;
}
function cabecaLive(v) {
  const prontos = v.clipes.filter((c) => c.estado === "pronto").length, fila = v.clipes.filter((c) => c.estado === "montando" || c.estado === "na fila").length;
  const redes = [v.opcoes?.postar?.conta && "YouTube", v.opcoes?.postar?.instagram && "Instagram"].filter(Boolean);
  return `<div class="av-cab">
      <div class="av-titulo"><b>${v.rodando ? '<span class="av-ponto"></span>' : ""}${esc(v.nome)}</b><span class="av-estado ${AV_COR_ESTADO[v.estado] ?? "cinza"}">${esc(avEstado[v.estado] ?? v.estado)}</span></div>
      <div class="av-acoes">${v.rodando ? `<button class="av-btn parar" data-av-parar="${esc(v.nome)}" title="para a gravação e cancela o corte em montagem e a fila (os prontos ficam)">${AV_ICO.parar}<span>Parar</span></button>` : ""}<button class="av-btn excluir" data-av-apagar="${esc(v.nome)}" title="para a live (se estiver rodando) e apaga a gravação, o histórico e os cortes que ela fez">${AV_ICO.lixo}<span>Excluir tudo</span></button></div>
    </div>
    ${v.erro && !v.gravado_s ? `<p class="av-erro">${esc(v.erro)}</p>` : ""}`;
}
function chipsLive(v) {
  const prontos = v.clipes.filter((c) => c.estado === "pronto").length, fila = v.clipes.filter((c) => c.estado === "montando" || c.estado === "na fila").length;
  const redes = [v.opcoes?.postar?.conta && "YouTube", v.opcoes?.postar?.instagram && "Instagram"].filter(Boolean);
  return `<div class="av-chips">
      <span class="av-chip"><small>assistido</small><b>${mmssAv(v.gravado_s)}</b></span>
      <span class="av-chip"><small>IA olhou até</small><b>${mmssAv(v.procurado_ate_s ?? 0)}</b></span>
      ${chipNota(v, "forca", "exigência", 6, "nota mínima do MOMENTO para virar corte: muda na hora, sem reiniciar a live (baixar também corta os momentos que a IA já viu e agora passam)")}
      ${chipNota(v, "nota_min", "nota mín. p/ postar", 8, "nota mínima que o revisor dá ao CORTE PRONTO para ele ir sozinho para a postagem: muda na hora (baixar também posta os prontos que agora passam)")}
      <span class="av-chip ${prontos ? "ok" : ""}"><small>cortes prontos</small><b>${prontos}</b></span>
      ${fila ? `<span class="av-chip quente"><small>montando/na fila</small><b>${fila}</b></span>` : ""}
      ${redes.map((r) => `<span class="av-chip rede ${r === "YouTube" ? "yt" : "ig"}"><small>posta sozinho</small><b>${r}</b></span>`).join("")}
      <a class="av-link" href="${esc(v.link)}" target="_blank" rel="noopener">${AV_ICO.link}${esc(v.link.replace(/^https?:\/\/(www\.)?/, ""))}</a>
    </div>`;
}
// uma linha do log do agente, colorida pelo que ela diz
function linhaLog(s, forca, nova) {
  const m = String(s).match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s([\s\S]*)$/);
  const hora = m ? m[1] : "", resto = m ? m[2] : String(s), sub = /^\s{2}/.test(resto), txt = resto.trim();
  const nota = txt.match(/nota (\d+)/);
  let tipo = "", ico = "›", corpo = esc(txt);
  if (nota) {
    const n = Number(nota[1]), vale = n >= forca;
    tipo = vale ? "vale" : "viu"; ico = "◉";
    const vm = txt.match(/^a IA viu (\S+) nota \d+:?\s*([\s\S]*)$/);
    corpo = vm ? `<span class="av-l-trecho">${esc(vm[1])}</span><span class="av-nota ${vale ? "boa" : ""}">${n}</span>${esc(vm[2])}` : corpo.replace(/nota \d+/, `<span class="av-nota ${vale ? "boa" : ""}">${n}</span>`);
  } else if (/nada que valha/i.test(txt)) { tipo = "nada"; ico = "·"; }
  else if (/erro|não consegui|falhou|à força|caiu/i.test(txt)) { tipo = "erro"; ico = "✕"; }
  else if (/parado|parou|terminou|cancelad/i.test(txt)) { tipo = "fim"; ico = "■"; }
  else if (/conectando|começando|entrando/i.test(txt)) { tipo = "info"; ico = "⏵"; }
  else if (/corte|montad|pronto|postad|agend|na fila|achei/i.test(txt)) { tipo = "ok"; ico = "✂"; }
  return `<div class="av-l ${tipo} ${sub ? "sub" : ""} ${nova ? "nova" : ""}"><time>${esc(hora)}</time><i>${ico}</i><span>${corpo}</span></div>`;
}
const avLogVisto = {};
// a coluna ao lado da live: cada corte achado nela, do mais novo para o mais velho
const AV_SIT = { pronto: ["pronto", "ok"], montando: ["montando", "quente"], "na fila": ["na fila", "fila"], erro: ["erro", "erro"], cancelado: ["cancelado", "cinza"] };
function cortesDaLive(v) {
  const cs = [...v.clipes].sort((a, b) => b.n - a.n), prontos = cs.filter((c) => c.estado === "pronto").length;
  const topo = `<div class="avc-topo"><b>Cortes desta live</b><span>${prontos} pronto${prontos === 1 ? "" : "s"}${cs.length > prontos ? ` · ${cs.length - prontos} outro${cs.length - prontos === 1 ? "" : "s"}` : ""}</span></div>`;
  if (!cs.length) return `${topo}<div class="avc-vazio"><div class="avc-radar"></div><p>${v.rodando ? "Assistindo… o primeiro corte aparece aqui assim que a IA achar um momento bom." : "Nenhum corte saiu desta live."}</p></div>`;
  return topo + `<div class="avc-lista">${cs.map((c) => {
    const [txt, cor] = AV_SIT[c.estado] ?? [c.estado, "cinza"];
    const capa = c.estado === "pronto" ? `<img loading="lazy" src="/cortes/${encodeURIComponent(c.projeto)}/capa?id=v01&v=${c.n}" alt="" onerror="this.remove()">` : c.estado === "montando" ? '<i class="avc-gira"></i>' : "";
    const nota = c.nota != null ? `<span class="avc-nota ${c.nota >= (v.opcoes?.notaMinima ?? 8) ? "boa" : ""}" title="nota do revisor">★ ${c.nota}</span>` : `<span class="avc-nota" title="nota do momento">◉ ${c.forca}</span>`;
    return `<button class="avc-item ${cor}" ${c.estado === "pronto" ? `data-av-show="${esc(c.projeto)}" title="ver o show da montagem deste corte"` : "disabled"}>
      <span class="avc-capa">${capa}<em>#${c.n}</em></span>
      <span class="avc-txt"><b>${esc(c.titulo)}</b><small>${mmssAv(c.de)}–${mmssAv(c.ate)}${c.estado === "montando" && c.etapa ? ` · ${esc(c.etapa)}` : ""}</small>
        <span class="avc-linha">${nota}<span class="avc-sit ${cor}">${txt}</span></span></span></button>`;
  }).join("")}</div>`;
}
function terminalLive(card, v) {
  const corpo = card.querySelector(".av-term-corpo"), sig = `${v.log.length}|${v.log.at(-1) ?? ""}`;
  const st = card.querySelector(".av-term-status");
  st.className = `av-term-status ${v.analisando ? "scan" : v.rodando ? "on" : ""}`;
  st.textContent = v.analisando ? "analisando" : v.rodando ? "online" : "offline";
  const cursor = card.querySelector(".av-term-cursor span");
  if (cursor) cursor.textContent = v.rodando ? falaNinja(v, null).replace(/!$/, "") : "agente desligado";
  if (corpo.dataset.sig === sig) return;
  const fim = corpo.scrollTop + corpo.clientHeight >= corpo.scrollHeight - 24;
  const linhas = v.log.slice(-60), antes = avLogVisto[v.nome];
  corpo.innerHTML = linhas.map((s, i) => linhaLog(s, v.opcoes?.forca ?? 6, antes != null && i >= linhas.length - (v.log.length - antes))).join("");
  avLogVisto[v.nome] = v.log.length;
  corpo.dataset.sig = sig;
  if (fim || antes == null) corpo.scrollTop = corpo.scrollHeight;
}
async function atualizarAoVivo() {
  clearTimeout(avTimer);
  const lista = $("#avLista");
  if (!lista) return;
  try {
    const l = await pedir("/aovivo");
    if (!l.length && $("#avNova")) $("#avNova").open = true;
    $("#avAgora").hidden = !l.some((v) => v.rodando || v.estado === "terminando");
    if (!l.length) lista.innerHTML = "<small>Nenhuma live ainda. Abra “Assistir uma live nova”.</small>";
    else {
      // cada live é um cartão fixo: o player nunca recarrega, só o texto e o painel por cima mudam
      const agora = $("#avAgoraLista");
      [...lista.children, ...agora.children].forEach((x) => { if (!x.dataset?.live || !l.some((v) => v.nome === x.dataset.live)) x.remove(); });
      l.forEach((v) => {
        let card = [...lista.children, ...agora.children].find((x) => x.dataset.live === v.nome);
        if (!card) {
          card = document.createElement("div");
          card.className = "av-live"; card.dataset.live = v.nome;
          card.innerHTML = `<div class="av-corpo"></div>
            <div class="ave-palco"><div class="ave-esq"><div class="ave-balao"><b></b><small></small></div><canvas class="av-ninja ave-ninja" width="132" height="112" data-pose="parado" data-lupa="1"></canvas></div>
              <div class="ave-dir"><div class="av-tv-lugar"></div><div class="ave-onda" title="volume da voz nos últimos segundos (grito, empolgação)"></div><div class="ave-sob"></div></div></div>
            <div class="ave-agentes"></div>
            <div class="ave-ctl"><button class="b ave-som" type="button">${ico("mudo")}Som</button><button class="b cinza ave-cheia" type="button">${ico("cheia")}Tela cheia</button><a class="b cinza ave-abrir" href="${esc(v.link)}" target="_blank" rel="noopener">${AV_ICO.link}Abrir a live</a><button class="b ave-ver" type="button">${ico("tocar")}Ver o show da montagem</button><label class="ave-auto"><input type="checkbox" class="ave-auto-cb" ${AV_SHOW.auto ? "checked" : ""}> passar o show sozinho quando sair um corte</label></div>
            <details class="ave-det"><summary>Detalhes: os agentes e o que a IA viu</summary><div class="ave-chips"></div>
              <div class="av-term"><div class="av-term-topo"><i></i><i></i><i></i><b>agente@aincrad</b><small>${esc(v.nome)}</small><span class="av-term-status"></span></div>
              <div class="av-term-corpo"></div><div class="av-term-cursor"><b>❯</b><span></span><u></u></div></div></details>
            <canvas class="ave-linha"></canvas><aside class="av-meus"></aside>`;
          card.querySelector(".ave-som").onclick = (ev) => somLive(card, ev.currentTarget);
          card.querySelector(".ave-cheia").onclick = (ev) => { telaCheia(card.querySelector(".ave-palco"), null); };
          card.querySelector(".ave-ver").onclick = () => { const v = AV_ULTIMO[card.dataset.live], c = v && [...v.clipes].reverse().find((x) => x.estado === "pronto"); if (!c) return avisar("Ainda não saiu nenhum corte desta live: o show passa assim que o primeiro ficar pronto."); showNaLive(card, c.projeto); };
          card.querySelector(".ave-auto-cb").onchange = (ev) => { AV_SHOW.auto = ev.target.checked; document.querySelectorAll(".ave-auto-cb").forEach((x) => (x.checked = AV_SHOW.auto)); try { localStorage.setItem("aincrad-show-auto", AV_SHOW.auto ? "1" : "0"); } catch {} };
        }
        const mostra = v.rodando || v.estado === "terminando";
        // a live sendo assistida fica fixa em cima (Assistindo agora); as outras vão para a lista
        const destino = mostra ? agora : lista;
        if (card.parentElement !== destino) { destino.append(card); card.querySelector(".ave-det").open = !mostra; }
        const lugar = card.querySelector(".av-tv-lugar");
        card.classList.toggle("ligada", mostra);
        if (mostra && !lugar.firstChild) lugar.append(tvAoVivo(v));
        if (!mostra && lugar.firstChild) lugar.innerHTML = "";
        const novo = corteNovo(v);
        const hud = lugar.querySelector(".av-hud");
        if (hud) hud.innerHTML = hudAoVivo(v, novo);
        AV_ULTIMO[v.nome] = v;
        card.querySelector(".av-corpo").innerHTML = cabecaLive(v);
        card.querySelector(".ave-chips").innerHTML = chipsLive(v);
        const meus = card.querySelector(".av-meus"), sigM = JSON.stringify(v.clipes.map((c) => [c.n, c.estado, c.etapa, c.nota]));
        if (meus && meus.dataset.sig !== sigM) { meus.innerHTML = cortesDaLive(v); meus.dataset.sig = sigM; }
        terminalLive(card, v);
        estudioLive(card, v, novo);
        for (const c of v.clipes) {
          const k = `${v.nome}:${c.n}`, antes = AV_SHOW.vistos.get(k);
          AV_SHOW.vistos.set(k, c.estado);
          if (antes && antes !== "pronto" && c.estado === "pronto" && mostra && AV_SHOW.auto && !AV_SHOW.card) showNaLive(card, c.projeto);
        }
      });
      // a ordem que o servidor manda (as ligadas primeiro, depois as mais novas)
      // (só mexe se estiver fora do lugar: mover o cartão recarrega o player da live e ela pisca)
      for (const box of [agora, lista]) {
        const quero = l.map((v) => [...box.children].find((x) => x.dataset?.live === v.nome)).filter(Boolean);
        const tem = [...box.children].filter((x) => x.dataset?.live);
        if (quero.some((c, i) => tem[i] !== c)) quero.forEach((c) => box.append(c));
      }
    }
    desenharMesa(l);
    if (l.some((v) => v.rodando || v.estado === "terminando")) avTimer = setTimeout(atualizarAoVivo, 3000);
  } catch (er) { lista.innerHTML = `<small>${esc(er.message ?? er)}</small>`; }
}

// ---------- mesa de edição: cada corte achado na live, sendo montado na frente da pessoa
const AV_PASSOS = [["analisar", "reanalisando o trecho"], ["camera", "achando a câmera"], ["dirigir", "agente diretor"], ["montar", "montando o vídeo"]];
const AV_CURSORES = [["diretor", "#f43f5e"], ["legenda", "#facc15"], ["b-roll", "#22d3ee"], ["corte", "#a78bfa"]];
const AV_SETAS = ["rosto aqui", "corta aqui", "zoom na palavra", "legenda no meio", "b-roll entra aqui", "headline em cima", "segue o nariz", "momento forte"];
const avMesaSig = {};
function cartaoMesa(v, c) {
  const k = `${v.nome}:${c.n}`;
  const t0 = Math.max(0, (c.de ?? 0) - (c.base ?? c.de ?? 0));
  const quadro = c.base != null ? `/cortes/${encodeURIComponent(c.projeto)}/quadro?t=${(t0 + Math.min(3, (c.ate - c.de) / 3)).toFixed(1)}` : `/aovivo/${encodeURIComponent(v.nome)}/quadro?t=${c.n}`;
  const passo = AV_PASSOS.findIndex(([id]) => id === c.etapa);
  const topo = `<div class="av-mesa-topo"><b>${esc(c.titulo)}</b><small>${esc(v.nome)} · ${mmssAv(c.de)}–${mmssAv(c.ate)} · nota ${c.forca}</small></div>`;
  if (c.estado === "pronto") return `<div class="av-mesa pronto" data-k="${esc(k)}">${topo}
    <div class="av-pronto"><video src="/cortes/${encodeURIComponent(c.projeto)}/video?id=v01&v=${c.n}" controls preload="metadata"></video>
    <div><p class="miudo">${esc(c.motivo)}</p><button class="b2" data-av-abrir="${esc(c.projeto)}">editar no editor</button></div></div></div>`;
  if (c.estado !== "montando") return `<div class="av-mesa mini ${esc(c.estado.replace(" ", "-"))}" data-k="${esc(k)}">${topo}<small class="av-etq">${c.estado === "na fila" ? "na fila: monta assim que o anterior acabar" : c.estado === "cancelado" ? "cancelado" : `erro: ${esc((c.erro ?? "").slice(0, 120))}`}</small></div>`;
  // montando: cada etapa mostra o que está acontecendo de verdade (a mesa liga os dados reais do corte)
  const etapa = c.etapa ?? "analisar";
  const AVISO = { analisar: "ouvindo o trecho e transcrevendo a fala…", camera: "achando a câmera do streamer…", dirigir: "agente diretor lendo a fala e decidindo os planos…", montar: "montando: cada decisão do diretor entrando no vídeo" };
  return `<div class="av-mesa montando e-${esc(etapa)} ${avMesaSig[k] ? "" : "chegou"}" data-k="${esc(k)}" data-live="${esc(v.nome)}" data-n="${c.n}" data-etapa="${esc(etapa)}">${topo}
    <div class="av-bancada">
      <div class="av-tela"><img src="${quadro}" alt="">
        <div class="av-scan"></div>
        <div class="av-onda">${Array.from({ length: 24 }, (_, i) => `<i style="animation-delay:${(i * 0.07).toFixed(2)}s"></i>`).join("")}</div>
        <div class="av-caixa"><span>câmera do streamer</span></div>
        <div class="av-alvo"></div>
        <div class="av-fala-diretor"></div>
        <div class="av-cursor" style="--cor:#f43f5e;left:46%;top:40%"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 2l7 19 2.5-7.5L20 11z" fill="#f43f5e" stroke="#000" stroke-width="1.5" stroke-linejoin="round"/></svg><span>${etapa === "camera" ? "câmera" : etapa === "dirigir" ? "diretor" : "edição"}</span></div>
        <svg class="av-seta" viewBox="0 0 200 120"><path d="M10 100 Q 90 10 185 40" /><polygon points="185,40 170,32 174,48" /></svg><span class="av-seta-txt"></span>
        <div class="av-aviso">${AVISO[etapa] ?? ""}</div>
      </div>
      <div class="av-vertical">
        <div class="av-v-rosto ${["camera", "dirigir", "montar"].includes(etapa) ? "on" : ""}" style="background-image:url('${quadro}')"></div>
        <div class="av-v-headline ${["dirigir", "montar"].includes(etapa) ? "on" : ""}">${esc(c.headline || c.titulo)}</div>
        <div class="av-v-broll"></div>
        <div class="av-v-legenda ${etapa === "montar" ? "on" : ""}"><span></span></div>
        <div class="av-v-extra"></div>
      </div>
    </div>
    <div class="av-passos">${AV_PASSOS.map(([, nome], i) => `<span class="${i < passo ? "feito" : i === passo ? "agora" : ""}">${i < passo ? "✓" : i === passo ? "●" : "○"} ${nome}</span>`).join("")}</div>
    <div class="av-linha">${c.base != null ? `<div class="av-tira" style="background-image:url('/cortes/${encodeURIComponent(c.projeto)}/tira')"></div>` : ""}<div class="av-faixas"></div><i class="av-agulha"></i></div>
  </div>`;
}

function desenharMesa(l) {
  const mesa = $("#avMesa");
  if (!mesa) return;
  const cs = l.flatMap((v) => v.clipes.map((c) => ({ v, c }))).sort((a, b) => {
    const ordem = (c) => (c.estado === "montando" ? 0 : c.estado === "na fila" ? 1 : c.estado === "pronto" ? 2 : 3);
    return ordem(a.c) - ordem(b.c) || String(b.v.inicio).localeCompare(String(a.v.inicio)) || b.c.n - a.c.n;
  }).slice(0, 24);
  if (!cs.length) { mesa.innerHTML = "<small>Nenhum corte ainda: o agente está assistindo.</small>"; return; }
  // só refaz o cartão que mudou (o que está montando continua animando sem pular)
  const vistos = new Set();
  let ant = null;
  for (const { v, c } of cs) {
    const k = `${v.nome}:${c.n}`, sig = `${c.estado}|${c.etapa ?? ""}|${c.base ?? ""}`;
    vistos.add(k);
    let el = [...mesa.children].find((x) => x.dataset?.k === k);
    if (!el || avMesaSig[k] !== sig) {
      const novo = document.createElement("div");
      novo.innerHTML = cartaoMesa(v, c);
      const n = novo.firstElementChild;
      if (el) el.replaceWith(n); else mesa.insertBefore(n, ant ? ant.nextSibling : mesa.firstChild);
      el = n;
      avMesaSig[k] = sig;
    } else if (ant ? el.previousElementSibling !== ant : mesa.firstElementChild !== el) mesa.insertBefore(el, ant ? ant.nextSibling : mesa.firstChild);
    ant = el;
  }
  [...mesa.children].forEach((x) => { if (!x.dataset?.k || !vistos.has(x.dataset.k)) x.remove(); });
}
// ---------- o motor da mesa: cada corte em montagem mostra a etapa de verdade, com os dados reais dele
// (a câmera que o detector achou, a fala do trecho, os planos/B-rolls/motions/balões que o diretor decidiu)
const avDados = new Map(), avRelogio = new WeakMap();
async function dadosDoCorte(el) {
  const chave = `${el.dataset.k}|${el.dataset.etapa}`;
  const ja = avDados.get(el.dataset.k);
  if (ja && ja.chave === chave && Date.now() - ja.quando < 5000) return ja.d;
  try {
    const d = await pedir(`/aovivo/${encodeURIComponent(el.dataset.live)}/clipe?n=${el.dataset.n}`);
    avDados.set(el.dataset.k, { chave, quando: Date.now(), d });
    return d;
  } catch { return ja?.d ?? null; }
}
const pct = (v) => `${Math.max(0, Math.min(100, v)).toFixed(1)}%`;
// onde está o rosto/câmera na tela (em % do quadro da live)
function caixaEmPct(d) {
  if (!d?.camera) return null;
  const { x, y, w, h, largura, altura } = d.camera;
  return { x: (x / largura) * 100, y: (y / altura) * 100, w: (w / largura) * 100, h: (h / altura) * 100 };
}
function moverCursor(tela, x, y, clicar = true) {
  const cur = tela.querySelector(".av-cursor");
  if (!cur) return;
  cur.style.left = pct(x); cur.style.top = pct(y);
  cur.classList.remove("clica");
  if (clicar) setTimeout(() => cur.classList.add("clica"), 650);
}
function apontar(tela, x, y, texto) {
  const s = tela.querySelector(".av-seta"), t = tela.querySelector(".av-seta-txt");
  if (!s || !t) return;
  // a seta vem de baixo/esquerda e termina no alvo
  s.style.left = pct(x - 26); s.style.top = pct(y - 10);
  s.classList.remove("desenha"); void s.getBoundingClientRect(); s.classList.add("desenha");
  t.textContent = texto; t.style.left = pct(Math.max(2, x - 26)); t.style.top = pct(Math.min(88, y + 18));
  t.classList.remove("on"); void t.offsetWidth; t.classList.add("on");
}
/** Os elementos que o diretor decidiu, na ordem do vídeo, com onde cada um entra na tela. */
function elementosDoPlano(d) {
  const cx = caixaEmPct(d) ?? { x: 30, y: 20, w: 40, h: 50 };
  const rosto = { x: cx.x + cx.w / 2, y: cx.y + cx.h * 0.4 };
  const els = [];
  for (const p of d.planos ?? []) els.push({ de: p.de, ate: p.ate, faixa: "plano", nome: p.plano === "zoom" ? "zoom no rosto" : p.plano === "aberto" ? "abre o plano (mostra o objeto)" : p.plano, alvo: p.plano === "zoom" ? rosto : { x: cx.x + cx.w / 2, y: cx.y + cx.h / 2 }, camada: "rosto" });
  for (const b of d.brolls ?? []) els.push({ de: b.de, ate: b.ate, faixa: "broll", nome: b.onde === "metade" ? "B-roll em cima, rosto embaixo" : b.onde === "jogo" ? "B-roll no lugar do jogo" : "B-roll na tela toda", alvo: { x: 50, y: 18 }, camada: "broll" });
  for (const m of d.motions ?? []) els.push({ de: m.de, ate: m.ate, faixa: "motion", nome: `motion: ${m.texto}`, alvo: { x: 50, y: 80 }, camada: "extra", texto: m.texto });
  for (const b of d.baloes ?? []) els.push({ de: b.de, ate: b.ate, faixa: "balao", nome: `balão do chat: ${b.texto.slice(0, 40)}${b.texto.length > 40 ? "…" : ""}`, alvo: { x: 40, y: 82 }, camada: "extra", texto: b.texto.slice(0, 30) });
  return els.sort((a, b) => a.de - b.de);
}
function desenharFaixas(el, d) {
  const box = el.querySelector(".av-faixas");
  if (!box || box.dataset.feito) return;
  const dur = Math.max(1, d.dur || 1);
  const els = elementosDoPlano(d);
  const fala = (d.fala ?? []).map((f) => `<b class="fx-fala" style="left:${pct((f.t / dur) * 100)};width:${pct(Math.max(1.5, (Math.min(dur, f.t + 2.2) - f.t) / dur * 100))}"></b>`).join("");
  box.innerHTML = `<div class="fx-linha"><small>legenda</small>${fala}</div>` + ["plano", "broll", "motion", "balao"].map((fx) => {
    const blocos = els.filter((e) => e.faixa === fx);
    if (!blocos.length) return "";
    return `<div class="fx-linha"><small>${{ plano: "planos", broll: "b-roll", motion: "motion", balao: "balão" }[fx]}</small>${blocos.map((e) => `<b class="fx-${fx}" style="left:${pct((e.de / dur) * 100)};width:${pct(Math.max(2, ((e.ate - e.de) / dur) * 100))}" title="${esc(e.nome)}"></b>`).join("")}</div>`;
  }).join("");
  box.dataset.feito = "1";
}
async function passoDaMesa(el) {
  const tela = el.querySelector(".av-tela");
  if (!tela) return;
  const etapa = el.dataset.etapa;
  const r = avRelogio.get(el) ?? { i: 0, t0: performance.now() };
  avRelogio.set(el, r);
  r.i++;
  if (etapa === "analisar") return; // só o sinal de que está analisando (CSS)
  const d = await dadosDoCorte(el);
  const cx = caixaEmPct(d);
  const caixa = tela.querySelector(".av-caixa");
  if (cx && caixa) Object.assign(caixa.style, { left: pct(cx.x), top: pct(cx.y), width: pct(cx.w), height: pct(cx.h) });
  if (etapa === "camera") {
    // o cursor ajusta a caixa da câmera, canto a canto
    if (!cx) return moverCursor(tela, 40 + (r.i % 2) * 20, 40, false);
    const cantos = [[cx.x, cx.y], [cx.x + cx.w, cx.y], [cx.x + cx.w, cx.y + cx.h], [cx.x, cx.y + cx.h]];
    const [x, y] = cantos[r.i % 4];
    moverCursor(tela, x, y);
    if (r.i % 4 === 0) apontar(tela, cx.x + cx.w / 2, cx.y + cx.h * 0.4, `rosto aqui (${d.camera.w}×${d.camera.h})`);
    return;
  }
  if (etapa === "dirigir") {
    // o diretor lê a fala do trecho, frase por frase
    const fala = d?.fala ?? [];
    const caixaFala = tela.querySelector(".av-fala-diretor");
    if (!fala.length || !caixaFala) return moverCursor(tela, 50, 50, false);
    const k = r.i % fala.length;
    caixaFala.innerHTML = fala.slice(Math.max(0, k - 1), k + 2).map((f, j) => `<p class="${f === fala[k] ? "lendo" : ""}"><small>${mmssAv(f.t)}</small> ${esc(f.texto)}</p>`).join("");
    const linha = caixaFala.querySelector(".lendo");
    if (linha) { const b = linha.getBoundingClientRect(), t = tela.getBoundingClientRect(); moverCursor(tela, ((b.left - t.left + Math.min(b.width, 160)) / t.width) * 100, ((b.top - t.top + b.height / 2) / t.height) * 100, false); }
    return;
  }
  if (etapa === "montar" && d) {
    // a agulha passa pelo vídeo; cada decisão do diretor entra na hora dela, com a seta mostrando onde
    desenharFaixas(el, d);
    const dur = Math.max(1, d.dur || 1), volta = Math.max(8, Math.min(20, dur / 2));
    const agora = (((performance.now() - r.t0) / 1000) % volta) / volta * dur;
    const ag = el.querySelector(".av-agulha");
    if (ag) ag.style.left = pct((agora / dur) * 100);
    const leg = el.querySelector(".av-v-legenda span");
    const f = (d.fala ?? []).filter((x) => x.t <= agora).at(-1);
    if (leg) leg.textContent = f ? f.texto.split(" ").slice(0, 4).join(" ").toUpperCase() : "";
    const vivo = elementosDoPlano(d).filter((e) => agora >= e.de && agora < e.ate);
    const vert = el.querySelector(".av-vertical");
    vert?.querySelector(".av-v-broll")?.classList.toggle("on", vivo.some((e) => e.camada === "broll"));
    const extra = vert?.querySelector(".av-v-extra"), ex = vivo.find((e) => e.camada === "extra");
    if (extra) { extra.classList.toggle("on", !!ex); extra.textContent = ex?.texto ?? ""; }
    vert?.querySelector(".av-v-rosto")?.classList.toggle("zoom", vivo.some((e) => e.nome === "zoom no rosto"));
    const atual = vivo[0];
    if (atual && r.ultimo !== atual) {
      r.ultimo = atual;
      moverCursor(tela, atual.alvo.x, atual.alvo.y);
      apontar(tela, atual.alvo.x, atual.alvo.y, atual.nome);
    } else if (!atual && r.i % 3 === 0) {
      r.ultimo = null;
      moverCursor(tela, 50, 62, false);
      apontar(tela, 50, 62, f ? `legenda: ${f.texto.split(" ").slice(0, 3).join(" ")}…` : "legenda palavra por palavra");
    }
  }
}
setInterval(() => document.querySelectorAll(".av-mesa.montando").forEach((el) => void passoDaMesa(el)), 1300);
// a agulha da montagem anda lisa entre um passo e outro
setInterval(() => document.querySelectorAll(".av-mesa.montando.e-montar").forEach((el) => {
  const d = avDados.get(el.dataset.k)?.d, r = avRelogio.get(el);
  if (!d || !r) return;
  const dur = Math.max(1, d.dur || 1), volta = Math.max(8, Math.min(20, dur / 2));
  const ag = el.querySelector(".av-agulha");
  if (ag) ag.style.left = pct(((((performance.now() - r.t0) / 1000) % volta) / volta) * 100);
}), 100);


$("#cPainel").addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.avExig) {
    const chip = b.closest(".av-exig"), alvo = Math.max(1, Math.min(10, Number(chip.querySelector("b").textContent) + Number(b.dataset.d)));
    chip.querySelector("b").textContent = alvo; chip.classList.add("mudando");
    const campo = b.dataset.campo || "forca";
    try { await pedir(`/aovivo/${encodeURIComponent(b.dataset.avExig)}/exigencia`, { method: "POST", corpo: { [campo]: alvo } }); avisar(`${campo === "forca" ? "Exigência" : "Nota mínima para postar"} ${alvo}: vale a partir de agora.`); setTimeout(atualizarAoVivo, 2500); } catch (er) { alerta(er); }
    return;
  }
  if (b.dataset.avParar) { if (!confirmar(b, "Parar tudo?")) return; try { await pedir(`/aovivo/${encodeURIComponent(b.dataset.avParar)}/parar`, { method: "POST" }); atualizarAoVivo(); } catch (er) { alerta(er); } }
  if (b.dataset.avApagar) {
    if (!confirmar(b, "Excluir live e cortes?")) return;
    try { b.disabled = true; b.textContent = "excluindo…"; const r = await pedir(`/aovivo/${encodeURIComponent(b.dataset.avApagar)}`, { method: "DELETE" }); avisar(`Live excluída${r.cortes ? ` com ${r.cortes} corte(s)` : ""}.`); cBase = await pedir("/cortes"); desenharListaCortes(); atualizarAoVivo(); } catch (er) { alerta(er); }
  }
  if (b.dataset.avShow) { const card = b.closest(".av-live"); if (card) showNaLive(card, b.dataset.avShow); return; }
  if (b.dataset.avAbrir) { clearTimeout(avTimer); irParaCortes(); cBase = await pedir("/cortes"); abrirLive(b.dataset.avAbrir); }
});


// ---------- postar no YouTube (API oficial): vários por dia, texto original da IA em cada um
const _desenharPainelCortes = desenharPainelCortes;
desenharPainelCortes = function (e) {
  _desenharPainelCortes(e);
  $("#cPainel").insertAdjacentHTML("beforeend", `<section class="passo largo" id="cPostar" data-grupo="postar"><h2><b>▲</b>Postar no YouTube</h2><div id="cPostarCorpo"><small>carregando…</small></div></section>`);
  desenharPostar(e.nome);
};
async function desenharPostar(nome) {
  const el = $("#cPostarCorpo");
  if (!el) return;
  try {
    const r = await pedir(`/cortes/${encodeURIComponent(nome)}/postar`);
    if (!r.contas.length) { el.innerHTML = '<p class="miudo">Conecte o seu canal na aba <b>Uploads</b> (login oficial do Google). Depois volte aqui: os cortes prontos saem no YouTube, vários por dia, cada um com título e descrição próprios.</p>'; return; }
    const quando = (q) => q ? new Date(q).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "agora";
    const estado = { esperando: "agendado", enviando: "enviando…", feito: "no YouTube", erro: "erro", cancelado: "cancelado" };
    el.innerHTML = `
      <p class="miudo">Pela API oficial do YouTube. A IA escreve um título, uma descrição e tags diferentes para cada corte. Cada vídeo sobe na véspera e fica agendado no próprio YouTube, que publica na hora (mesmo com o PC desligado). A cota grátis da API do Google dá uns 6 envios por dia em cada app.</p>
      <div class="linha2"><div><label>Canal</label><select id="psConta">${r.contas.map((c) => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join("")}</select></div>
      <div><label>Vídeos por dia</label><input id="psDia" type="number" min="1" max="24" value="3"></div></div>
      <div class="linha2"><div><label>Primeiro do dia</label><input id="psDe" type="time" value="10:00"></div><div><label>Último do dia</label><input id="psAte" type="time" value="21:00"></div></div>
      <label>Visibilidade</label><select id="psPriv"><option value="public">público</option><option value="unlisted">não listado</option><option value="private">privado</option></select>
      <button class="b" id="psIr" style="margin-top:10px">Agendar os cortes prontos</button>
      ${r.fila.length ? `<div style="margin-top:12px">${r.fila.map((i) => `<div class="linha-fila"><small>${esc(quando(i.quando))} · ${esc(estado[i.estado] ?? i.estado)}</small> <b>${esc(i.titulo ?? i.video)}</b> ${i.link ? `<a href="${esc(i.link)}" target="_blank">abrir</a>` : ""}${i.erro ? `<small class="av-erro">${esc(i.erro.slice(0, 140))}</small>` : ""}</div>`).join("")}</div>` : ""}`;
    $("#psIr").onclick = async () => {
      const b = $("#psIr"); b.disabled = true; b.textContent = "a IA está escrevendo os textos…";
      try {
        const x = await pedir(`/cortes/${encodeURIComponent(nome)}/postar`, { method: "POST", corpo: { conta: $("#psConta").value, por_dia: Number($("#psDia").value), de: $("#psDe").value, ate: $("#psAte").value, privacidade: $("#psPriv").value } });
        if (!x.agendados.length) alerta("Nenhum corte novo para agendar (todos já estão na fila ou ainda não foram montados).");
      } catch (er) { alerta(er); }
      desenharPostar(nome);
    };
  } catch (er) { el.innerHTML = `<small>${esc(er.message ?? er)}</small>`; }
}

// ---------- aba Meus cortes: todos os vídeos prontos, onde e quando cada um foi postado, e excluir o que não quer mais
let mcLista = [], mcFiltro = "todos";
const MC_REDE = {
  youtube: { nome: "YouTube", ico: '<svg viewBox="0 0 24 24" width="16" height="16"><rect x="1.5" y="5" width="21" height="14" rx="4" fill="#ff0033"/><path d="M10 9l5 3-5 3z" fill="#fff"/></svg>' },
  instagram: { nome: "Instagram", ico: '<svg viewBox="0 0 24 24" width="16" height="16"><defs><linearGradient id="mcIg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset=".5" stop-color="#d62976"/><stop offset="1" stop-color="#4f5bd5"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#mcIg)"/><circle cx="12" cy="12" r="4.3" fill="none" stroke="#fff" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.3" fill="#fff"/></svg>' },
};
const mcData = (iso) => { if (!iso) return ""; const d = new Date(iso), hoje = new Date(), am = new Date(Date.now() + 864e5), ont = new Date(Date.now() - 864e5);
  const dia = d.toDateString() === hoje.toDateString() ? "hoje" : d.toDateString() === am.toDateString() ? "amanhã" : d.toDateString() === ont.toDateString() ? "ontem" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `${dia} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`; };
const mcDur = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
/** postado / agendado / enviando / erro, de um post da fila */
function mcSituacao(p) {
  const futuro = p.quando && Date.parse(p.quando) > Date.now();
  if (p.estado === "erro") return { k: "erro", txt: "Deu erro", quando: p.quando };
  if (p.estado === "enviando") return { k: "enviando", txt: "Enviando agora…", quando: null };
  if (p.estado === "feito" && !futuro) return { k: "postado", txt: "Postado", quando: p.quando };
  if (p.estado === "feito") return { k: "agendado", txt: "Agendado no YouTube", quando: p.quando };
  return { k: "agendado", txt: "Agendado", quando: p.quando };
}
function mcEstadoCorte(c) {
  const s = c.posts.map(mcSituacao).map((x) => x.k);
  return { postado: s.includes("postado"), agendado: s.includes("agendado") || s.includes("enviando"), erro: s.includes("erro"), nada: !s.length };
}
const mcLive = (proj) => { const m = proj.match(/^(.*)-aovivo-(\d+)$/); return m ? { live: m[1], n: Number(m[2]) } : { live: proj, n: null }; };
async function abrirMeusCortes() {
  $("#mcGrade").innerHTML = '<div class="mc-vazio">carregando…</div>';
  try { mcLista = await pedir("/acervo"); } catch (e) { $("#mcGrade").innerHTML = `<div class="mc-vazio">${esc(e.message ?? e)}</div>`; return; }
  const lives = [...new Set(mcLista.map((c) => mcLive(c.projeto).live))].sort();
  const sel = $("#mcLive"), antes = sel.value;
  sel.innerHTML = `<option value="">Todas as lives</option>` + lives.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join("");
  if (lives.includes(antes)) sel.value = antes;
  desenharMeusCortes();
}
function desenharMeusCortes() {
  const est = mcLista.map(mcEstadoCorte), cont = { todos: mcLista.length, postado: est.filter((e) => e.postado).length, agendado: est.filter((e) => e.agendado).length, nada: est.filter((e) => e.nada).length, erro: est.filter((e) => e.erro).length };
  $("#mcResumo").innerHTML = [["todos", "cortes"], ["postado", "postados"], ["agendado", "agendados"], ["nada", "não postados"]].map(([k, n]) => `<div class="mc-num ${k}"><b>${cont[k]}</b><small>${n}</small></div>`).join("");
  $$("#mcFiltros button").forEach((b) => { b.classList.toggle("ativo", b.dataset.f === mcFiltro); const q = b.querySelector("i"); if (q) q.textContent = cont[b.dataset.f] ?? ""; });
  const busca = $("#mcBusca").value.trim().toLowerCase(), live = $("#mcLive").value, nota = Number($("#mcNota")?.value || 0), ordem = $("#mcOrdem")?.value || "novo";
  const notaOk = (c) => !nota || (nota > 0 ? (c.nota ?? 0) >= nota : c.nota != null && c.nota <= -nota);
  const lista = mcLista.filter((c, i) => (mcFiltro === "todos" || est[i][mcFiltro]) && notaOk(c) && (!live || mcLive(c.projeto).live === live) && (!busca || `${c.titulo} ${c.headline} ${c.projeto} ${c.posts.map((p) => p.titulo).join(" ")}`.toLowerCase().includes(busca)));
  if (ordem === "nota") lista.sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1) || String(b.criado).localeCompare(String(a.criado)));
  else lista.sort((a, b) => (ordem === "velho" ? 1 : -1) * String(a.criado).localeCompare(String(b.criado)));
  if (!lista.length) { $("#mcGrade").innerHTML = `<div class="mc-vazio">${mcLista.length ? "Nenhum corte com esse filtro." : "Nenhum corte pronto ainda. Os cortes das lives aparecem aqui assim que ficam prontos."}</div>`; return; }
  $("#mcGrade").innerHTML = lista.map((c) => {
    const lv = mcLive(c.projeto), q = `/acervo/${encodeURIComponent(c.projeto)}/video?id=${encodeURIComponent(c.id)}`;
    const posts = c.posts.length ? c.posts.map((p) => {
      const s = mcSituacao(p), r = MC_REDE[p.rede] ?? { nome: p.rede, ico: "" };
      return `<div class="mc-post ${s.k}"><span class="mc-rede" title="${esc(r.nome)}">${r.ico}</span>
        <div class="mc-post-txt"><b>${esc(r.nome)}</b><small>${esc(p.conta)}</small></div>
        <div class="mc-post-st"><span class="mc-pilula ${s.k}">${s.txt}</span>${s.quando ? `<small>${mcData(s.quando)}</small>` : ""}</div>
        ${p.link ? `<a class="mc-ver" href="${esc(p.link)}" target="_blank" rel="noopener" title="abrir na rede">ver ↗</a>` : `<span class="mc-ver vazio"></span>`}
        ${p.erro ? `<p class="mc-erro">${esc(p.erro.slice(0, 160))}</p>` : ""}</div>`;
    }).join("") : `<div class="mc-post nada"><span class="mc-rede">○</span><div class="mc-post-txt"><b>Ainda não foi postado</b><small>não está na fila de nenhuma rede</small></div></div>`;
    return `<article class="mc-card" data-proj="${esc(c.projeto)}" data-id="${esc(c.id)}">
      <div class="mc-video" data-src="${esc(q)}"><video preload="none" playsinline controls></video><span class="mc-dur">${mcDur(c.duracao)}</span></div>
      <div class="mc-corpo">
        <div class="mc-cab"><span class="mc-live">${esc(lv.live)}${lv.n != null ? ` · corte ${lv.n}` : ""}</span>${c.nota != null ? `<span class="mc-nota" title="nota da IA">★ ${esc(c.nota)}</span>` : ""}</div>
        <h3 class="mc-titulo">${esc(c.posts[0]?.titulo?.replace(/\s*#shorts$/i, "") || c.titulo || c.headline)}</h3>
        <small class="mc-feito">feito ${mcData(c.criado)}</small>
        <div class="mc-posts">${posts}</div>
        ${c.capa || c.posts.some((p) => p.rede === "youtube") ? `<details class="mc-capa"><summary>${c.capa ? `<img src="/acervo/${encodeURIComponent(c.projeto)}/capa?id=${encodeURIComponent(c.id)}&v=${c.capa}" alt="">` : '<span class="mc-capa-sem">sem capa</span>'}<span><b>Capa do Short</b><small>${c.capa ? "clique para trocar o texto" : "clique para criar"}</small></span></summary>
          <form class="mc-capa-form" data-mc-capa="1"><input name="texto" maxlength="40" value="${esc(c.capaTexto || "")}" placeholder="2 a 4 palavras de impacto"><button class="b">${c.capa ? "Refazer capa" : "Criar capa"}</button></form></details>` : ""}
        <div class="mc-acoes"><button class="mc-excluir" data-mc-excluir="1" title="cancela o que ainda ia ser postado e apaga o vídeo do PC">Excluir corte</button></div>
      </div>
    </article>`;
  }).join("");
  // o vídeo só carrega quando o cartão aparece na tela
  const obs = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) return; const v = e.target.querySelector("video"); if (!v.src) { v.src = `${e.target.dataset.src}#t=1`; v.preload = "metadata"; } obs.unobserve(e.target); }), { rootMargin: "300px" });
  $$("#mcGrade .mc-video").forEach((el) => obs.observe(el));
}
$("#mcFiltros")?.addEventListener("click", (e) => { const b = e.target.closest("button[data-f]"); if (!b) return; mcFiltro = b.dataset.f; desenharMeusCortes(); });
$("#mcBusca")?.addEventListener("input", () => desenharMeusCortes());
$("#mcLive")?.addEventListener("change", () => desenharMeusCortes());
$("#mcNota")?.addEventListener("change", () => desenharMeusCortes());
$("#mcOrdem")?.addEventListener("change", () => desenharMeusCortes());
$("#mcAtualizar")?.addEventListener("click", () => abrirMeusCortes());
// refazer a thumbnail com outro texto: vale para o que ainda vai subir e troca a do vídeo que já está no YouTube
$("#mcGrade")?.addEventListener("submit", async (e) => {
  const f = e.target.closest("[data-mc-capa]"); if (!f) return;
  e.preventDefault();
  const card = f.closest(".mc-card"), bt = f.querySelector("button"), txt = bt.textContent;
  bt.disabled = true; bt.textContent = "fazendo…";
  try {
    const r = await pedir(`/acervo/${encodeURIComponent(card.dataset.proj)}/capa?id=${encodeURIComponent(card.dataset.id)}`, { method: "POST", corpo: { texto: f.texto.value } });
    avisar(r.aviso ? `Capa feita, mas: ${r.aviso}` : r.trocados ? "Capa nova feita e trocada no YouTube." : "Capa nova feita: ela sobe junto com o vídeo.");
    await abrirMeusCortes();
  } catch (er) { alerta(er); bt.disabled = false; bt.textContent = txt; }
});
$("#mcGrade")?.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-mc-excluir]");
  if (!b) return;
  const card = b.closest(".mc-card"), c = mcLista.find((x) => x.projeto === card.dataset.proj && x.id === card.dataset.id);
  const postado = c?.posts.some((p) => mcSituacao(p).k === "postado");
  if (!confirmar(b, postado ? "Excluir? (o que já saiu fica na rede)" : "Clique de novo para excluir")) return;
  try {
    b.disabled = true; b.textContent = "excluindo…";
    const r = await pedir(`/acervo/${encodeURIComponent(card.dataset.proj)}?id=${encodeURIComponent(card.dataset.id)}`, { method: "DELETE" });
    card.classList.add("saindo");
    setTimeout(() => { mcLista = mcLista.filter((x) => x !== c); desenharMeusCortes(); }, 350);
    avisar(`Corte excluído${r.cancelados ? `: ${r.cancelados} postagem(ns) agendada(s) cancelada(s)` : ""}${r.postados ? `. O que já foi postado continua na rede; apague por lá se quiser.` : "."}`);
  } catch (er) { b.disabled = false; b.textContent = "Excluir corte"; alerta(er); }
});
