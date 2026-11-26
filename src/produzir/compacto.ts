// Lista compacta de cenas (o Claude escreve, o código expande para cenas.json). Uma linha por cena:
//   <palavra> | c <clipe> <inicio_s> | extras | motivo
//   <palavra> | g <modelo> <json dos dados> [f <clipe> <inicio_s>] | extras | motivo
//   T <palavra> <clima> [nivel_db] [subida_s]        (trilha)
// <palavra> = índice da 1ª palavra da cena (a cena vai até a 1ª palavra da próxima: nunca corta palavra).
// <clipe> = número do clipe no catálogo compacto. extras: texto=A|b  tr=flash  sons=a,b  cor=frio
import type { Palavra } from "../fala/transcrever.ts";
import type { Plano, Cena } from "../plano/esquema.ts";
import type { Catalogo } from "../catalogo/catalogar.ts";
import { pecaCerta } from "./economia.ts";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Colunas da linha separadas por "|", sem quebrar o "|" de dentro do {json} da peça (quebra de linha do texto). */
export function colunas(l: string): string[] {
  const out: string[] = [];
  let atual = "", nivel = 0;
  for (const ch of l) {
    if (ch === "{") nivel++;
    if (ch === "}") nivel = Math.max(0, nivel - 1);
    if (ch === "|" && nivel === 0) { out.push(atual.trim()); atual = ""; } else atual += ch;
  }
  out.push(atual.trim());
  return out;
}

export function expandir(texto: string, palavras: Palavra[], clipes: string[], duracao_s: number, arquivo: string, modo = "fut"): Plano {
  const linhas = texto.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && !l.startsWith("```"));
  const trilha: NonNullable<Plano["trilha"]> = [];
  const itens: { i: number; v: any; extras: Record<string, string>; motivo: string }[] = [];
  const clipe = (n: string) => {
    const c = clipes[Number(n)];
    if (!c) throw new Error(`clipe ${n} não existe no catálogo`);
    return c;
  };
  // 1ª coluna: o número da palavra ("12" ou "[12]"); se vier a própria palavra, acha a próxima igual
  const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  let ultima = 0;
  const indice = (s: string) => {
    const n = Number(s.replace(/[[\]]/g, ""));
    if (s && !Number.isNaN(n)) return n;
    const k = palavras.findIndex((p, j) => j >= ultima && semAcento(p.palavra) === semAcento(s));
    // fora de ordem (cena listada depois da seguinte): acha a última igual antes, em vez de derrubar a lista
    const antes = k < 0 ? palavras.findLastIndex((p, j) => j < ultima && semAcento(p.palavra) === semAcento(s)) : k;
    return antes < 0 ? NaN : antes;
  };
  for (const l of linhas) {
    const t = l.split(/\s+/);
    if (t[0] === "T") {
      const [, i, clima, nivel, subida] = t;
      // clima fora da lista (ex.: "fofo") vira informativo, em vez de derrubar o plano
      const valido = ["informativo", "emocional", "epico", "suspense"].includes(clima) ? clima : "informativo";
      trilha.push({ de_s: r2(palavras[indice(i)].inicio ?? palavras[0].inicio), clima: valido as any, ...(nivel ? { nivel_db: Number(nivel) } : {}), ...(subida ? { subida_s: Number(subida) } : {}) });
      continue;
    }
    const [col, vis = "", ex = "", motivo = ""] = colunas(l);
    const i = indice(col);
    if (!palavras[i]) throw new Error(`palavra ${col} não existe: "${l.slice(0, 60)}"`);
    ultima = i + 1;
    const m = vis.match(/^c\s+(\d+)\s+([\d.]+)$/);
    const g = vis.match(/^g\s+(\w+)\s*(\{.*?\})?\s*(?:f\s+(\d+)\s+([\d.]+))?$/);
    let v: any;
    if (m) v = { tipo: "clipe", clipe: clipe(m[1]), inicio_s: Number(m[2]) };
    else if (g) v = { tipo: "grafico", modelo: g[1], dados: g[2] ? JSON.parse(g[2]) : {}, ...(g[3] ? { fundo: { clipe: clipe(g[3]), inicio_s: Number(g[4]) } } : {}) };
    else throw new Error(`cena sem imagem reconhecida: "${l.slice(0, 80)}"`);
    const extras: Record<string, string> = {};
    for (const e of ex.matchAll(/(\w+)=(.*?)(?=\s\w+=|$)/g)) extras[e[1]] = e[2].trim();
    itens.push({ i, v, extras, motivo });
  }
  // a mesma palavra duas vezes (a IA reescreveu a cena para se corrigir): vale a última
  for (let k = itens.length - 1; k >= 0; k--) if (itens.findLastIndex((x) => x.i === itens[k].i) !== k) itens.splice(k, 1);
  itens.sort((a, b) => a.i - b.i);
  if (!itens.length) throw new Error("lista compacta sem cenas");
  if (itens[0].i !== 0) itens[0].i = 0;
  const cenas = itens.map((c, k) => {
    const ate = k + 1 < itens.length ? palavras[itens[k + 1].i].inicio : duracao_s;
    const de = k === 0 ? 0 : palavras[c.i].inicio;
    const fim = k + 1 < itens.length ? itens[k + 1].i : palavras.length;
    return {
      id: `C${String(k + 1).padStart(2, "0")}`, de_s: r2(de), ate_s: r2(ate),
      fala: palavras.slice(c.i, fim).map((p) => p.palavra).join(" "),
      visual: c.v,
      ...(c.extras.texto ? { texto_na_tela: c.extras.texto.replace("~", "|") } : {}),
      ...(c.extras.cor ? { cor: c.extras.cor as any } : {}),
      transicao: (c.extras.tr ?? "corte") as any,
      sons: c.extras.sons ? c.extras.sons.split(",") : [],
      motivo: c.motivo || "—",
    };
  });
  return { versao: 1, modo, narracao: { arquivo, duracao_s }, cenas, ...(trilha.length ? { trilha } : {}), notas: [] };
}

/** Clipe: põe o início no começo de um plano do catálogo que ainda dure a cena toda (ou deixa como está). */
/**
 * Ritmo e transições do molde: cena mais curta que `ritmo.cena_min_s` se junta com a seguinte (a imagem da primeira
 * fica, a fala junta); transição fora de `transicoes` vira a primeira da lista. Sem esses campos, nada muda.
 */
export function ajustarRitmo(plano: Plano, molde: { ritmo?: { cena_min_s?: number; cena_max_s?: number }; transicoes?: string[] }): Plano {
  const min = molde.ritmo?.cena_min_s ?? 0;
  const max = molde.ritmo?.cena_max_s ?? Infinity;
  const ok = molde.transicoes?.length ? molde.transicoes : null;
  const cenas: Cena[] = [];
  for (const c of plano.cenas) {
    const ant = cenas[cenas.length - 1];
    // junta enquanto a anterior está curta e a soma não passa do máximo
    if (ant && ant.ate_s - ant.de_s < min && c.ate_s - ant.de_s <= max) {
      ant.ate_s = c.ate_s;
      ant.fala = `${ant.fala} ${c.fala}`.trim();
    } else cenas.push({ ...c });
  }
  // a última, se ficou curta, entra na anterior
  const ult = cenas[cenas.length - 1];
  if (cenas.length > 1 && ult.ate_s - ult.de_s < min) {
    const ant = cenas[cenas.length - 2];
    ant.ate_s = ult.ate_s;
    ant.fala = `${ant.fala} ${ult.fala}`.trim();
    cenas.pop();
  }
  // cena mais longa que o máximo vira partes iguais (a mesma imagem continua; no animal 3D, a câmera troca)
  const CAMERAS = ["frente_baixa", "lateral_seguindo", "close_cabeca", "atras", "close_cascos", "orbita"];
  const partidas = cenas.flatMap((c) => {
    const d = c.ate_s - c.de_s;
    if (d <= max) return [c];
    const n = Math.ceil(d / max);
    return Array.from({ length: n }, (_, k) => {
      const v = c.visual;
      const cam = v.tipo === "grafico" && typeof v.dados?.camera === "string" ? CAMERAS[(CAMERAS.indexOf(v.dados.camera) + k + CAMERAS.length) % CAMERAS.length] : undefined;
      return { ...c, de_s: r2(c.de_s + (d * k) / n), ate_s: r2(c.de_s + (d * (k + 1)) / n), transicao: k ? "corte" : c.transicao, visual: cam && v.tipo === "grafico" ? { ...v, dados: { ...v.dados, camera: cam } } : v } as Cena;
    });
  });
  const final = partidas.map((c, k) => ({ ...c, id: `C${String(k + 1).padStart(2, "0")}`, transicao: (ok && !ok.includes(c.transicao) ? ok[0] : c.transicao) as Cena["transicao"] }));
  return { ...plano, cenas: final };
}

/**
 * Troca de cena só na troca de frase (nunca no meio dela): cada cena começa no início da frase mais perto; duas
 * cenas que caem na mesma frase viram uma só. Depois vale o ritmo do molde (mínimo e máximo): cena curta junta com
 * a seguinte; cena longa demais parte num início de frase de dentro dela, ou, se a frase sozinha passa do máximo,
 * no espaço entre palavras mais perto do meio. A fala de cada cena sai das palavras do trecho.
 */
/** O que o elenco 3D do vídeo diz para o conserto das cenas: palavras de cada objeto, lugar e ações de cada bicho. */
/** animais: id → palavras da fala que chamam aquele personagem (o amigo, o rival), para o companheiro entrar sozinho. */
export interface ElencoConserto { principal?: string; objetos: Record<string, RegExp>; habitat: Record<string, string>; acoes: Record<string, string[]>; animais?: Record<string, RegExp> }

export function ritmoPorFrase(plano: Plano, frases: { de_s: number }[], palavras: Palavra[], molde: { ritmo?: { cena_min_s?: number; cena_max_s?: number }; transicoes?: string[] }, oracoes: { de_s: number }[] = [], elenco?: ElencoConserto): Plano {
  const fim = plano.narracao.duracao_s;
  const min = molde.ritmo?.cena_min_s ?? 0, max = molde.ritmo?.cena_max_s ?? Infinity;
  const inicios = frases.map((f) => r2(f.de_s)).filter((t) => t > 0.05);
  const perto = (t: number) => inicios.reduce((m, x) => (Math.abs(x - t) < Math.abs(m - t) ? x : m), inicios[0] ?? t);
  // 1. cada cena no início de frase mais perto; a 1ª fica no 0
  type C = { cena: Cena; de: number };
  let lista: C[] = [];
  for (const [k, c] of plano.cenas.entries()) {
    const de = k === 0 ? 0 : perto(c.de_s);
    if (lista.some((x) => x.de === de) || (lista.length && de < lista[lista.length - 1].de)) continue;
    lista.push({ cena: c, de });
  }
  const ate = (k: number) => (k + 1 < lista.length ? lista[k + 1].de : fim);
  // 2. curta junta com a seguinte (se a soma não passa do máximo)
  for (let k = 0; k < lista.length - 1; ) {
    if (ate(k) - lista[k].de < min && ate(k + 1) - lista[k].de <= max) lista.splice(k + 1, 1);
    else k++;
  }
  if (lista.length > 1 && fim - lista[lista.length - 1].de < min) lista.pop();
  // 3. longa demais parte em início de frase (ou entre palavras, perto do meio)
  const CAMERAS = ["frente_baixa", "lateral_seguindo", "close_cabeca", "atras", "close_cascos", "orbita"];
  const novas: C[] = [];
  lista.forEach((x, k) => {
    novas.push(x);
    let de = x.de;
    const fimCena = ate(k);
    let n = 0;
    while (fimCena - de > max) {
      // corta num início de frase: o melhor deixa as duas partes com o mínimo; senão, qualquer início de frase
      // (um pedaço curto é melhor que cortar a frase no meio); só sem nenhum, entre palavras perto do meio
      const dentro = inicios.filter((t) => t >= de + min && t <= fimCena - min && t - de <= max);
      const qualquer = inicios.filter((t) => t > de + 0.5 && t < fimCena - 0.5).sort((a, b) => Math.abs(a - (de + fimCena) / 2) - Math.abs(b - (de + fimCena) / 2));
      // frase longa demais: parte na troca de oração (vírgula, "que", "mas"...) antes de cortar entre palavras
      const oracao = oracoes.map((o) => r2(o.de_s)).filter((t) => t >= de + min && t <= fimCena - min && t - de <= max);
      const corte = dentro.length ? dentro[dentro.length - 1] : oracao.length ? oracao[oracao.length - 1] : qualquer.length ? qualquer[0] : (palavras.map((p) => r2(p.inicio)).filter((t) => t > de + min && t < fimCena - min).sort((a, b) => Math.abs(a - (de + fimCena) / 2) - Math.abs(b - (de + fimCena) / 2))[0] ?? de + max);
      const v = x.cena.visual;
      const cam = v.tipo === "grafico" && typeof v.dados?.camera === "string" ? CAMERAS[(CAMERAS.indexOf(v.dados.camera) + ++n + CAMERAS.length) % CAMERAS.length] : undefined;
      novas.push({ cena: { ...x.cena, transicao: "corte", visual: cam && v.tipo === "grafico" ? { ...v, dados: { ...v.dados, camera: cam } } : v } as Cena, de: corte });
      de = corte;
    }
  });
  lista = novas;
  const ok = molde.transicoes?.length ? molde.transicoes : null;
  // contexto: raio X só com o órgão que a fala explica; correr/galopar só se a fala fala de correr, fugir ou velocidade
  const CORRE = /corr|galop|fug|dispar|rápid|rapid|veloc|carreira|escap|persegu/i;
  const CAMERAS_SEM_ANIMAL = ["chao_sem_animal", "ceu_sol_lua"];
  let ultimoCenario = "";
  for (const x of lista) {
    const v = x.cena.visual;
    if (v.tipo !== "grafico" || !v.dados) continue;
    const d = { ...v.dados };
    if ((d.raiox === true || d.raiox === "true") && !d.orgao) d.raiox = false;
    const a = lista.indexOf(x), fimX = a + 1 < lista.length ? lista[a + 1].de : fim;
    const falaX = palavras.filter((p) => p.inicio >= x.de - 0.02 && p.inicio < fimX - 0.02).map((p) => p.palavra).join(" ");
    // A FALA MANDA NA CÂMERA (cenas 3D): órgão citado → raio X com ele; parte citada → close nela com destaque;
    // filhote citado → bezerro junto. Close de parte que a fala não cita vira câmera aberta.
    if (v.modelo === "lv_animal3d") {
      // bicho com o nome escrito errado ("cservo"): o do elenco mais perto (até 2 letras)
      if (elenco?.acoes && typeof d.modelo3d === "string" && !elenco.acoes[d.modelo3d]) d.modelo3d = pecaCerta(d.modelo3d, Object.keys(elenco.acoes));
      // outro bicho do elenco que a fala desta cena não cita (o amigo do cervo sem a fala falar dele) volta a ser o bicho
      // do vídeo: era o único erro que mandava o plano do cervo de volta ao Claude
      if (elenco?.principal && elenco.animais && typeof d.modelo3d === "string" && d.modelo3d !== elenco.principal && elenco.animais[d.modelo3d] && !elenco.animais[d.modelo3d].test(falaX) && !elenco.animais[d.modelo3d].test(falaX.normalize("NFD").replace(/[̀-ͯ]/g, ""))) d.modelo3d = elenco.principal;
      const ORGAOS: [RegExp, string][] = [[/\boc[oa]s?\b|n[úu]cleo [óo]sseo|queratina/i, "chifre"], [/m[úu]scul|musculatura/i, "musculo"], [/est[ôo]mago|abomaso|r[uú]men|compartiment|digest/i, "estomago"], [/cora[çc][ãa]o/i, "coracao"], [/c[ée]rebro/i, "cerebro"], [/pulm[ãa]o|respir/i, "pulmao"], [/intestin|tripa/i, "intestino"], [/\bosso|esquelet/i, "ossos"], [/intelig|espert|genial|racioc|\bpens[ao]|\bmente\b/i, "cerebro"]];
      const PARTES: [RegExp, string, string][] = [
        [/chifre/i, "close_chifres", "chifres"], [/cupim|costas|lombo|corcova/i, "close_costas", "costas"], [/\bm[ãa]os?\b|\bdedos?\b|habilidos/i, "close_maos", "maos"], [/casco|pata|perna/i, "close_cascos", "cascos"],
        [/orelh/i, "close_orelhas", "orelhas"], [/cabe[çc]a|olho|focinho|nariz|boca/i, "close_cabeca", "cabeca"], [/rabo|cauda/i, "atras", "rabo"],
      ];
      const ABERTAS = ["lateral_seguindo", "frente_baixa", "orbita", "atras"];
      const orgao = ORGAOS.find(([re]) => re.test(falaX));
      const parte = PARTES.map((p) => ({ p, i: falaX.search(p[0]) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i)[0]?.p;
      // lugar: o que a fala cita; sem lugar na fala, o lugar do bicho (boi no pasto, burro no sertão), nunca deserto à toa
      const LUGAR = /sert[ãa]o|nordeste|deserto|neve|polo|gelo|floresta|mata|praia|montanha|fazenda|pasto|campo|savana|p[âa]ntano|serra|piau[íi]|caatinga|cerrado|amaz[ôo]nia|caverna|oceano|\bmar\b|\brio\b|lago/i;
      const HABITAT: Record<string, string> = { touro: "fazenda", vaca: "fazenda", cavalo: "fazenda", "cavalo-branco": "fazenda", galinha: "fazenda", porco: "fazenda", ovelha: "fazenda", burro: "sertao", alpaca: "campo", cervo: "campo", veado: "campo", lobo: "neve", husky: "neve", raposa: "campo" };
      // o elenco sabe onde o bicho do vídeo vive (macaco-prego na Serra da Capivara → sertao): sem lugar na fala, é lá
      const lar = elenco?.habitat[String(d.modelo3d ?? elenco?.principal)];
      // lugar famoso citado: o cenário montado dele (paredões e pinturas rupestres)
      if (/serra da capivara|piau[íi]|pinturas? rupestre/i.test(falaX)) d.cenario = "serra_da_capivara";
      else if (!LUGAR.test(falaX) && lar) d.cenario = lar;
      else if (!LUGAR.test(falaX) && (!d.cenario || d.cenario === "deserto") && HABITAT[String(d.modelo3d)]) d.cenario = HABITAT[String(d.modelo3d)];
      // cena sem animal (céu, chão) continua no lugar da anterior
      if (!d.cenario && ultimoCenario) d.cenario = ultimoCenario;
      if (typeof d.cenario === "string") ultimoCenario = d.cenario;
      // nada passa de uma cena para a outra sem a fala pedir: raio X só com órgão citado, filhote só com filhote citado
      delete d.raiox;
      delete d.orgao;
      if (orgao) {
        Object.assign(d, { raiox: true, orgao: orgao[1] });
        // chifre por dentro: close no chifre; o resto: câmera aberta para ver o corpo
        if (orgao[1] === "chifre") d.camera = "close_chifres";
        // inteligência: o cérebro acende dentro da cabeça, de perto
        else if (orgao[1] === "cerebro") d.camera = "close_cabeca";
        // músculo: a parte citada (ou o cupim/lombo) fica vermelha por dentro do corpo azul
        else if (orgao[1] === "musculo") { d.destaque = parte?.[2] ?? "costas"; d.camera = "lateral_seguindo"; }
        else if (typeof d.camera === "string" && d.camera.startsWith("close")) d.camera = "lateral_seguindo";
      } else if (parte) {
        Object.assign(d, { camera: parte[1], destaque: parte[2] });
      } else if (typeof d.camera === "string" && d.camera.startsWith("close")) {
        d.camera = ABERTAS[a % ABERTAS.length];
      }
      if (/bezerr|filhot|\bcria\b|mamar|mama |\bnasce\b|nascimento|novinh|\bjove(m|ns)\b/i.test(falaX)) d.filhote = true;
      else delete d.filhote;
      // defender, disputar, brigar → dois animais se enfrentando, de lado
      if (/defend|disput|brig|lut[ao]|confront|enfrent|chifrad|rival/i.test(falaX) && !orgao) Object.assign(d, { briga: true, acao: "atacar", camera: "briga" });
      else { delete d.briga; if (d.camera === "briga") d.camera = "lateral_seguindo"; if (d.acao === "atacar") d.acao = "parado"; }
      // bater (pedra na castanha) só quando a fala fala de bater, quebrar, pedra ou ferramenta
      if (d.acao === "bater" && !/\bbat|quebr|martel|pedra|castanh|ferrament/i.test(falaX)) d.acao = "parado";
      // ação que o bicho da cena não sabe fazer (o modelo não tem a animação) vira parado
      const sabe = elenco?.acoes[String(d.modelo3d ?? elenco?.principal)];
      if (sabe && typeof d.acao === "string" && !sabe.includes(d.acao)) d.acao = sabe.includes("parado") ? "parado" : sabe[0];
      // COMPANHEIRO: outro personagem do elenco que a fala cita nesta cena entra lado a lado (o amigo, "os dois")
      const quem = String(d.modelo3d ?? elenco?.principal ?? "");
      if (!d.companheiro && !d.briga && !orgao && !parte && quem && !CAMERAS_SEM_ANIMAL.includes(String(d.camera))) {
        // pelo nome ("seu amigo") ou quando a fala fala com os dois ("vocês", "os dois", "ambos")
        const outro = Object.entries(elenco?.animais ?? {}).find(([id, re]) => id !== quem && (re.test(falaX) || /voc[êe]s|os dois|ambos/i.test(falaX)));
        if (outro) d.companheiro = outro[0];
      }
      // companheiro que não é do elenco, é o próprio bicho da cena ou briga junto (a briga já mostra os dois) sai;
      // e só fica quando a fala DESTA cena cita o outro ou compara os dois (o 1º plano do cervo pôs a dupla em quase tudo)
      const COMPARA = /voc[êe]s|os dois|ambos|mesm[ao]s?\b|diferen|compar|igua/i;
      if (typeof d.companheiro === "string" && (d.companheiro === quem || d.briga || (elenco?.acoes && !elenco.acoes[d.companheiro]) || !(COMPARA.test(falaX) || elenco?.animais?.[d.companheiro]?.test(falaX)))) delete d.companheiro;
      // sinal entre os dois: mesma coisa (=) ou diferentes (≠), só quando a fala diz
      const IGUAL = /mesm[ao]s?\b|iguais|n[ãa]o (s[ãa]o|[ée]) (uma |esp[ée]cies? )*diferentes?|os dois s[ãa]o|ambos/i, DIFERENTE = /diferen|oposto|contr[áa]ri/i;
      if (d.companheiro) {
        if (!String(d.camera).startsWith("dupla")) d.camera = "dupla";
        d.sinal = IGUAL.test(falaX) ? "=" : DIFERENTE.test(falaX) ? "≠" : d.sinal === "VS" ? "VS" : undefined;
        if (!d.sinal) delete d.sinal;
      } else {
        delete d.sinal;
        if (String(d.camera).startsWith("dupla")) d.camera = "frente_baixa";
      }
      // EFEITOS só com a fala da cena pedindo (a IA arrastava a tinta, a foto e o mapa para as cenas vizinhas)
      const TINTA = /tinta|pintad[oa]|mergulhad/i, FOTO = /fotograf|\bfotos?\b|registr|document|flagr|\bc[âa]meras?\b|pesquisador|cientist/i;
      const LUGAR_GPS = /onde|viv[ei]|habita|lugar|local|regi[ãa]o|pantanal|gps|do mesmo|os dois s[ãa]o/i, MAPA = /am[ée]rica|continente|pa[íi]s\b|brasil|mapa|regi[ãa]o|onde fica/i;
      if (!d.efeito && TINTA.test(falaX)) d.efeito = "tinta";
      else if (!d.efeito && FOTO.test(falaX)) d.efeito = "foto";
      if ((d.efeito === "tinta" && !TINTA.test(falaX)) || (d.efeito === "foto" && !FOTO.test(falaX)) || (d.efeito === "gps" && !LUGAR_GPS.test(falaX))) delete d.efeito;
      if (d.efeito === "tinta" && CAMERAS_SEM_ANIMAL.includes(String(d.camera))) d.camera = "frente_baixa";
      // os pinos do GPS ocupam o alto da tela: o sinal ficava em cima do rótulo
      if (d.efeito === "gps") delete d.sinal;
      // pesquisadores: "pessoas" sem a pessoa não desenha nada; com a fala de foto/registro, a pessoa entra
      if ((d.pessoas === true || d.pessoas === "true") && d.objeto3d !== "pessoa") {
        if (FOTO.test(falaX) && !d.objeto3d) d.objeto3d = "pessoa";
        else delete d.pessoas;
      }
      // continente/região citada sem mapa: o mapa entra (os pinos a IA põe; sem eles, só o contorno se desenhando)
      if (!d.mapa && /am[ée]rica do sul|continente/i.test(falaX)) d.mapa = { regiao: "america_do_sul", pinos: [] };
      else if (d.mapa && !MAPA.test(falaX)) delete d.mapa;
      // raro, único: o bando com a cor normal mostra que só ele é diferente
      if (/\brar[oa]s?\b|[úu]nic[oa]|um em (cada )?mil/i.test(falaX) && !d.companheiro) d.bando = true;
    }
    // rótulo só se a fala desta cena diz as palavras dele (o "NÃO SÃO OCOS" entra na cena que fala isso, não antes)
    const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    if (typeof d.rotulo === "string" && !sem(d.rotulo).split(/[^a-z0-9]+/).filter((w) => w.length > 2).some((w) => sem(falaX).includes(w))) delete d.rotulo;
    // destaque só na parte que a fala nomeia
    const PARTE: Record<string, RegExp> = { maos: /\bm[ãa]os?\b|\bdedos?\b|habilidos/i, orelhas: /orelh/i, cascos: /casco|pata/i, patas: /pata|casco|perna/i, cabeca: /cabe[çc]|cr[aâ]nio|c[ée]rebro|focinho|olho|nariz|boca/i, rabo: /rabo|cauda/i, barriga: /barrig|est[ôo]mago|intestin/i, chifres: /chifre/i, costas: /cupim|costas|lombo|corcova/i };
    if (typeof d.destaque === "string" && !(PARTE[d.destaque]?.test(falaX) ?? false)) delete d.destaque;
    // objeto da metáfora só quando a fala nomeia a coisa (nada de bola solta sem motivo)
    // TODA ideia vira imagem (como na referência): a fala que cita uma coisa ou uma ideia abstrata ganha o objeto dela
    // se a IA não pôs nenhum; o primeiro que a fala citar
    const IDEIA: [RegExp, string, Record<string, unknown>?][] = [
      [/pesquisador|cientist|arque[óo]log|estudios/i, "pessoa", { pessoas: true }], [/ferrament|martel/i, "ferramentas"],
      [/tradi[çc]|civiliza|ancestra|hist[óo]ri/i, "coroa"], [/estud|aprend|ensin|escola/i, "livro"], [/ideia|invent|descobr/i, "lampada"],
      [/\banos\b|s[ée]culo|mil[eê]ni|tempo/i, "ampulheta"],
    ];
    if (v.modelo === "lv_animal3d" && !d.objeto3d && !d.raiox && d.acao !== "bater") {
      const i = IDEIA.map((x) => ({ x, k: falaX.search(x[0]) })).filter((y) => y.k >= 0).sort((a, b) => a.k - b.k)[0]?.x;
      if (i) Object.assign(d, { objeto3d: i[1] }, i[2] ?? {});
    }
    // número com unidade na fala ("3 mil anos", "30 litros"): contador animado na tela, além do rótulo
    const NUM = /(\d+(?:[.,]\d+)?)\s*(mil|milh[õo]es)?\s*(anos|litros|horas|dias|quil[ôo]metros|km|metros|%|por cento)/i.exec(falaX);
    if (v.modelo === "lv_animal3d" && NUM && !d.contador) {
      const n = Number(NUM[1].replace(",", ".")) * (/milh/i.test(NUM[2] ?? "") ? 1e6 : NUM[2] ? 1e3 : 1);
      d.contador = { valor: n, sufixo: NUM[3].toUpperCase().replace("POR CENTO", "%") };
    }
    // metáfora "é uma faculdade / um rei / um gênio": o bicho SE TRANSFORMA nela (ganha o acessório com brilho)
    const VESTE: [RegExp, string][] = [[/faculdade|universidad|formatur|diploma|engenheir|doutor/i, "capelo"], [/\brei\b|rainha|realeza|majestade/i, "coroa"]];
    const veste = VESTE.find(([re]) => re.test(falaX));
    if (v.modelo === "lv_animal3d" && d.modelo3d && veste) d.veste = veste[1];
    else delete d.veste;
    const OBJETO: Record<string, RegExp> = { cobra: /cobra|cascavel|serpente/i, pessoa: /pessoa|humano|gente|homem|mulher|pesquisador|cientist|arque[óo]log|registr|document|fotograf/i, bota: /bota|trilha|sapato/i, panela: /panela|cozinh|fogo baixo/i, fogo: /fogo|queim|chama/i, gota: /[áa]gua|gota|suor|beber/i, coracao: /cora[çc][ãa]o|amor/i, pedra: /pedra|rocha|ferrament|martel/i, castanha: /castanh|\bnoz|nozes|coquinho|semente/i, tronco: /tronco|madeira|bigorna|\btora\b/i, ferramentas: /ferrament|martel/i, coroa: /tradi[çc]|civiliza|ancestra|hist[óo]ri|\brei\b|coroa/i, livro: /estud|aprend|ensin|escola|livro/i, lampada: /ideia|invent|descobr|l[âa]mpada/i, ampulheta: /\banos\b|s[ée]culo|mil[eê]ni|tempo|ampulheta/i, capelo: /faculdade|formatur|diploma|capelo/i, ...(elenco?.objetos ?? {}) };
    // objeto que o filtro não conhece (do elenco ou que a IA escolheu pelo contexto) fica: o validador confere o id
    if (typeof d.objeto3d === "string" && !(OBJETO[d.objeto3d]?.test(falaX) ?? true)) delete d.objeto3d;
    if (d.objeto3d !== "pessoa") delete d.pessoas;
    // pesquisadores fotografando numa câmera com animal: o bicho do vídeo está na frente deles (é ele que é registrado)
    if (v.modelo === "lv_animal3d" && d.efeito === "foto" && d.objeto3d === "pessoa" && !d.modelo3d && elenco?.principal && !CAMERAS_SEM_ANIMAL.includes(String(d.camera))) d.modelo3d = elenco.principal;
    if ((d.acao === "galopar" || d.camera === "disparada") && !CORRE.test(falaX)) {
      if (d.acao === "galopar") d.acao = "andar";
      if (d.camera === "disparada") d.camera = "lateral_seguindo";
    }
    x.cena = { ...x.cena, visual: { ...v, dados: d } };
  }
  // VARIEDADE (como nas referências): duas cenas 3D seguidas nunca repetem câmera; a segunda de uma mesma ideia
  // muda o ponto de vista (briga de lado → cabeça com cabeça; chifre de frente → cabeça de lado) e a ação
  // (andar → comer/parar); cena aberta sem parte nem órgão ganha o bando ao fundo, em cena sim, cena não
  const TROCA: Record<string, string[]> = {
    briga: ["briga_frente"], briga_frente: ["briga"], close_chifres: ["close_cabeca"], close_cabeca: ["close_chifres", "frente_baixa"],
    close_costas: ["afasta", "lateral_seguindo"], close_cascos: ["frente_baixa"], close_orelhas: ["close_cabeca"], close_maos: ["close_cabeca", "frente_baixa"],
    dupla: ["dupla_alto"], dupla_alto: ["dupla"],
  };
  const ABERTAS3D = ["lateral_seguindo", "frente_baixa", "atras", "orbita", "aerea", "afasta"];
  let antes: Record<string, unknown> | undefined;
  let abertas = 0;
  const elencoSabe = (d: Record<string, unknown>, acao: string) => !elenco || (elenco.acoes[String(d.modelo3d ?? elenco.principal)] ?? []).includes(acao);
  for (const [k, x] of lista.entries()) {
    const v = x.cena.visual;
    if (v.tipo !== "grafico" || v.modelo !== "lv_animal3d" || !v.dados) { antes = undefined; continue; }
    const d = { ...v.dados };
    if (antes && d.camera === antes.camera) {
      const opcoes = [...(TROCA[String(d.camera)] ?? []), ...ABERTAS3D].filter((c) => c !== antes!.camera && (!d.raiox || !c.startsWith("aerea")));
      // cena que mostra uma parte (chifre, cupim, órgão de perto) troca para outro ângulo perto dela, não para longe
      const perto = TROCA[String(d.camera)]?.find((c) => c !== antes!.camera);
      d.camera = d.briga ? (antes.camera === "briga" ? "briga_frente" : "briga") : (d.destaque || d.orgao === "chifre" || d.companheiro) && perto ? perto : opcoes[k % opcoes.length];
    }
    // andar duas vezes seguidas: a 2ª para (comer só se a fala fala de comer); fala de bater/quebrar mostra o bater
    const fimK = k + 1 < lista.length ? lista[k + 1].de : fim;
    const falaK = palavras.filter((q) => q.inicio >= x.de - 0.02 && q.inicio < fimK - 0.02).map((q) => q.palavra).join(" ");
    if (/\bbat[ea]|quebr/i.test(falaK) && elencoSabe(d, "bater")) d.acao = "bater";
    else if (antes && d.acao === antes.acao && d.acao === "andar" && !d.raiox) d.acao = /com[ei]|mastig|alimenta/i.test(falaK) ? "comer" : "parado";
    else if (d.acao === "comer" && !/com[ei]|mastig|alimenta|beb/i.test(falaK)) d.acao = "parado";
    const aberta = !d.destaque && !d.raiox && !d.briga && !d.filhote && ABERTAS3D.includes(String(d.camera));
    // bando automático só em cena simples (com tinta, mapa ou os dois juntos ele confundia a história)
    if (aberta && d.modelo3d && !d.efeito && !d.mapa && !d.companheiro && abertas++ % 2 === 0) d.bando = true;
    x.cena = { ...x.cena, visual: { ...v, dados: d } };
    antes = d;
  }
  const cenas = lista.map((x, k) => {
    const a = k + 1 < lista.length ? lista[k + 1].de : fim;
    const fala = palavras.filter((p) => p.inicio >= x.de - 0.02 && p.inicio < a - 0.02).map((p) => p.palavra).join(" ");
    return { ...x.cena, id: `C${String(k + 1).padStart(2, "0")}`, de_s: r2(x.de), ate_s: r2(a), fala: fala || x.cena.fala, transicao: (ok && !ok.includes(x.cena.transicao) ? ok[0] : x.cena.transicao) as Cena["transicao"] };
  });
  return { ...plano, cenas };
}

export function ajustarClipes(plano: Plano, cat: Catalogo, max: number): Plano {
  const cenas = plano.cenas.map((c) => {
    const alvo = c.visual.tipo === "clipe" ? c.visual : c.visual.fundo;
    const clipe = alvo && cat.clipes.find((x) => x.arquivo === alvo.clipe);
    if (!alvo || !clipe) return c;
    const dur = Math.min(c.ate_s - c.de_s, max);
    const ps = clipe.planos;
    const k = Math.max(0, ps.findIndex((p) => alvo.inicio_s >= p.de_s && alvo.inicio_s < p.ate_s));
    for (let j = k; j < ps.length; j++) {
      const de = j === k ? alvo.inicio_s : ps[j].de_s + 0.05;
      if (ps[j].ate_s - de < dur) continue;
      const novo = c.visual.tipo === "clipe" ? { ...c.visual, inicio_s: r2(de) } : { ...c.visual, fundo: { clipe: alvo.clipe, inicio_s: r2(de) } };
      return { ...c, visual: novo } as Cena;
    }
    return c;
  });
  return { ...plano, cenas };
}
