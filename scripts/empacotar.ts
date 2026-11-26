// Zip compartilhável do SHARINGAN (código aberto, MIT): os arquivos do projeto como estão agora (os do git e os novos
// que não estão no .gitignore), sem o que é só nosso, + as skills do Claude (skills-claude/) + o conector do Claude Code
// (mcp-sharingan/) + o manifesto (hash de cada arquivo, que o atualizador usa para saber o que a pessoa mudou).
// uso: node scripts/empacotar.ts [--com-trava]   → <SHARINGAN_DIST ou projetos/_dist>/SHARINGAN-<data>.zip
//   --com-trava: liga a trava de acesso por e-mail (porteiro/publico.json). Sem ela, abre sem login.
//   --completo: o pacote pessoal, com TUDO (contas conectadas, bancos, moldes, configurações, skills de cliente, plugins
//               do Claude, histórico do git, ferramentas e referências). Só fica de fora o que se baixa/gera sozinho de
//               novo (node_modules, .cache com os modelos, .temp) e os vídeos dos projetos.
//               → SHARINGAN-COMPLETO-<data>.zip. Tem login e chaves: guarde só para você.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import "../src/pasta-temp.ts";

const RAIZ = join(import.meta.dirname, "..");
// fica de fora: material nosso, de estudo, de outro produto ou pessoal
export const FORA = [/^resultados\//, /^estudo\//, /^perfis\//, /^porteiro\//, /^testes\/porteiro\.test\.ts$/, /^\.mcp\.json$/, /^AGENTS\.md$/, /^ECONOMIA/, /^PLANO-/, /julia/i, /^exemplos\//, /^graficos\/teste-/, /^sharingan\.json$/, /^acesso\.json$/, /^\.contas\//, /^moldes-cortes\//, /^satisfatorios\//, /^audios\//, /^cenas\//, /^musicas\//, /^musicas-youtube\//, /^ideias\.json$/, /^\.cache/, /^\.temp\//, /^projetos\//, /^node_modules\//];
// skills do Claude que não vão: de clientes, e as da própria Anthropic (sincronizadas da conta; todo Claude já tem)
export const SKILLS_FORA = ["catavento", "flordemaio", "synced"];
// pacote de venda enxuto: só as skills do próprio AINCRAD (as de motion/design de terceiros pesam ~90 MB e não são do produto)
export const SKILLS_DO_PRODUTO = ["sharingan-cerebro", "estilo-de-corte"];
// e fica de fora: material de divulgação, memes de terceiros, extras e plugins pessoais, e os atalhos com o nome antigo
export const FORA_VENDA = [/^landing-aincrad\//, /^ebook-aincrad\//, /^exemplo-thumbnail\.jpg$/, /^extras\//, /^memes\//, /^plugins-claude\//, /^LEIA-VERSAO-HERMES\.txt$/,
  /^Abrir SHARINGAN\./, /^Instalar SHARINGAN\.bat$/, new RegExp(`^skills-claude\/(?!(${SKILLS_DO_PRODUTO.join("|")})\/)`)];
/** Nome do produto (pasta de dentro do zip e nome do arquivo). */
export const PRODUTO = "AINCRAD";

// tar do Windows (o do Git Bash lê "D:" como servidor remoto)
export const TAR = process.platform === "win32" ? "C:/Windows/System32/tar.exe" : "tar";
export const hash = (buf: Buffer) => createHash("sha256").update(buf).digest("hex").slice(0, 32);

/** No pacote completo só fica de fora o que se gera sozinho de novo e os vídeos dos projetos. */
export const FORA_COMPLETO = [
  // o que se gera sozinho de novo e os vídeos dos projetos
  /^node_modules\//, /^\.cache\//, /^\.temp\//, /^projetos\//, /^\.ferramentas\//, /^\.instalado$/,
  // NADA pessoal, nem no completo: contas e logins (tokens, perfis do navegador), configuração, ideias, acesso, o
  // histórico do git (tem o e-mail de quem fez cada commit) e o porteiro da venda
  /^\.contas\//, /^sharingan\.json$/, /^acesso\.json$/, /^\.acesso\//, /^ideias\.json$/, /^\.git\//, /^porteiro\//, /^perfis\//, /^\.claude\/settings\.local\.json$/,
];
/** Skills que nunca vão em zip nenhum: as de clientes (o completo leva as sincronizadas da Anthropic). */
export const SKILLS_DE_CLIENTE = ["catavento", "flordemaio"];
/** Todos os arquivos da pasta (inclusive os que o git ignora), em caminho com "/". */
export function todosOsArquivos(raiz: string, fora: RegExp[], rel = ""): string[] {
  return readdirSync(join(raiz, rel), { withFileTypes: true }).flatMap((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (fora.some((x) => x.test(e.isDirectory() ? `${r}/` : r))) return [];
    if (e.isDirectory()) return todosOsArquivos(raiz, fora, r);
    return e.isFile() ? [r] : [];
  });
}

if (import.meta.main) {
  const versao = new Date().toISOString().slice(0, 10);
  const completo = process.argv.includes("--completo");
  const lista = completo ? todosOsArquivos(RAIZ, FORA_COMPLETO) : execFileSync("git", ["-c", "core.quotepath=false", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: RAIZ, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0");
  const arquivos = [...new Set(lista)].filter((f) => f && (completo || ![...FORA, ...FORA_VENDA].some((r) => r.test(f))) && existsSync(join(RAIZ, f)) && statSync(join(RAIZ, f)).isFile());
  const pasta = join(process.env.TEMP ?? RAIZ, `pacote-${versao}`, PRODUTO);
  rmSync(dirname(pasta), { recursive: true, force: true });
  mkdirSync(pasta, { recursive: true });
  for (const f of arquivos) {
    mkdirSync(dirname(join(pasta, f)), { recursive: true });
    cpSync(join(RAIZ, f), join(pasta, f));
  }
  // trava de acesso: só com --com-trava (o SHARINGAN aberto não pede login)
  const pub = join(RAIZ, "porteiro", "publico.json");
  if (process.argv.includes("--com-trava")) {
    if (!existsSync(pub)) throw new Error("--com-trava sem porteiro/publico.json (rode node scripts/gerar-chave-passe.ts <endereço>)");
    const { porteiro, chave } = JSON.parse(readFileSync(pub, "utf8"));
    writeFileSync(join(pasta, "src", "plataforma", "chave-passe.ts"), `// gerado pelo empacotar a partir de porteiro/publico.json
export const PORTEIRO: string | null = ${JSON.stringify(porteiro)};
export const CHAVE_PUBLICA: string | null = ${JSON.stringify(chave)};
`);
    console.log(`trava de acesso ligada no pacote (${porteiro})`);
  } else console.log("pacote sem trava de acesso (abre sem login)");
  // o app do Google (API do YouTube) de quem empacota vai junto: quem instala só conecta o canal com a conta Google
  const apps = join(RAIZ, ".contas", "apps.json");
  // no pacote de venda NÃO vai: a cota da API do YouTube é por app (~6 envios por dia), então cada comprador cria o
  // seu app (a aba Uploads ensina). Só com --com-app-google (pacote para você mesmo ou para um cliente só).
  if (existsSync(apps) && (completo || process.argv.includes("--com-app-google"))) {
    const yt = JSON.parse(readFileSync(apps, "utf8")).youtube;
    if (yt?.client_id) {
      writeFileSync(join(pasta, "src", "uploads", "app-padrao.json"), JSON.stringify({ youtube: yt }, null, 1));
      if (!arquivos.includes("src/uploads/app-padrao.json")) arquivos.push("src/uploads/app-padrao.json");
      console.log("app do Google (API do YouTube) embutido: quem instalar só conecta o canal");
    }
  }
  const manifesto = { versao, arquivos: Object.fromEntries(arquivos.map((f) => [f, hash(readFileSync(join(pasta, f)))])) };
  writeFileSync(join(pasta, "manifesto.json"), JSON.stringify(manifesto, null, 1));

  // skills do Claude de quem empacota (menos as de cliente) → o instalador copia para o Claude de quem instala
  const origemSkills = join(homedir(), ".claude", "skills");
  const skills = existsSync(origemSkills) ? readdirSync(origemSkills).filter((n) => (completo ? !SKILLS_DE_CLIENTE.includes(n) : SKILLS_DO_PRODUTO.includes(n)) && statSync(join(origemSkills, n)).isDirectory()) : [];
  // skill que é atalho (link) para outra pasta: copia o conteúdo de verdade
  for (const n of skills) cpSync(join(origemSkills, n), join(pasta, "skills-claude", n), { recursive: true, dereference: true });
  // caminho da pasta de usuário de quem empacota escrito nas skills (C:/Users/<nome>/...) vira "~" (a pasta de quem instala)
  const casa = homedir();
  const variantes = [casa, casa.replace(/\\/g, "/"), casa.replace(/\\/g, "\\\\")].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => b.length - a.length);
  const trocarCasa = (d: string): number => readdirSync(d, { withFileTypes: true }).reduce((n, e) => {
    const f = join(d, e.name);
    if (e.isDirectory()) return n + trocarCasa(f);
    if (!/\.(md|txt|json|ya?ml|sh|ps1|py|js|ts|mjs|toml)$/i.test(e.name) || statSync(f).size > 2_000_000) return n;
    const t = readFileSync(f, "utf8");
    const novo = variantes.reduce((s, v) => s.split(v).join("~"), t);
    if (novo === t) return n;
    writeFileSync(f, novo);
    return n + 1;
  }, 0);
  if (existsSync(join(pasta, "skills-claude"))) console.log(`${trocarCasa(join(pasta, "skills-claude"))} arquivo(s) de skill com a sua pasta de usuário trocada por ~`);
  console.log(`${skills.length} skills do Claude: ${skills.join(", ")}`);

  if (completo) {
    // os plugins do Claude Code (marketplaces e o que está instalado) e o resto da pasta D:\SHARINGAN
    const plugins = join(homedir(), ".claude", "plugins");
    if (existsSync(plugins)) {
      // sem as pastas .git dos repositórios dos plugins (histórico e configuração do git não vão em zip)
      cpSync(plugins, join(pasta, "plugins-claude"), { recursive: true, dereference: true, filter: (f) => !/[\\/]\.git([\\/]|$)/.test(f) });
      console.log(`plugins do Claude: plugins-claude/ (${trocarCasa(join(pasta, "plugins-claude"))} arquivo(s) com a sua pasta de usuário trocada por ~)`);
    }
    for (const extra of ["ferramentas", "referencias", "ligar_sharingan.py", "SHARINGAN-Claude-Alpha.mcpb"]) {
      const f = join(RAIZ, "..", extra);
      if (existsSync(f)) cpSync(f, join(pasta, "extras", extra), { recursive: true, dereference: true });
    }
    console.log("extras: ferramentas, referências e o atalho de ligar");
  }
  // conector do Claude Code (MCP do SHARINGAN), se estiver ao lado da plataforma
  const mcp = join(RAIZ, "..", "SHARINGAN-Claude-Alpha");
  if (existsSync(join(mcp, "server", "index.js"))) {
    for (const f of ["server", "manifest.json", "README.md", "LICENSE"]) if (existsSync(join(mcp, f))) cpSync(join(mcp, f), join(pasta, "mcp-sharingan", f), { recursive: true });
    console.log("conector do Claude Code: mcp-sharingan/");
  }

  // cérebro: quem compra já começa com o que o SHARINGAN aprendeu aqui (regras, virais, lições do revisor), mas SEM
  // nada pessoal: some toda linha com nome de pessoa/canal, @, link, caminho de pasta ou e-mail
  {
    const { pastaProjetos } = await import("../src/config.ts");
    const pessoal = /@|https?:|[a-z]:[\\/]|~[\\/]|\b(paulo|davy|dava|vit[ãa]o|bombastic|catavento|flor de maio|j[úu]lia|bistecone|paulinho|alanzoka|coringa|lip[ãa]o|orochinho|geek|gabriel)\b|[\w.-]+@[\w-]+\./i;
    const limpo = (t: string) => t.split(/\r?\n/).filter((l) => !pessoal.test(l)).join("\n").trim();
    const cb = join(pasta, "cerebro-base");
    mkdirSync(cb, { recursive: true });
    cpSync(join(RAIZ, "cerebro-base", "regras.md"), join(cb, "regras.md"));
    const ler = (f: string) => (existsSync(f) ? readFileSync(f, "utf8") : "");
    // regras aprendidas aqui entram nas seções da base (as linhas "- ..." de cada "## Seção")
    const apr = limpo(ler(join(pastaProjetos(), "_cerebro", "aprendidas.md")));
    if (apr) {
      let base = readFileSync(join(cb, "regras.md"), "utf8");
      let secao = "";
      for (const l of apr.split("\n")) {
        const h = /^##\s+(.+)$/.exec(l);
        if (h) { secao = h[1]; continue; }
        if (!secao || !/^\s*-\s+/.test(l)) continue;
        const regra = l.replace(/\s*\((pedido|edição|youtube|revisor|chat|manual), [\d/]+\)\s*$/, "");
        const k = base.indexOf(`## ${secao}\n`);
        if (k < 0) { base += `\n## ${secao}\n${regra}\n`; continue; }
        const fim = base.indexOf("\n## ", k + 3);
        base = fim < 0 ? `${base.trimEnd()}\n${regra}\n` : `${base.slice(0, fim)}\n${regra}${base.slice(fim)}`;
      }
      writeFileSync(join(cb, "regras.md"), base);
    }
    const virais = limpo(ler(join(pastaProjetos(), "_estagiario", "aprendizados.md")));
    if (virais) writeFileSync(join(cb, "virais.md"), virais + "\n");
    const licoes = limpo(ler(join(pastaProjetos(), "_estagiario", "licoes-do-revisor.md")));
    if (licoes) writeFileSync(join(cb, "licoes-do-revisor.md"), licoes + "\n");
    console.log(`cérebro: regras-base${apr ? " + aprendidas" : ""}${virais ? " + virais" : ""}${licoes ? " + lições do revisor" : ""} (sem nada pessoal)`);
  }
  // o zip vai para o disco dos projetos (ou SHARINGAN_DIST), não para o C:
  const destino = process.env.SHARINGAN_DIST || join(RAIZ, "projetos", "_dist");
  mkdirSync(destino, { recursive: true });
  const zip = join(destino, `${PRODUTO}-${completo ? "COMPLETO-" : ""}${versao}.zip`);
  rmSync(zip, { force: true });
  // Windows: o zip do .NET (o tar.exe trava em nomes de arquivo com acento ou chinês e deixa o zip pela metade)
  if (process.platform === "win32") {
    // um arquivo por vez, com "/" no caminho (o CreateFromDirectory do Windows PowerShell grava "\" e o Mac não abre)
    const ps = `Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$base = (Get-Item -LiteralPath $env:PASTA_ZIP).Parent.FullName.TrimEnd('\\') + '\\'
$z = [IO.Compression.ZipFile]::Open($env:ARQ_ZIP, 'Create')
try { Get-ChildItem -LiteralPath $env:PASTA_ZIP -Recurse -File -Force | ForEach-Object {
  [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $_.FullName, $_.FullName.Substring($base.Length).Replace('\\', '/'), 'Optimal') } }
finally { $z.Dispose() }`;
    execFileSync("powershell", ["-NoProfile", "-Command", ps], { env: { ...process.env, PASTA_ZIP: pasta, ARQ_ZIP: zip }, stdio: "inherit" });
  } else execFileSync("zip", ["-qry", zip, PRODUTO], { cwd: dirname(pasta), stdio: "inherit" });
  // confere: o zip tem que ter todos os arquivos copiados
  const contar = (d: string): number => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? contar(join(d, e.name)) : 1), 0);
  const esperado = contar(pasta);
  const noZip = process.platform === "win32"
    ? Number(execFileSync("powershell", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::OpenRead($env:ARQ_ZIP); ($z.Entries | Where-Object { $_.Name }).Count; $z.Dispose()`], { env: { ...process.env, ARQ_ZIP: zip }, encoding: "utf8" }).trim())
    : execFileSync("zipinfo", ["-1", zip], { encoding: "utf8" }).split("\n").filter((l) => l && !l.endsWith("/")).length;
  rmSync(dirname(pasta), { recursive: true, force: true });
  if (noZip < esperado) throw new Error(`o zip ficou incompleto: ${noZip} de ${esperado} arquivos`);
  console.log(`zip conferido: ${noZip} de ${esperado} arquivos`);
  const PESSOAL = [/\/\.contas\//, /\/sharingan\.json$/, /\/acesso\.json$/, /\/\.acesso\//, /\/ideias\.json$/, /\/\.git\//, /\/porteiro\//, /skills-claude\/(catavento|flordemaio)\//];
  const nomes = process.platform === "win32"
    ? execFileSync("powershell", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::OpenRead($env:ARQ_ZIP); $z.Entries | ForEach-Object { $_.FullName }; $z.Dispose()`], { env: { ...process.env, ARQ_ZIP: zip }, encoding: "utf8", maxBuffer: 1 << 28 }).split(/\r?\n/)
    : execFileSync("zipinfo", ["-1", zip], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\n");
  const vazou = nomes.filter((n) => PESSOAL.some((r) => r.test("/" + n)));
  if (vazou.length) { rmSync(zip, { force: true }); throw new Error(`zip apagado: tinha ${vazou.length} arquivo(s) pessoal(is), ex.: ${vazou.slice(0, 3).join(", ")}`); }
  console.log("zip conferido: nenhuma conta, login, configuração pessoal ou skill de cliente dentro");
  console.log(`${arquivos.length} arquivos + ${skills.length} skills → ${zip} (${Math.round(statSync(zip).size / 1e6)} MB)`);
}
