// Prepara o mapa-múndi da peça `mapa`: contornos dos países do Natural Earth 1:50m (domínio público), em
// formato compacto (nome, sigla, anéis de [lon, lat] com 3 casas). Grava em graficos/public/mapas/paises.json.
//
// uso: node scripts/preparar-mapa.ts [arquivo.geojson]
//   (sem arquivo: baixa ne_50m_admin_0_countries.geojson do repositório oficial do Natural Earth no GitHub)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = join(import.meta.dirname, "..");
const URL_NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson";
const SAIDA = join(RAIZ, "graficos", "public", "mapas");

type Anel = [number, number][];
interface Pais { nome: string; sigla: string; aneis: Anel[] }

export function compactar(geo: { features: { properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } }[] }): Pais[] {
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  return geo.features.map((f) => {
    const g = f.geometry;
    const poligonos = (g.type === "Polygon" ? [g.coordinates] : g.coordinates) as number[][][][];
    const aneis = poligonos.flatMap((p) => p.map((anel) => anel.map(([lon, lat]) => [r3(lon), r3(lat)] as [number, number])));
    return { nome: String(f.properties.NAME_PT ?? f.properties.NAME ?? ""), sigla: String(f.properties.ADM0_A3 ?? ""), aneis };
  });
}

if (import.meta.main) {
  const dado = process.argv[2];
  let texto: string;
  if (dado && existsSync(dado)) texto = readFileSync(dado, "utf8");
  else {
    const r = await fetch(URL_NE);
    if (!r.ok) throw new Error(`não baixou o Natural Earth (${r.status})`);
    texto = await r.text();
  }
  const paises = compactar(JSON.parse(texto));
  mkdirSync(SAIDA, { recursive: true });
  writeFileSync(join(SAIDA, "paises.json"), JSON.stringify(paises));
  writeFileSync(
    join(SAIDA, "LICENCA.md"),
    "# Mapa\n\nContornos dos países: Natural Earth 1:50m (naturalearthdata.com), **domínio público** (uso livre, inclusive\ncomercial). Preparado por `node scripts/preparar-mapa.ts`.\n",
  );
  console.log(`${paises.length} países → ${join(SAIDA, "paises.json")}`);
}
