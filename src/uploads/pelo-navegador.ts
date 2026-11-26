// Envio pelo navegador logado: o AINCRAD abre o perfil da conta numa janela e preenche a tela de envio da rede
// como a pessoa faria. Os seletores são ids das telas (não dependem do idioma); quando a rede muda a tela, é aqui que
// se ajusta.
import type { Conta } from "./contas.ts";
import { comNavegador } from "./navegador.ts";
import type { Resultado } from "./redes.ts";

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function youtubePeloNavegador(c: Conta, arquivo: string, d: { titulo: string; descricao?: string; tags?: string[] }, extra: { capa?: string }, aviso: (m: string) => void): Promise<Resultado> {
  return comNavegador(c.perfil!, async (n) => {
    aviso("abrindo o YouTube Studio");
    await n.ir("https://www.youtube.com/upload");
    await n.arquivo('input[type="file"]', arquivo, 60_000);
    aviso("enviando o vídeo");
    await n.escrever("#title-textarea #textbox", d.titulo.slice(0, 100));
    if (d.descricao) await n.escrever("#description-textarea #textbox", d.descricao.slice(0, 5000));
    const avisos: string[] = [];
    if (extra.capa) await n.arquivo("#file-loader", extra.capa, 10_000).catch(() => avisos.push("a capa não entrou (o canal precisa estar verificado para ter capa própria)"));
    await n.clicar('tp-yt-paper-radio-button[name="VIDEO_MADE_FOR_KIDS_NOT_MFK"]');
    if (d.tags?.length) {
      await n.clicar("#toggle-button");
      await n.escrever("#tags-container #text-input, ytcp-free-text-chip-bar #text-input", d.tags.join(",") + ",").catch(() => avisos.push("as tags não entraram"));
    }
    for (let i = 0; i < 3; i++) { await n.clicar("#next-button"); await dormir(1200); }
    await n.clicar('tp-yt-paper-radio-button[name="PUBLIC"]');
    const link = await n.esperar<string>(`document.querySelector(".video-url-fadeable a, a.ytcp-video-info")?.href`, 60_000, "o YouTube não mostrou o link do vídeo");
    // o envio só continua com a janela aberta: espera passar da fase de envio (o processamento segue no YouTube)
    const ate = Date.now() + 3 * 3600_000;
    for (;;) {
      const t = await n.avaliar<string>(`document.querySelector("ytcp-video-upload-progress")?.innerText ?? ""`);
      const pct = t.match(/(\d+)\s?%/);
      if (!pct || !/upload|envi|carreg/i.test(t)) break;
      aviso(`enviando ${pct[1]}%`);
      if (Date.now() > ate) throw new Error("o envio passou de 3 horas");
      await dormir(3000);
    }
    await n.clicar("#done-button", 120_000);
    await n.esperar(`!document.querySelector("ytcp-uploads-dialog #done-button")`, 60_000).catch(() => {});
    await dormir(3000);
    return { link, aviso: avisos.join("; ") || undefined };
  }, { visivel: true });
}

// botão do diálogo pelo texto (português ou inglês)
const botao = (re: RegExp) => `[...document.querySelectorAll('[role=dialog] [role=button], [role=dialog] button')].find(b => ${re}.test(b.textContent.trim()))`;

/** Reels: Novo post → Postar → vídeo → Avançar (corte) → Avançar (edição) → legenda → Compartilhar. */
export async function instagramPeloNavegador(c: Conta, arquivo: string, d: { legenda?: string }, aviso: (m: string) => void): Promise<Resultado> {
  return comNavegador(c.perfil!, async (n) => {
    aviso("abrindo o Instagram");
    await n.ir("https://www.instagram.com/");
    const usuario = await n.esperar<string>(`document.querySelector('img[alt^="Foto do perfil de"]')?.alt.replace("Foto do perfil de ", "")`, 30_000, "a conta saiu do Instagram: entre de novo");
    // o ícone já se chamou "Novo post"; em nov/2026 é "Postar" e abre direto a janela "Criar novo post"
    await n.mouse(`document.querySelector('svg[aria-label="Postar"], svg[aria-label="Post"], svg[aria-label="Novo post"], svg[aria-label="New post"], svg[aria-label="Nova publicação"], svg[aria-label="Criar"], svg[aria-label="Create"]')`);
    await dormir(1500);
    // versões antigas abriam um menu (Postar / Live / Anúncio) antes da janela
    if (!(await n.avaliar(`!!document.querySelector('[role=dialog] input[type=file]')`)))
      await n.mouse(`[...document.querySelectorAll('[role=menu] span, [role=dialog] span')].find(s => /^(Postar|Post|Publicação)$/.test(s.textContent.trim()))`, 8000).catch(() => {});
    await n.arquivo("[role=dialog] input[type=file]", arquivo);
    aviso("preparando o reel");
    // o Instagram abre o corte em 1:1 (quadrado) e cortaria o vertical: escolhe 9:16 antes de avançar
    await dormir(3000);
    await n.mouse(`(${botao(/^OK$/)})`, 4000).catch(() => {});
    await n.mouse(`document.querySelector('[role=dialog] svg[aria-label="Selecionar corte"], [role=dialog] svg[aria-label="Select crop"]')`, 30_000);
    await dormir(1000);
    await n.mouse(`[...document.querySelectorAll('[role=dialog] [role=button], [role=dialog] button')].find(b => /^9:16/.test(b.textContent.trim()) || b.querySelector('svg[aria-label*="retrato"], svg[aria-label*="ortrait"]'))`, 10_000);
    await dormir(1000);
    // "Agora os posts de vídeo são reels" (OK), depois corte e edição (Avançar)
    for (let i = 0; i < 6; i++) {
      await dormir(3000);
      if (await n.avaliar(`!!document.querySelector('[role=dialog] [contenteditable=true]')`)) break;
      await n.mouse(`(${botao(/^OK$/)}) || (${botao(/^(Avançar|Next)$/)})`, 60_000);
    }
    await n.escrever("[role=dialog] [contenteditable=true]", (d.legenda ?? "").slice(0, 2200));
    await dormir(800);
    await n.mouse(botao(/^(Compartilhar|Share)$/));
    aviso("enviando o reel");
    await n.esperar(`/(foi compartilhad|has been shared|reel compartilhad|post compartilhad)/i.test([...document.querySelectorAll('[role=dialog]')].map(x => x.innerText).join(" "))`, 30 * 60_000, "o Instagram não confirmou o envio");
    await dormir(2000);
    // link: o reel mais novo do perfil
    // (o reel já saiu: se a página demorar a abrir, fica o link do perfil; nunca marca erro aqui, senão posta de novo)
    const link = await n.ir(`https://www.instagram.com/${usuario}/`)
      .then(() => n.esperar<string>(`document.querySelector('a[href*="/reel/"]')?.href`, 30_000))
      .catch(() => `https://www.instagram.com/${usuario}/`);
    return { link };
  }, { visivel: true });
}

export async function emTeste(): Promise<Resultado> {
  throw new Error("o envio pelo navegador nesta rede ainda está em teste");
}
