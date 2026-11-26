// sharingan medir <vídeo> [--saida pasta]
// sharingan perfil --nome <nome> --saida <perfil.json> <estilo.json>...
// sharingan comparar <estilo.json> <perfil.json>
// sharingan enquadrar <vídeo> [--modo fut] [--saida pasta]
// sharingan modos
// sharingan transcrever <áudio> --projeto <pasta> [--prompt "nomes difíceis"]
// sharingan decupar --projeto <pasta>   (tira as pausas; usa correcoes.json e edl.json do projeto, se tiver)
// sharingan catalogar <pasta dos clipes> --projeto <pasta>
// sharingan rascunho --projeto <pasta> [--modo fut]
// sharingan validar --projeto <pasta>
// sharingan briefing --projeto <pasta>
// sharingan montar --projeto <pasta> [--previa] [--ate-cena N]   (só depois do briefing aprovado)
// sharingan avaliar --projeto <pasta>                 (notas do vídeo montado; grava avaliacao.md e o histórico)
// sharingan aprovar --projeto <pasta> [--nota "..."]  (o vídeo aprovado entra no perfil do canal)
// sharingan limpar --projeto <pasta> [--confirmar] [--tudo]  (fim de projeto: lista e apaga vídeos/imagens baixados)
// sharingan produzir --projeto <pasta> [--clipes <pasta>] [--aprovado] [--novo-plano] [--limite-usd 0.5]   (linha de produção: até o briefing; com --aprovado monta e avalia)
// sharingan variantes --projeto <pasta> [--n 5]   (N aberturas do mesmo plano numa chamada; montar cada uma com --plano variantes/v1.json)
// sharingan roteiro-molde <pasta do molde> [--video ref.mp4]   (estrutura de roteiro da referência → <molde>/roteiro.json)
// sharingan roteiro --molde <nome> --acao remodelar|melhorar|escrever [--arquivo roteiro.txt] [--tema "..."] [--saida x.txt] [--notas] [--link url-de-referência]   (roteirista viral: só o texto limpo, para o ElevenLabs)
// sharingan plataforma [porta]   (painel local no navegador: novo vídeo, upload, andamento, briefing)
// sharingan grafico <modelo> --dados '{"texto": "..."}' --saida x.mp4 [--duracao 3] [--fundo clipe.mp4 --inicio 2] [--quadro 45]
import "./caminho-ferramentas.ts";
import "./pasta-temp.ts";
import { copyFileSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { medirVideo } from "./medir/medir.ts";
import { CATALOGO, acharModelo, garantirModelo, pastaModelosDo } from "./modelos3d/modelos.ts";
import { idsDoElenco, lerElenco } from "./modelos3d/elenco.ts";
import { EsquemaEstilo } from "./medir/esquema.ts";
import { comparar, montarPerfil, type Perfil } from "./perfil.ts";
import { carregarModo, listarModos } from "./modos.ts";
import { enquadrarClipe } from "./enquadrar/enquadrar.ts";
import { transcrever, palavrasDe, EsquemaTranscricao } from "./fala/transcrever.ts";
import { dividirEmFrases, falaEmTexto } from "./fala/frases.ts";
import { decupar } from "./fala/decupar.ts";
import { catalogar, EsquemaCatalogo } from "./catalogo/catalogar.ts";
import { rascunhoDePlano } from "./plano/rascunho.ts";
import { obrigatoriosFaltando, validarPlano } from "./plano/validar.ts";
import { briefing } from "./plano/briefing.ts";
import { EsquemaPlano } from "./plano/esquema.ts";
import { existsSync } from "node:fs";
import { produzir, tabelaDeCusto } from "./produzir/produzir.ts";
import { chamarClaude, medido } from "./produzir/claude.ts";
import { comTrava, guardado, historicoDeCusto, pedirVariantes, preverCusto } from "./produzir/economia.ts";
import { renderizarGrafico } from "./graficos/renderizar.ts";
import { montarVideo } from "./montagem/montar.ts";
import { limpar, oQueLimpar, tamanho } from "./limpar.ts";
import { iniciarPlataforma } from "./plataforma/servidor.ts";
import { pastaProjetos } from "./config.ts";
import { fichaDoMolde } from "./plataforma/ficha.ts";
import { referenciasDoMolde } from "./plataforma/referencias.ts";
import { estruturaDoLink } from "./roteiro/link.ts";
import { ACOES, lerMoldeRoteiro, roteiroDoMolde, roteirista, notasEmTexto, type Acao } from "./roteiro/roteiro.ts";
import { avaliar, juntarEvidencias, relatorio } from "./avaliar/avaliar.ts";
import { adicionarAoPerfil, gravarPerfil, lerHistorico, lerPerfil, registrarNoHistorico, semOVideo } from "./avaliar/canal.ts";
import { LAYOUTS, type ModeloGrafico } from "../graficos/layout/pecas.ts";
import { problemasDoLayout } from "../graficos/layout/conferir.ts";

const lerEstilo = (a: string) => EsquemaEstilo.parse(JSON.parse(readFileSync(a, "utf8")));

async function main() {
  const [comando, ...resto] = process.argv.slice(2);
  // cortes de live (aba Cortes): opções próprias, em src/cortes/cli.ts
  if (comando === "cortes") return (await import("./cortes/cli.ts")).cortesCli(resto);
  // banco de memes: a IA olha cada meme novo da pasta memes/ e anota quando ele combina (memes/.catalogo.json)
  if (comando === "memes") {
    const { catalogarMemes } = await import("./cortes/memes.ts");
    const { chamarClaude, medido } = await import("./produzir/claude.ts");
    const { RAIZ_APP } = await import("./config.ts");
    const r = await catalogarMemes(medido(join(RAIZ_APP, ".cache"), chamarClaude));
    return console.log(`memes catalogados: ${r.total} (${r.novos} novo(s))`);
  }
  // agente ao vivo: assiste uma live e faz os cortes enquanto ela acontece
  //   sharingan aovivo --link <url ou arquivo> --nome <nome> [--forca 7] [--janela 120] [--max 20] [--texto "..."] [--nomes "..."]
  if (comando === "aovivo") {
    const { values: v } = parseArgs({ args: resto, options: { link: { type: "string" }, nome: { type: "string" }, forca: { type: "string" }, "nota-min": { type: "string" }, janela: { type: "string" }, max: { type: "string" }, texto: { type: "string" }, nomes: { type: "string" }, "sem-brolls": { type: "boolean" }, "sem-internet": { type: "boolean" }, musica: { type: "string" }, rapido: { type: "boolean" }, postar: { type: "string" }, "por-dia": { type: "string" }, "postar-ig": { type: "string" }, "min-dur": { type: "string" } } });
    if (!v.link || !v.nome) throw new Error("uso: sharingan aovivo --link <url da live> --nome <nome>");
    const { agenteAoVivo } = await import("./aovivo/agente.ts");
    return agenteAoVivo({ link: v.link, nome: v.nome, forca: v.forca ? Number(v.forca) : undefined, notaMinima: v["nota-min"] ? Number(v["nota-min"]) : undefined, janela: v.janela ? Number(v.janela) : undefined, maxClipes: v.max ? Number(v.max) : undefined, minDur: v["min-dur"] ? Number(v["min-dur"]) : undefined, texto: v.texto, nomes: v.nomes, brolls: !v["sem-brolls"], brollInternet: !v["sem-internet"], musica: (v.musica as "auto" | "minhas" | "nenhuma" | undefined) ?? "auto", rapido: !!v.rapido, postar: v.postar || v["postar-ig"] ? { conta: v.postar ?? "", porDia: Number(v["por-dia"]) || 3, ...(v["postar-ig"] ? { instagram: v["postar-ig"] } : {}) } : null });
  }
  if (comando === "cerebro") {
    // sharingan cerebro ver [roteirista|diretor|revisor|postagem|narrado|roteiro]
    // sharingan cerebro ensinar "sempre termine logo depois da risada" [--secao Roteiro]
    // sharingan cerebro esquecer "texto da regra"
    const { values: v, positionals: ps } = parseArgs({ args: resto, allowPositionals: true, options: { secao: { type: "string" } } });
    const cb = await import("./cerebro/cerebro.ts");
    const [acao, ...txt] = ps;
    if (acao === "ensinar") { const ok = cb.ensinar(txt.join(" "), "chat", (cb.SECOES as readonly string[]).includes(v.secao ?? "") ? (v.secao as never) : undefined); return console.log(ok ? `aprendido (${cb.secaoDe(txt.join(" "))})` : "já sabia (ou a regra está curta demais)"); }
    if (acao === "esquecer") return console.log(cb.esquecer(txt.join(" ")) ? "esquecido" : "não achei essa regra");
    const ag = (txt[0] ?? "roteirista") as "roteirista";
    return console.log(cb.cerebroPara(["roteirista", "diretor", "revisor", "postagem", "narrado", "roteiro"].includes(ag) ? ag : "roteirista", 6000));
  }
  const { values, positionals } = parseArgs({
    args: resto,
    allowPositionals: true,
    options: { saida: { type: "string" }, nome: { type: "string" }, modo: { type: "string" }, projeto: { type: "string" }, prompt: { type: "string" }, dados: { type: "string" }, duracao: { type: "string" }, previa: { type: "boolean" }, "ate-cena": { type: "string" }, "ate-s": { type: "string" }, nota: { type: "string" }, fundo: { type: "string" }, inicio: { type: "string" }, quadro: { type: "string" }, "sem-folhas": { type: "boolean" }, confirmar: { type: "boolean" }, tudo: { type: "boolean" }, clipes: { type: "string" }, aprovado: { type: "boolean" }, "novo-plano": { type: "boolean" }, "limite-usd": { type: "string" }, n: { type: "string" }, plano: { type: "string" }, video: { type: "string" }, molde: { type: "string" }, acao: { type: "string" }, arquivo: { type: "string" }, tema: { type: "string" }, notas: { type: "boolean" }, link: { type: "string" } },
  });

  if (comando === "plataforma") return iniciarPlataforma(Number(positionals[0]) || undefined);

  if (comando === "ficha-molde") {
    // ficha de estilo do molde (olhando a referência medida) e liga ele ao kit universal
    const pasta = positionals[0];
    if (!pasta) throw new Error("uso: sharingan ficha-molde <pasta do molde>");
    const tema = await fichaDoMolde(resolve(pasta), medido(resolve(pasta), chamarClaude));
    console.log(`Ficha do molde: ${tema.descricao}`);
    return;
  }

  if (comando === "referencias-molde") {
    // mede o vídeo enviado e os links do molde (até 5), junta as medidas e refaz a ficha e o roteiro
    const pasta = positionals[0];
    if (!pasta) throw new Error("uso: sharingan referencias-molde <pasta do molde>");
    await referenciasDoMolde(resolve(pasta), medido(resolve(pasta), chamarClaude), (m) => console.log(m));
    console.log("Referências medidas.");
    return;
  }

  if (comando === "roteiro-molde") {
    // estrutura de roteiro do molde, tirada da fala da referência: sharingan roteiro-molde <pasta> [--video ref.mp4]
    const pasta = positionals[0];
    if (!pasta) throw new Error("uso: sharingan roteiro-molde <pasta do molde> [--video referência]");
    const r = await roteiroDoMolde(resolve(pasta), medido(resolve(pasta), chamarClaude), { video: values.video && resolve(values.video) });
    console.log(r ? `Roteiro do molde: ${r.blocos.map((b) => b.nome).join(" → ")} · ${r.formula}` : "A referência não tem fala: o molde fica sem estrutura de roteiro.");
    return;
  }

  if (comando === "roteiro") {
    // agente roteirista viral: sharingan roteiro --molde <nome> --acao remodelar|melhorar|escrever [--arquivo x.txt] [--tema "..."] [--saida x.md]
    const acao = values.acao as Acao;
    if (!values.molde || !ACOES.includes(acao)) throw new Error(`uso: sharingan roteiro --molde <nome> --acao ${ACOES.join("|")} [--arquivo roteiro.txt] [--tema "..."]`);
    const pasta = resolve("moldes", values.molde);
    if (!existsSync(join(pasta, "molde.json"))) throw new Error(`molde não existe: ${values.molde}`);
    const texto = values.arquivo ? readFileSync(values.arquivo, "utf8") : undefined;
    const chamar = medido(pasta, chamarClaude);
    const referencia = values.link ? await estruturaDoLink(values.link, chamar, { aviso: (m) => console.error(`· ${m}`) }) : null;
    if (referencia) console.error(`· referência: ${referencia.formula}`);
    const r = await roteirista({ acao, ...lerMoldeRoteiro(pasta), texto, tema: values.tema, referencia }, chamar);
    // só o texto falado, pronto para colar no ElevenLabs; as notas só com --notas
    if (values.saida) writeFileSync(values.saida, r.texto + "\n");
    console.log(r.texto);
    if (values.notas) console.log("\n" + notasEmTexto(r));
    return;
  }

  if (comando === "modelo3d") {
    // baixa (se faltar) o modelo 3D de um animal do catálogo para a pasta do vídeo: sharingan modelo3d <animal ou id> --projeto <pasta>
    // (animal fora do catálogo: o elenco acha na internet quando o vídeo é produzido)
    const pedido = positionals.join(" ");
    const m = CATALOGO.find((x) => x.id === pedido) ?? acharModelo(pedido);
    if (!m) throw new Error(`"${pedido}" não está no catálogo; rode a produção do vídeo: o elenco procura o modelo na internet`);
    if (!values.projeto) throw new Error("uso: sharingan modelo3d <animal> --projeto <pasta do vídeo> (o modelo fica só no vídeo)");
    console.log(await garantirModelo(m.id, pastaModelosDo(resolve(values.projeto))));
    return;
  }

  if (comando === "medir") {
    const video = positionals[0];
    if (!video) throw new Error("uso: sharingan medir <vídeo> [--saida pasta]");
    const saida = values.saida ?? join("resultados", "medidas", basename(video, extname(video)));
    const inicio = Date.now();
    const e = await medirVideo(resolve(video), { saida, semFolhas: values["sem-folhas"], aviso: (m) => console.error(`· ${m}`) });
    console.log(`Pronto em ${Math.round((Date.now() - inicio) / 1000)} s → ${join(saida, "estilo.md")}`);
    console.log(`Plano típico ${e.ritmo.plano_mediana_s} s · ${e.ritmo.cortes_por_min} cortes/min · borda preta ${Math.round(e.imagem.com_borda_preta * 100)}%`);
    return;
  }

  if (comando === "perfil") {
    if (!values.nome || !values.saida || !positionals.length) throw new Error("uso: sharingan perfil --nome <nome> --saida <perfil.json> <estilo.json>...");
    const p = montarPerfil(values.nome, positionals.map(lerEstilo));
    mkdirSync(dirname(values.saida), { recursive: true });
    writeFileSync(values.saida, JSON.stringify(p, null, 2));
    console.log(`Perfil ${p.nome} com ${p.videos.length} vídeos → ${values.saida}`);
    return;
  }

  if (comando === "comparar") {
    const [estilo, perfil] = positionals;
    if (!estilo || !perfil) throw new Error("uso: sharingan comparar <estilo.json> <perfil.json>");
    const c = comparar(lerEstilo(estilo), JSON.parse(readFileSync(perfil, "utf8")) as Perfil);
    console.log(`Distância média até o perfil: ${c.distancia_media} (0 = igual). Dentro da faixa: ${Math.round(c.dentro_da_faixa * 100)}%`);
    for (const i of c.itens) console.log(`  ${i.dentro ? "ok " : "-- "} ${i.nome}: ${i.valor} (perfil ${i.min} a ${i.max}, mediana ${i.mediana}) distância ${i.distancia}`);
    return;
  }

  if (comando === "enquadrar") {
    const video = positionals[0];
    if (!video) throw new Error("uso: sharingan enquadrar <vídeo> [--modo fut] [--saida pasta]");
    const modo = carregarModo(values.modo ?? "fut");
    const saida = values.saida ?? join("resultados", "enquadrar", basename(video, extname(video)));
    const inicio = Date.now();
    const e = await enquadrarClipe(resolve(video), modo, saida, { aviso: (m) => console.error(`· ${m}`) });
    console.log(`Pronto em ${Math.round((Date.now() - inicio) / 1000)} s → ${saida}`);
    for (const p of e.planos) console.log(`  ${p.de_s.toFixed(2)}–${p.ate_s.toFixed(2)} s: ${p.assunto}, câmera ${p.camera}, zoom ${p.zoom}, ampliação ${p.ampliacao}x`);
    for (const a of e.avisos) console.log(`  aviso: ${a}`);
    const c = e.conferencia;
    if (c) console.log(`Conferência: ${c.passou ? "PASSOU" : "REPROVOU"} · borda preta ${Math.round(c.com_borda_preta * 100)}% · rostos no centro ${c.rostos_no_centro}/${c.rostos_conferidos} (+${c.rostos_fora_por_limite} no limite da imagem)`);
    if (c && !c.passou) process.exitCode = 2;
    return;
  }

  if (comando === "grafico") {
    const modelo = positionals[0] as ModeloGrafico;
    if (!modelo || !(modelo in LAYOUTS) || !values.saida) throw new Error(`uso: sharingan grafico <${Object.keys(LAYOUTS).join("|")}> --dados '{...}' --saida arquivo`);
    const dados = JSON.parse(values.dados ?? "{}");
    const l = LAYOUTS[modelo](dados);
    for (const a of [...l.avisos, ...problemasDoLayout(l)]) console.log(`  aviso: ${a}`);
    const inicio = Date.now();
    await renderizarGrafico({
      modelo, dados, saida: resolve(values.saida), duracao_s: Number(values.duracao ?? 3),
      fundo: values.fundo ? { arquivo: resolve(values.fundo), inicio_s: Number(values.inicio ?? 0) } : undefined,
      quadro: values.quadro !== undefined ? Number(values.quadro) : undefined,
      aviso: (m) => console.error(`· ${m}`),
    });
    console.log(`Pronto em ${Math.round((Date.now() - inicio) / 1000)} s → ${values.saida}`);
    return;
  }

  // ---- Etapa 3: fala, catálogo, plano e briefing (tudo dentro da pasta do projeto)
  const projeto = values.projeto;
  const arq = (nome: string) => join(projeto!, nome);
  const lerJson = (nome: string) => JSON.parse(readFileSync(arq(nome), "utf8"));
  const precisa = (nome: string, comoFazer: string) => {
    if (!existsSync(arq(nome))) throw new Error(`falta ${arq(nome)}: rode antes "${comoFazer}"`);
  };
  if (["transcrever", "decupar", "catalogar", "rascunho", "validar", "briefing", "montar", "avaliar", "aprovar", "limpar", "produzir", "variantes"].includes(comando) && !projeto) {
    throw new Error(`uso: sharingan ${comando} ... --projeto <pasta do projeto>`);
  }

  if (comando === "transcrever") {
    const audio = positionals[0];
    if (!audio) throw new Error("uso: sharingan transcrever <áudio> --projeto <pasta>");
    mkdirSync(projeto!, { recursive: true });
    const t = await transcrever(resolve(audio), arq("transcricao.json"), { prompt: values.prompt, aviso: (m) => console.error(`· ${m}`) });
    const frases = dividirEmFrases(palavrasDe(t));
    writeFileSync(arq("fala.md"), falaEmTexto(frases));
    console.log(`Transcrito no ${t.dispositivo === "cuda" ? "placa de vídeo" : "processador"} em ${t.segundos_gastos} s: ${palavrasDe(t).length} palavras, ${frases.length} frases → ${arq("fala.md")}`);
    return;
  }

  if (comando === "produzir") {
    mkdirSync(projeto!, { recursive: true });
    // custo previsto pelo histórico; resposta guardada não gasta; com --limite-usd, para antes de passar do limite
    const previsto = preverCusto(historicoDeCusto([pastaProjetos(), resolve("moldes")]));
    const pontos = Object.entries(previsto).filter(([p]) => ["fala", "clipes", "plano", "plano_correcao", "briefing"].includes(p));
    if (!values.aprovado && pontos.length) console.error(`· custo previsto (média do histórico): ${pontos.map(([p, x]) => `${p} US$ ${x.usd.toFixed(3)}`).join(" · ")}`);
    const base = values["limite-usd"] ? comTrava(Number(values["limite-usd"]), previsto, chamarClaude) : chamarClaude;
    const usos = await produzir({ projeto: projeto!, clipes: values.clipes, aprovado: values.aprovado, novoPlano: values["novo-plano"], chamar: medido(projeto!, guardado(projeto!, base)), aviso: (m) => console.error(`· ${m}`) });
    console.log(values.aprovado ? "Montado e avaliado." : `Briefing pronto → ${arq("briefing.md")}. Aprove e rode de novo com --aprovado.`);
    if (Object.keys(usos).length) console.log(tabelaDeCusto(usos));
    return;
  }

  if (comando === "variantes") {
    // várias aberturas do mesmo plano numa chamada só; no montar, as cenas iguais saem do cache de render
    const n = Number(values.n ?? 5);
    const planos = await pedirVariantes(EsquemaPlano.parse(lerJson("cenas.json")), n, medido(projeto!, guardado(projeto!, chamarClaude)), "Você escreve ganchos de texto na tela para a abertura de vídeos. Responda só JSON.");
    mkdirSync(arq("variantes"), { recursive: true });
    planos.forEach((p, k) => writeFileSync(arq(join("variantes", `v${k + 1}.json`)), JSON.stringify(p, null, 2)));
    console.log(`${planos.length} variantes → ${arq("variantes")}. Monte cada uma: sharingan montar --projeto ${projeto} --plano variantes/v1.json`);
    return;
  }

  if (comando === "limpar") {
    // sem --confirmar só lista; com --confirmar apaga (o vídeo final fica, a não ser com --tudo)
    const itens = oQueLimpar(projeto!, { tudo: values.tudo });
    const total = itens.reduce((s, i) => s + i.bytes, 0);
    if (!values.confirmar) {
      console.log(`Limpeza de ${projeto}: ${itens.length} arquivos de vídeo/imagem, ${tamanho(total)} (nada apagado ainda).`);
      for (const i of itens.slice(0, 15)) console.log(`  ${tamanho(i.bytes).padStart(7)}  ${i.arquivo}`);
      if (itens.length > 15) console.log(`  ... e mais ${itens.length - 15}`);
      console.log(`Para apagar: sharingan limpar --projeto ${projeto} --confirmar${values.tudo ? " --tudo" : ""}`);
      return;
    }
    console.log(`Apagado: ${itens.length} arquivos, ${tamanho(limpar(itens, projeto!))} liberados.`);
    return;
  }

  if (comando === "decupar") {
    precisa("transcricao.json", "sharingan transcrever");
    const t = EsquemaTranscricao.parse(lerJson("transcricao.json"));
    const correcoes = existsSync(arq("correcoes.json")) ? (lerJson("correcoes.json") as Record<string, string>) : {};
    // edl.json: {"cortes": [{"de": 12.3, "ate": 15.8, "motivo": "tomada repetida"}]}, no tempo do áudio original
    const cortes = existsSync(arq("edl.json")) ? (lerJson("edl.json").cortes as { de: number; ate: number }[]) : [];
    const r = await decupar(arq(t.arquivo ?? "narracao.wav"), t, arq("narracao_decupada.wav"), correcoes, undefined, cortes);
    writeFileSync(arq("transcricao_decupada.json"), JSON.stringify(r.transcricao, null, 1));
    writeFileSync(arq("decupagem.json"), JSON.stringify({ duracao_original_s: r.duracao_original_s, duracao_s: r.duracao_s, trechos: r.trechos }, null, 1));
    writeFileSync(arq("fala_decupada.md"), falaEmTexto(dividirEmFrases(palavrasDe(r.transcricao))));
    console.log(`Decupado: ${r.duracao_original_s.toFixed(1)} s → ${r.duracao_s.toFixed(1)} s (${r.trechos.length} trechos falados${cortes.length ? `, ${cortes.length} cortes do editor` : ""}) → ${arq("narracao_decupada.wav")}`);
    return;
  }

  if (comando === "catalogar") {
    const pasta = positionals[0];
    if (!pasta) throw new Error("uso: sharingan catalogar <pasta dos clipes> --projeto <pasta>");
    mkdirSync(projeto!, { recursive: true });
    const c = await catalogar(resolve(pasta), arq("catalogo.json"), (m) => console.error(`· ${m}`));
    const sem = c.clipes.filter((x) => !x.descricao).length;
    console.log(`${c.clipes.length} clipes no catálogo → ${arq("catalogo.json")}${sem ? ` (${sem} ainda sem descrição: olhar as folhas em folhas-clipes/)` : ""}`);
    return;
  }

  if (comando === "avaliar" || comando === "aprovar") {
    precisa("cenas.json", "sharingan rascunho");
    precisa("montagem/medida/estilo.json", "sharingan montar");
    const modo = carregarModo(lerJson("cenas.json").modo);
    const estilo = lerJson("montagem/medida/estilo.json");
    const sha: string = estilo.arquivo.sha256;
    if (comando === "aprovar") {
      if (!modo.perfil_canal) throw new Error(`o modo ${modo.nome} não tem perfil_canal`);
      const nome = projeto!.split(/[\/]/).filter(Boolean).pop()!;
      const p = adicionarAoPerfil(lerPerfil(modo.perfil_canal), `canal-${modo.nome}`, nome, estilo);
      gravarPerfil(modo.perfil_canal, p);
      writeFileSync(arq("aprovacao.json"), JSON.stringify({ data: new Date().toISOString(), sha256: sha, nota: values.nota ?? null }, null, 2));
      console.log(`Aprovado: ${nome} entrou no perfil do canal (${p.videos.length} vídeo(s)) → ${modo.perfil_canal}`);
      return;
    }
    // alvo: o perfil do canal sem este vídeo (se sobrar algum); depois a referência medida
    const canal = lerPerfil(modo.perfil_canal);
    const canalSem = canal ? semOVideo(canal, sha) : null;
    const referencia = lerPerfil(modo.perfil_estilo);
    const perfis = [canalSem, referencia].filter((x): x is Perfil => !!x);
    const a = avaliar(await juntarEvidencias(projeto!, perfis), modo);
    writeFileSync(arq("avaliacao.json"), JSON.stringify(a, null, 2));
    writeFileSync(arq("avaliacao.md"), relatorio(a, projeto!));
    registrarNoHistorico(projeto!, a, sha);
    console.log(`Nota geral ${a.nota_geral} · portão ${a.portao.passou ? "PASSOU" : "REPROVOU"} → ${arq("avaliacao.md")}`);
    for (const p of a.partes) console.log(`  ${p.nome}: ${p.nota}${p.achados.length ? ` · ${p.achados[0]}` : ""}`);
    const anteriores = lerHistorico().filter((h) => h.projeto !== projeto);
    if (anteriores.length) console.log(`  (média das ${anteriores.length} avaliações anteriores de outros projetos: ${(anteriores.reduce((s, h) => s + h.nota_geral, 0) / anteriores.length).toFixed(1)})`);
    return;
  }

  if (["rascunho", "validar", "briefing", "montar"].includes(comando)) {
    precisa("transcricao.json", "sharingan transcrever");
    // com decupagem feita, o vídeo segue a narração sem pausas
    const t = EsquemaTranscricao.parse(lerJson(existsSync(arq("transcricao_decupada.json")) ? "transcricao_decupada.json" : "transcricao.json"));
    const palavras = palavrasDe(t);
    const catalogo = existsSync(arq("catalogo.json")) ? EsquemaCatalogo.parse(lerJson("catalogo.json")) : null;
    const modo = carregarModo(values.modo ?? (existsSync(arq("cenas.json")) ? lerJson("cenas.json").modo : "fut"));
    // formato escolhido na plataforma (9:16, 1:1...) manda no tamanho, nos modos de molde (o documentário é 16:9)
    if (existsSync(arq("formato.json")) && modo.composicao !== "documentario") {
      const fm = lerJson("formato.json");
      modo.formato = { ...modo.formato, largura: fm.largura, altura: fm.altura };
    }
    // o molde pode limitar as peças (ex.: 3D Poly só usa o animal 3D): o validador recusa as outras
    const escolhido = existsSync(arq("molde.json")) ? lerJson("molde.json") : null;
    const doMolde = escolhido?.pasta && existsSync(join(escolhido.pasta, "molde.json")) ? JSON.parse(readFileSync(join(escolhido.pasta, "molde.json"), "utf8")) : null;
    if (Array.isArray(doMolde?.pecas) && doMolde.pecas.length) modo.graficos = { modelos: modo.graficos.modelos.filter((m) => doMolde.pecas.includes(m)) };
    const perfil = modo.perfil_estilo && existsSync(modo.perfil_estilo) ? (JSON.parse(readFileSync(modo.perfil_estilo, "utf8")) as Perfil) : null;
    if (comando === "rascunho") {
      if (!catalogo) throw new Error(`falta ${arq("catalogo.json")}: rode antes "sharingan catalogar"`);
      const plano = rascunhoDePlano({ arquivo: t.arquivo ?? "narração", duracao_s: t.duracao_s }, palavras, dividirEmFrases(palavras), catalogo, modo, perfil);
      writeFileSync(arq("cenas.json"), JSON.stringify(plano, null, 2));
      console.log(`Rascunho com ${plano.cenas.length} cenas → ${arq("cenas.json")}`);
      return;
    }
    precisa("cenas.json", "sharingan rascunho");
    const plano = EsquemaPlano.parse(lerJson(values.plano ?? "cenas.json"));
    // elenco 3D do vídeo (modelos3d/elenco.json): o validador só aceita os bichos e objetos dele
    const el = lerElenco(projeto!);
    const v = validarPlano(plano, palavras, catalogo, modo, perfil, el ? { ...idsDoElenco(el), nomes: Object.fromEntries(el.personagens.map((e) => [e.id, e.nomes])) } : undefined);
    // clipes que a pessoa marcou numa frase pela plataforma
    if (existsSync(arq("obrigatorios.json"))) v.erros.push(...obrigatoriosFaltando(plano.cenas, lerJson("obrigatorios.json").clipes));
    if (comando === "briefing") {
      writeFileSync(arq("briefing.md"), briefing(plano, v, catalogo));
      console.log(`Briefing → ${arq("briefing.md")}`);
    }
    if (comando === "montar") {
      if (v.erros.length) throw new Error(`o plano tem ${v.erros.length} erro(s); rode "sharingan validar" e corrija antes de montar`);
      if (!catalogo) throw new Error("falta o catálogo dos clipes");
      const narracao = existsSync(arq("narracao_decupada.wav")) ? arq("narracao_decupada.wav") : arq(t.arquivo ?? "narracao.wav");
      const r = await montarVideo(plano, {
        projeto: projeto!, pastaClipes: catalogo.pasta, narracao, modo, perfil,
        // prévia de N segundos: vai até a cena que alcança N s (a cena não é cortada no meio)
        previa: values.previa, ateCena: values["ate-cena"] ? Number(values["ate-cena"]) : values["ate-s"] ? (plano.cenas.findIndex((c) => c.ate_s >= Number(values["ate-s"])) + 1 || undefined) : undefined,
        aviso: (m) => console.error(`· ${m}`),
      });
      const c = r.conferencia;
      // variante: o vídeo vai para o lado do plano dela (o próximo montar não sobrescreve)
      if (values.plano) copyFileSync(r.arquivo, arq(values.plano.replace(/\.json$/i, ".mp4")));
      console.log(`Vídeo em ${r.segundos} s → ${values.plano ? arq(values.plano.replace(/\.json$/i, ".mp4")) : r.arquivo}`);
      console.log(`Conferência: ${c.passou ? "PASSOU" : "REPROVOU"} · ${c.duracao_s.toFixed(1)} s · ${c.lufs} LUFS · borda ${Math.round(c.borda_preta * 100)}% · plano típico ${c.plano_tipico_s} s · ${c.trocas_por_min} trocas/min${c.distancia_ao_perfil !== null ? ` · distância ao perfil ${c.distancia_ao_perfil}` : ""}`);
      for (const p of c.problemas) console.log(`  problema: ${p}`);
      writeFileSync(arq("montagem/conferencia.json"), JSON.stringify(r, null, 2));
      if (!c.passou) process.exitCode = 2;
      return;
    }
    console.log(`${v.ritmo.cenas} cenas, típica ${v.ritmo.mediana_s} s · ${v.erros.length} erro(s), ${v.avisos.length} aviso(s)`);
    for (const e of v.erros) console.log(`  ERRO: ${e}`);
    for (const a of v.avisos) console.log(`  aviso: ${a}`);
    if (v.erros.length) process.exitCode = 2;
    return;
  }

  if (comando === "modos") {
    for (const m of listarModos()) console.log(`${m}: ${carregarModo(m).descricao}`);
    return;
  }

  console.log("comandos: medir, perfil, comparar, enquadrar, modos, transcrever, catalogar, rascunho, validar, briefing");
  process.exitCode = 1;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
