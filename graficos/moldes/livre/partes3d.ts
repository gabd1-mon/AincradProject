import * as THREE from "three";

/**
 * Acha as partes do corpo de QUALQUER animal na hora, pela malha (sem depender do nome dos ossos): o modelo já está de
 * pé no grupo, com a frente para +x. Cada parte = os vértices de uma região do corpo; o osso que mais puxa esses
 * vértices leva a parte junto na animação (a câmera e a pintura seguem a parte de verdade, não um ponto chutado).
 */
export type Parte = { osso: THREE.Object3D; local: THREE.Vector3; raio: number; tris: Map<THREE.Mesh, number[]> };

type V = { malha: THREE.Mesh; i: number; w: THREE.Vector3; nx: number; ny: number; nz: number };

// região de cada parte em coordenadas normalizadas: nx 0 = rabo, 1 = focinho; ny 0 = chão, 1 = topo; nz = lado
const REGIOES: Record<string, (v: V, topo: (a: number, b: number) => number) => boolean> = {
  cabeca: (v) => v.nx > 0.8 && v.ny > 0.45,
  // chifre e orelha: o alto da cabeça (no boi, o chifre; no burro, a orelha)
  // chifre sai para os lados no alto da cabeça (sem a testa, que fica no meio)
  chifres: (v, topo) => v.nx > 0.7 && v.ny > 0.5 && v.ny > topo(0.7, 1) - 0.1 && Math.abs(v.nz - 0.5) > 0.11,
  orelhas: (v, topo) => v.nx > 0.7 && v.ny > 0.5 && v.ny > topo(0.7, 1) - 0.13,
  pescoco: (v) => v.nx > 0.62 && v.nx < 0.82 && v.ny > 0.5 && v.ny < 0.85,
  // cupim/lombo: o alto do tronco
  costas: (v, topo) => v.nx > 0.3 && v.nx < 0.72 && v.ny > topo(0.3, 0.72) - 0.1,
  barriga: (v) => v.nx > 0.3 && v.nx < 0.7 && v.ny > 0.36 && v.ny < 0.5,
  pernas: (v) => v.ny < 0.42,
  cascos: (v) => v.ny < 0.09,
  // mãos (primatas): a ponta dos membros da frente, perto do chão
  maos: (v) => v.nx > 0.55 && v.ny < 0.3,
  rabo: (v) => v.nx < 0.07 && v.ny > 0.15,
};
export const NOMES_PARTES = Object.keys(REGIOES);
const SINONIMO: Record<string, string> = { mao: "maos", "mãos": "maos", dedos: "maos", patas: "cascos", pata: "cascos", casco: "cascos", cupim: "costas", lombo: "costas", chifre: "chifres", orelha: "orelhas", cauda: "rabo", olho: "cabeca", focinho: "cabeca" };
export const nomeParte = (p: string) => SINONIMO[p] ?? p;
/** Nome do material que já é a parte (pacotes de bichos costumam separar chifre, casco e focinho). */
export const PELO_MATERIAL: Record<string, RegExp> = { chifres: /horn|chifre|antler/i, cascos: /hoo(f|ves)|casco/i };

// do mundo para o espaço do grupo do Animal: desfaz a cena e aplica a posição/escala/giro que ela tem no grupo
const noGrupo = (cena: THREE.Object3D, w: THREE.Vector3) => { cena.updateMatrix(); return cena.worldToLocal(w.clone()).applyMatrix4(cena.matrix); };

/** cena = o modelo já com a escala, a altura e o giro que tem dentro do grupo. Roda uma vez por modelo e parte. */
export function acharParte(cena: THREE.Object3D, nome: string): Parte | undefined {
  const regiao = REGIOES[nomeParte(nome)];
  if (!regiao) return undefined;
  cena.updateMatrixWorld(true);
  const vs: V[] = [];
  const p = new THREE.Vector3();
  cena.traverse((o) => {
    const malha = o as THREE.Mesh;
    if (!malha.isMesh) return;
    const n = malha.geometry.attributes.position.count;
    for (let i = 0; i < n; i += 1) {
      (malha as THREE.SkinnedMesh).isSkinnedMesh ? (malha as THREE.SkinnedMesh).getVertexPosition(i, p) : p.fromBufferAttribute(malha.geometry.attributes.position, i);
      const w = malha.localToWorld(p.clone());
      vs.push({ malha, i, w, nx: 0, ny: 0, nz: 0 });
    }
  });
  if (!vs.length) return undefined;
  const g = vs.map((v) => noGrupo(cena, v.w));
  const caixa = new THREE.Box3().setFromPoints(g);
  const t = caixa.getSize(new THREE.Vector3());
  vs.forEach((v, k) => { v.nx = (g[k].x - caixa.min.x) / t.x; v.ny = (g[k].y - caixa.min.y) / t.y; v.nz = (g[k].z - caixa.min.z) / t.z; });
  const topo = (a: number, b: number) => vs.reduce((m, v) => (v.nx > a && v.nx < b ? Math.max(m, v.ny) : m), 0);
  // modelo com material da parte (ex.: "Horns", "Hooves"): pinta só ele (exato); senão, a região do corpo
  const doMaterial = PELO_MATERIAL[nomeParte(nome)];
  const temMaterial = (v: V) => !!doMaterial && [v.malha.material].flat().some((m) => doMaterial.test((m as THREE.Material).name));
  const exatos = vs.filter(temMaterial);
  const dentro = exatos.length ? exatos : vs.filter((v) => regiao(v, topo));
  if (!dentro.length) return undefined;
  // centro da parte e o osso que mais puxa os vértices dela
  const centro = dentro.reduce((s, v) => s.add(v.w), new THREE.Vector3()).multiplyScalar(1 / dentro.length);
  const peso = new Map<THREE.Object3D, number>();
  for (const v of dentro) {
    const sk = v.malha as THREE.SkinnedMesh;
    if (!sk.isSkinnedMesh) { peso.set(v.malha, (peso.get(v.malha) ?? 0) + 1); continue; }
    const si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight;
    for (let j = 0; j < 4; j++) { const b = sk.skeleton.bones[si.getComponent(v.i, j)]; if (b) peso.set(b, (peso.get(b) ?? 0) + sw.getComponent(v.i, j)); }
  }
  const osso = [...peso.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const cg = noGrupo(cena, centro);
  const raio = Math.max(...dentro.map((v) => noGrupo(cena, v.w).distanceTo(cg)));
  // triângulos com os 3 vértices na parte (para pintar)
  const marcados = new Map<THREE.Mesh, Set<number>>();
  for (const v of dentro) { if (!marcados.has(v.malha)) marcados.set(v.malha, new Set()); marcados.get(v.malha)!.add(v.i); }
  const tris = new Map<THREE.Mesh, number[]>();
  for (const [malha, set] of marcados) {
    const idx = malha.geometry.index;
    const n = idx ? idx.count : malha.geometry.attributes.position.count;
    const out: number[] = [];
    for (let k = 0; k < n; k += 3) {
      const a = idx ? idx.getX(k) : k, b = idx ? idx.getX(k + 1) : k + 1, c = idx ? idx.getX(k + 2) : k + 2;
      if (set.has(a) && set.has(b) && set.has(c)) out.push(a, b, c);
    }
    if (out.length) tris.set(malha, out);
  }
  return { osso, local: osso.worldToLocal(centro.clone()), raio, tris };
}

/** Medidas do corpo no espaço do grupo: tronco, cabeça e as patas. Os órgãos e o esqueleto cabem aqui dentro. */
export type Corpo = { tronco: THREE.Box3; cabeca: THREE.Box3; patas: THREE.Vector3[]; chao: number };
export function corpoDe(cena: THREE.Object3D): Corpo | undefined {
  cena.updateMatrixWorld(true);
  const pts: THREE.Vector3[] = [];
  const p = new THREE.Vector3();
  cena.traverse((o) => {
    const malha = o as THREE.Mesh;
    if (!malha.isMesh) return;
    const n = malha.geometry.attributes.position.count;
    for (let i = 0; i < n; i += 2) {
      (malha as THREE.SkinnedMesh).isSkinnedMesh ? (malha as THREE.SkinnedMesh).getVertexPosition(i, p) : p.fromBufferAttribute(malha.geometry.attributes.position, i);
      pts.push(noGrupo(cena, malha.localToWorld(p.clone())));
    }
  });
  if (!pts.length) return undefined;
  const c = new THREE.Box3().setFromPoints(pts), t = c.getSize(new THREE.Vector3());
  const nx = (q: THREE.Vector3) => (q.x - c.min.x) / t.x, ny = (q: THREE.Vector3) => (q.y - c.min.y) / t.y;
  // tronco: o meio do corpo acima das patas (sem pescoço, cabeça e rabo)
  const tronco = new THREE.Box3().setFromPoints(pts.filter((q) => nx(q) > 0.2 && nx(q) < 0.72 && ny(q) > 0.4));
  const cabeca = new THREE.Box3().setFromPoints(pts.filter((q) => nx(q) > 0.82 && ny(q) > 0.45));
  // patas: os pontos mais baixos, em 4 grupos (frente/trás × lado)
  const baixos = pts.filter((q) => ny(q) < 0.12);
  const meioX = (tronco.min.x + tronco.max.x) / 2, meioZ = (c.min.z + c.max.z) / 2;
  const patas = [[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([a, b]) => {
    const g = baixos.filter((q) => Math.sign(q.x - meioX) === a && Math.sign(q.z - meioZ) === b);
    return g.length ? [g.reduce((s, q) => s.add(q), new THREE.Vector3()).multiplyScalar(1 / g.length)] : [];
  });
  return { tronco, cabeca, patas, chao: c.min.y };
}

/** Onde a parte está agora, no espaço do grupo (frente +x, alto +y). */
export function ondeEsta(parte: Parte, cena: THREE.Object3D): THREE.Vector3 {
  parte.osso.updateWorldMatrix(true, false);
  return noGrupo(cena, parte.osso.localToWorld(parte.local.clone()));
}

/** Pintura amarela por cima da parte (como na referência: as patas ficam amarelas), presa no mesmo esqueleto. */
export function pinturaDa(parte: Parte, cor: string): { objetos: THREE.Object3D[]; material: THREE.MeshStandardMaterial } {
  const mat = new THREE.MeshStandardMaterial({ color: cor, emissive: cor, emissiveIntensity: 0.45, roughness: 0.6, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthFunc: THREE.LessEqualDepth });
  const out: THREE.Object3D[] = [];
  for (const [malha, tris] of parte.tris) {
    const geo = malha.geometry.clone();
    geo.setIndex(tris);
    const sk = malha as THREE.SkinnedMesh;
    let nova: THREE.Mesh;
    if (sk.isSkinnedMesh) { const s = new THREE.SkinnedMesh(geo, mat); s.bind(sk.skeleton, sk.bindMatrix); nova = s; }
    else nova = new THREE.Mesh(geo, mat);
    nova.frustumCulled = false;
    nova.position.copy(malha.position); nova.quaternion.copy(malha.quaternion); nova.scale.copy(malha.scale);
    malha.parent?.add(nova);
    out.push(nova);
  }
  return { objetos: out, material: mat };
}
