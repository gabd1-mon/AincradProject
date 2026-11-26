// Sons e trilha do molde escolhido: trilha temática (graficos/public/trilhas/<molde>/<clima>.wav, ou música feita
// para o projeto em projetos/<nome>/trilhas/<clima>.wav) e o kit de efeitos (graficos/public/sons/<molde>/).
// O plano pode pedir o efeito só pelo nome ("boing"): aqui ele vira o do kit do molde.
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

const PUBLICO = join(import.meta.dirname, "..", "..", "graficos", "public");

/** Nome do molde do projeto (o pronto de onde ele veio, se for um molde novo feito de referência), ou null. */
export function moldeDoProjeto(projeto: string): string | null {
  const arq = join(projeto, "molde.json");
  if (!existsSync(arq)) return null;
  const escolhido = JSON.parse(readFileSync(arq, "utf8"));
  const pasta: string | undefined = escolhido.pasta;
  const doMolde = pasta && existsSync(join(pasta, "molde.json")) ? JSON.parse(readFileSync(join(pasta, "molde.json"), "utf8")) : {};
  const candidatos = [pasta && basename(pasta), doMolde.base, escolhido.nome].filter(Boolean) as string[];
  return candidatos.find((m) => existsSync(join(PUBLICO, "trilhas", m)) || existsSync(join(PUBLICO, "sons", m))) ?? null;
}

/** Arquivo da trilha de um clima: a do projeto, a do molde, a do modo, nessa ordem. */
export function acharTrilha(projeto: string, molde: string | null, pastaModo: string) {
  return (clima: string) =>
    [join(projeto, "trilhas", `${clima}.wav`), molde ? join(PUBLICO, "trilhas", molde, `${clima}.wav`) : "", join(PUBLICO, pastaModo, `${clima}.wav`)].find((a) => a && existsSync(a)) ?? join(PUBLICO, pastaModo, `${clima}.wav`);
}

// efeito de entrada de cada molde quando a cena não pede nenhum (alternando, nunca o mesmo duas vezes seguidas)
export const TROCA: Record<string, string[]> = {
  "cartoon-anos-30": ["boing", "pancada", "xilofone", "apito"],
  "backroom-3d": ["batida_longe", "rangido"],
  "terminal-ascii": ["bip", "glitch", "acesso"],
  "documentario-dossie": ["foto_mesa", "papel", "carimbo", "flash"],
  "documentario-mapa-antigo": ["pagina", "pena", "tambor_guerra"],
  "intro-animada": ["impacto", "succao", "brilho"],
  "apple-glass": ["swish", "aparece", "toggle"],
  "saas-motion": ["whoosh", "pop", "clique"],
};

/** Troca nomes curtos pelo som do kit do molde (ou do 3D) e põe um efeito de entrada nos gráficos sem som. */
export function sonsDoMolde<C extends { sons: string[]; tipo: string; modelo?: string }>(cenas: C[], molde: string | null): C[] {
  const existe = (s: string) => existsSync(join(PUBLICO, "sons", `${s}.wav`));
  const troca = molde ? TROCA[molde] ?? [] : [];
  let k = 0;
  // som pedido pelo nome que não existe em lugar nenhum: o parecido que existe, ou sai (o "pop" do rótulo no 3D
  // Explicativo não tinha arquivo e o render parava em 20% com 404)
  const PARECIDO: Record<string, string> = { pop: "plops", clique: "plops", estalo: "plops", swish: "whoosh", swoosh: "whoosh", boom: "impacto", batida: "impacto", tum: "grave" };
  const achar = (s: string) => [molde ? `${molde}/${s}` : "", `3d/${s}`, s, PARECIDO[s] ?? ""].find((x) => x && existe(x));
  return cenas.map((c) => {
    let sons = c.sons.map(achar).filter((s): s is string => !!s);
    // o animal 3D já traz patas e voz
    if (!sons.length && c.tipo === "grafico" && c.modelo !== "lv_animal3d" && troca.length) sons = [`${molde}/${troca[k++ % troca.length]}`];
    return { ...c, sons };
  });
}
