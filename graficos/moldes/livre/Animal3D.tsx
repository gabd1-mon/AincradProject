// Animal 3D do kit universal (peça lv_animal3d) e da prévia 3d-explicativo, no estilo dos vídeos "3D Poly":
// cenário low-poly (deserto/sertão, campo ou neve) com chão rachado, tufos de grama, pedras, plantas, morros e poças;
// um animal animado do catálogo CC0 (src/modelos3d/catalogo.json); objetos das metáforas (cobra, pessoa, bota, ou
// desenhados: panela, fogo, gota, coração, sol); câmera com 11 enquadramentos que SEMPRE se mexem; hora do dia (dia,
// tarde, noite, dia virando noite). A montagem baixa os modelos e texturas que a cena pede antes do render.
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Audio, Easing, OffthreadVideo, cancelRender, continueRender, delayRender, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as clonarComOssos } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Seguro, areaSegura } from "../../areaSegura.tsx";
import { CAMERAS, type Mira, type Ponto } from "./cameras3d.ts";
import { acharParte, corpoDe, nomeParte, ondeEsta, pinturaDa, type Corpo, type Parte } from "./partes3d.ts";

/** Realismo escolhido na plataforma: lowpoly (padrão), realista (texturas CC0 do Poly Haven) ou blender (ainda não). */
export const Qualidade3D = createContext<string>("lowpoly");

const CENARIOS = {
  deserto: { chao: "#D2A56C", racha: "#8A5E34", grama: "#C9B060", planta: "cacto", cor_planta: "#4E8B3A", neblina: "#E6D9C2", agua: "#5FB7C9", morro: "#C08A55" },
  // fazenda: pasto com cerca, celeiro e árvores (boi, vaca, cavalo, galinha)
  fazenda: { chao: "#7DB55A", racha: "#5E8F43", grama: "#4F9A3A", planta: "arvore", cor_planta: "#3F8F3A", neblina: "#D4E8F2", agua: "", morro: "#6FA352" },
  campo: { chao: "#7DB55A", racha: "#5E8F43", grama: "#4F9A3A", planta: "arvore", cor_planta: "#3F8F3A", neblina: "#D4E8F2", agua: "#5FB7C9", morro: "#6FA352" },
  // sertão nordestino na seca: chão rachado mais claro, caatinga sem folha, mandacaru, nenhuma água e caveira de boi
  sertao: { chao: "#CDA67C", racha: "#7A5232", grama: "#A89262", planta: "caatinga", cor_planta: "#5C7E3C", neblina: "#EBD2AE", agua: "", morro: "#B5885A" },
  neve: { chao: "#EEF2F7", racha: "#C9D3E0", grama: "#AFC2D3", planta: "pinheiro", cor_planta: "#2F5D46", neblina: "#E3EAF2", agua: "#9FD3E6", morro: "#DDE5EE" },
} as const;
export type NomeCenario3D = keyof typeof CENARIOS;
// cenário pedido na hora (polo_norte, pantano...): o chão é a textura baixada e as cores saem da cor média dela
const cen = (c?: string, cor?: string) => {
  const pronto = CENARIOS[(c as NomeCenario3D) ?? "deserto"];
  if (pronto || !cor) return pronto ?? CENARIOS.deserto;
  const k = new THREE.Color(cor), luz = (k.r + k.g + k.b) / 3;
  return { chao: cor, racha: mistura(cor, "#000000", 0.35), grama: mistura(cor, "#000000", 0.15), planta: luz > 0.65 ? "pinheiro" : k.g > k.r ? "arvore" : "cacto", cor_planta: luz > 0.65 ? "#2F5D46" : "#4E7A3A", neblina: mistura(cor, "#FFFFFF", 0.55), agua: "", morro: mistura(cor, "#000000", 0.12) };
};
const mistura = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
/** Céu de fundo (CSS) pela hora: 0 = dia, 1 = noite; tarde puxa para laranja. */
export const ceuDe = (noite = 0, tarde = 0) =>
  `linear-gradient(${mistura(mistura("#2F7FD8", "#E8743B", tarde), "#0B1636", noite)}, ${mistura(mistura("#9CC9EE", "#F6B26B", tarde), "#28406E", noite)} 60%, ${mistura(mistura("#EAD9B4", "#F3C98B", tarde), "#3A4A6A", noite)})`;
/** Quanto é noite (0..1) e tarde (0..1) no ponto t (0..1) da cena. */
export const horaEm = (hora: string, t: number) => ({
  noite: hora === "noite" ? 1 : hora === "dia_para_noite" ? interpolate(t, [0.15, 0.85], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0,
  tarde: hora === "tarde" ? 1 : hora === "dia_para_noite" ? Math.sin(Math.min(1, t * 1.3) * Math.PI) * 0.8 : 0,
});

/** Onde fica a poça grande (a câmera aérea e a do chão miram nela). */
export const AGUA: [number, number] = [7, -5];

// textura de chão rachado desenhada em canvas (low-poly): base lisa com rachaduras em rede
function chaoRachado(base: string, racha: string) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 512;
  const c = cv.getContext("2d")!;
  c.fillStyle = base;
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(0,0,0,${random(`m${i}`) * 0.06})`; c.fillRect(random(`x${i}`) * 512, random(`y${i}`) * 512, 6, 6); }
  c.strokeStyle = racha;
  c.lineCap = "round";
  const pts = Array.from({ length: 34 }, (_, i) => [random(`px${i}`) * 512, random(`py${i}`) * 512]);
  for (const [i, [x, y]] of pts.entries()) {
    const viz = pts.map((p, j) => ({ j, d: Math.hypot(p[0] - x, p[1] - y) })).sort((a, b) => a.d - b.d).slice(1, 4);
    for (const { j } of viz) {
      c.lineWidth = 2 + random(`w${i}-${j}`) * 3;
      c.beginPath();
      c.moveTo(x, y);
      const [x2, y2] = pts[j];
      c.quadraticCurveTo((x + x2) / 2 + (random(`q${i}-${j}`) - 0.5) * 40, (y + y2) / 2 + (random(`r${i}-${j}`) - 0.5) * 40, x2, y2);
      c.stroke();
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(7, 7);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Texturas CC0 do Poly Haven (realismo "realista"), lidas de graficos/public/texturas. */
export function useTexturas(cenario: string, ativo: boolean) {
  const [tx, setTx] = useState<{ cor: THREE.Texture; relevo: THREE.Texture } | null>(null);
  const [pausa] = useState(() => (ativo ? delayRender(`texturas ${cenario}`) : null));
  useEffect(() => {
    if (!ativo || pausa === null) return;
    const l = new THREE.TextureLoader();
    const carregar = (arq: string) => new Promise<THREE.Texture>((ok, erro) => l.load(staticFile(arq), ok, undefined, erro));
    Promise.all([carregar(`texturas/${cenario}_diff.jpg`), carregar(`texturas/${cenario}_nor.jpg`)]).then(([cor, relevo]) => {
      for (const t of [cor, relevo]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(22, 22); }
      cor.colorSpace = THREE.SRGBColorSpace;
      setTx({ cor, relevo });
      requestAnimationFrame(() => requestAnimationFrame(() => continueRender(pausa)));
    }, (e) => cancelRender(e));
  }, [cenario, ativo, pausa]);
  return tx;
}

/** Fazenda: cerca de madeira em volta, celeiro vermelho ao fundo e fardos de feno. */
const Fazenda: React.FC<{ mat: (cor: string) => React.ReactNode }> = ({ mat }) => (
  <>
    {Array.from({ length: 26 }, (_, i) => {
      const a = -Math.PI * 0.95 + (i / 25) * Math.PI * 0.9, r = 15;
      return (
        <group key={`c${i}`} position={[Math.cos(a) * r, 0, Math.sin(a) * r]} rotation={[0, -a, 0]}>
          <mesh position={[0, 0.6, 0]} castShadow><boxGeometry args={[0.16, 1.2, 0.16]} />{mat("#7A5230")}</mesh>
          {[0.45, 0.95].map((y) => <mesh key={y} position={[0, y, 1.85]} castShadow><boxGeometry args={[0.08, 0.12, 3.7]} />{mat("#8C6239")}</mesh>)}
        </group>
      );
    })}
    <group position={[-11, 0, -24]} rotation={[0, 0.4, 0]}>
      <mesh position={[0, 2.2, 0]} castShadow><boxGeometry args={[8, 4.4, 6]} />{mat("#A8322D")}</mesh>
      <mesh position={[0, 5.2, 0]} rotation={[0, 0, Math.PI / 4]} scale={[1, 1, 1.05]} castShadow><boxGeometry args={[4.4, 4.4, 6]} />{mat("#5B2A22")}</mesh>
      <mesh position={[0, 1.4, 3.02]}><boxGeometry args={[2.4, 2.8, 0.05]} />{mat("#F2E6D0")}</mesh>
    </group>
    {[[-6, -12], [4, -15], [9, -9]].map(([x, z], i) => <mesh key={`f${i}`} position={[x, 0.55, z]} rotation={[Math.PI / 2, 0, i]} castShadow><cylinderGeometry args={[0.6, 0.6, 1.1, 12]} />{mat("#D9B65E")}</mesh>)}
  </>
);

/** Cenário: chão (rachado ou textura real), morros, poças, tufos, pedras, plantas, nuvens, sol, lua e estrelas. */
export const Cenario3D: React.FC<{ tipo?: string; cor?: string; noite?: number; tarde?: number; texturas?: { cor: THREE.Texture; relevo: THREE.Texture } | null }> = ({ tipo = "deserto", cor, noite = 0, tarde = 0, texturas }) => {
  const c = cen(tipo, cor);
  const real = !!texturas;
  const chao = useMemo(() => {
    const g = new THREE.PlaneGeometry(140, 140, 70, 70);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), d = Math.hypot(x, y);
      p.setZ(i, (random(`chao${i}`) - 0.5) * (real ? 0.12 : 0.3) + (d > 16 ? (d - 16) * 0.18 * random(`m${i}`) : 0));
    }
    g.computeVertexNormals();
    return g;
  }, [real]);
  const rachado = useMemo(() => chaoRachado(c.chao, c.racha), [c.chao, c.racha]);
  const coisas = useMemo(() => Array.from({ length: 40 }, (_, i) => ({ x: (random(`cx${i}`) - 0.5) * 70, z: 6 - random(`cz${i}`) * 60, tipo: i % 4 === 0 ? "pedra" : i % 4 === 1 ? "seca" : "planta", h: 1.2 + random(`ch${i}`) * 2 })).filter((k) => Math.hypot(k.x, k.z) > 5), []);
  const tufos = useMemo(() => Array.from({ length: 90 }, (_, i) => ({ x: (random(`tx${i}`) - 0.5) * 50, z: 8 - random(`tz${i}`) * 45, s: 0.5 + random(`ts${i}`) * 0.7 })).filter((k) => Math.hypot(k.x, k.z) > 2.5), []);
  const morros = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2 + random(`ma${i}`) * 0.3, d = 42 + random(`md${i}`) * 18;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: 7 + random(`mr${i}`) * 9, h: 5 + random(`mh${i}`) * 9 };
  }), []);
  const mat = (cor: string) => <meshStandardMaterial color={cor} flatShading={!real} roughness={0.95} />;
  const neblina = mistura(mistura(c.neblina, "#F2B57A", tarde * 0.6), "#1E2C4E", noite);
  return (
    <>
      <fog attach="fog" args={[neblina, 22, 75]} />
      <mesh geometry={chao} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        {real ? <meshStandardMaterial map={texturas!.cor} normalMap={texturas!.relevo} roughness={1} /> : <meshStandardMaterial map={rachado} flatShading roughness={1} />}
      </mesh>
      {morros.map((m, i) => <mesh key={`m${i}`} position={[m.x, -0.5, m.z]} scale={[1, m.h / m.r, 1]} receiveShadow><sphereGeometry args={[m.r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />{mat(c.morro)}</mesh>)}
      {tipo === "fazenda" && <Fazenda mat={mat} />}
      {c.planta === "caatinga" && [[-4, -6], [7, -12]].map(([x, z], i) => (
        // caveira de boi no chão seco
        <group key={`cav${i}`} position={[x, 0.18, z]} rotation={[0, i * 2.2, 0]} scale={0.9}>
          <mesh castShadow><boxGeometry args={[0.55, 0.32, 0.8]} />{mat("#EFE6D2")}</mesh>
          {[-1, 1].map((l) => <mesh key={l} position={[l * 0.45, 0.12, -0.25]} rotation={[0, 0, -l * 1.1]} castShadow><coneGeometry args={[0.07, 0.6, 5]} />{mat("#E6DBC2")}</mesh>)}
          {[-1, 1].map((l) => <mesh key={`o${l}`} position={[l * 0.13, 0.08, 0.41]}><sphereGeometry args={[0.07, 6, 4]} />{mat("#3A2A1E")}</mesh>)}
        </group>
      ))}
      {(c.agua ? ([[AGUA[0], AGUA[1], 2.6], [-9, -14, 1.8], [12, -22, 2.2]] as const) : []).map(([x, z, r], i) => (
        <group key={`a${i}`} position={[x, 0.04, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh position={[0, 0, -0.01]}><circleGeometry args={[r * 1.18, 10]} />{mat(c.racha)}</mesh>
          <mesh><circleGeometry args={[r, 10]} /><meshStandardMaterial color={c.agua} roughness={0.15} metalness={0.2} flatShading={!real} /></mesh>
        </group>
      ))}
      {tufos.map((k, i) => (
        <group key={`t${i}`} position={[k.x, 0, k.z]} scale={k.s}>
          {[0, 1, 2].map((j) => <mesh key={j} position={[(j - 1) * 0.12, 0.25, (j % 2) * 0.1]} rotation={[0, 0, (j - 1) * 0.35]}><coneGeometry args={[0.07, 0.6, 4]} />{mat(c.grama)}</mesh>)}
        </group>
      ))}
      {coisas.map((k, i) =>
        k.tipo === "pedra" ? (
          <mesh key={i} position={[k.x, 0.25, k.z]} rotation={[i, i * 2, 0]} castShadow receiveShadow><dodecahedronGeometry args={[0.4 + random(`r${i}`) * 0.7, 0]} />{mat("#9A938A")}</mesh>
        ) : c.planta === "caatinga" && (k.tipo !== "planta" || i % 2) ? (
          // árvore da caatinga sem folha (metade das plantas): tronco cinza torto e galhos abertos, grande para se ver
          <group key={i} position={[k.x, 0, k.z]} rotation={[0, i, 0]} scale={1.8}>
            <mesh position={[0, k.h * 0.35, 0]} rotation={[0, 0, 0.12]} castShadow><cylinderGeometry args={[0.07, 0.15, k.h * 0.7, 5]} />{mat("#8C8172")}</mesh>
            {[-1, 0, 1].map((l) => <mesh key={l} position={[l * 0.32, k.h * 0.78, l === 0 ? 0.2 : 0]} rotation={[l === 0 ? 0.5 : 0, 0, -l * 0.8]} castShadow><cylinderGeometry args={[0.03, 0.06, k.h * 0.55, 4]} />{mat("#8C8172")}</mesh>)}
            {[-1, 1].map((l) => <mesh key={`g${l}`} position={[l * 0.62, k.h * 1.0, 0]} rotation={[0, 0, -l * 1.2]} castShadow><cylinderGeometry args={[0.015, 0.03, k.h * 0.3, 4]} />{mat("#8C8172")}</mesh>)}
          </group>
        ) : c.planta === "caatinga" ? (
          // mandacaru: tronco alto e braços que sobem
          <group key={i} position={[k.x, 0, k.z]}>
            <mesh position={[0, k.h * 0.6, 0]} castShadow><cylinderGeometry args={[0.2, 0.24, k.h * 1.2, 7]} />{mat(c.cor_planta)}</mesh>
            {[-1, 1].map((l) => (
              <group key={l}>
                <mesh position={[l * 0.38, k.h * 0.5, 0]} rotation={[0, 0, l * Math.PI / 2]} castShadow><cylinderGeometry args={[0.12, 0.12, 0.45, 6]} />{mat(c.cor_planta)}</mesh>
                <mesh position={[l * 0.58, k.h * 0.75, 0]} castShadow><cylinderGeometry args={[0.13, 0.13, k.h * 0.5, 6]} />{mat(c.cor_planta)}</mesh>
              </group>
            ))}
          </group>
        ) : k.tipo === "seca" && c.planta === "cacto" ? (
          <group key={i} position={[k.x, 0, k.z]} rotation={[0, i, 0]}>
            <mesh position={[0, k.h * 0.4, 0]} castShadow><cylinderGeometry args={[0.08, 0.14, k.h * 0.8, 5]} />{mat("#6B4A2E")}</mesh>
            {[-1, 1].map((l) => <mesh key={l} position={[l * 0.25, k.h * 0.75, 0]} rotation={[0, 0, -l * 0.7]} castShadow><cylinderGeometry args={[0.04, 0.06, k.h * 0.45, 4]} />{mat("#6B4A2E")}</mesh>)}
          </group>
        ) : c.planta === "cacto" ? (
          <group key={i} position={[k.x, 0, k.z]}>
            <mesh position={[0, k.h / 2, 0]} castShadow><cylinderGeometry args={[0.22, 0.26, k.h, 7]} />{mat(c.cor_planta)}</mesh>
            <mesh position={[0.32, k.h * 0.62, 0]} castShadow><cylinderGeometry args={[0.13, 0.13, k.h * 0.4, 6]} />{mat(c.cor_planta)}</mesh>
          </group>
        ) : (
          <group key={i} position={[k.x, 0, k.z]}>
            <mesh position={[0, k.h * 0.3, 0]} castShadow><cylinderGeometry args={[0.12, 0.16, k.h * 0.6, 6]} />{mat("#6B4A2E")}</mesh>
            <mesh position={[0, k.h * 0.95, 0]} castShadow>{c.planta === "pinheiro" ? <coneGeometry args={[0.8, k.h * 1.3, 7]} /> : <icosahedronGeometry args={[0.85, 0]} />}{mat(c.cor_planta)}</mesh>
          </group>
        ),
      )}
      {[[-8, 13, -34], [6, 15, -40], [18, 13, -30], [-20, 16, -42]].map(([x, y, z], i) => (
        <group key={`n${i}`} position={[x, y, z]}>
          {[[0, 0, 0, 1.6], [1.6, -0.3, 0.3, 1.2], [-1.5, -0.4, 0, 1.1], [0.6, 0.8, 0, 1]].map(([a, b, cz, r], j) => (
            <mesh key={j} position={[a, b, cz]}><icosahedronGeometry args={[r, 0]} /><meshStandardMaterial color={mistura("#FFFFFF", "#56607E", noite)} flatShading emissive="#ffffff" emissiveIntensity={0.25 * (1 - noite)} /></mesh>
          ))}
        </group>
      ))}
      {/* sol desce e a lua sobe com a noite; estrelas aparecem */}
      <mesh position={[-25, 30 - noite * 26, -70]}><icosahedronGeometry args={[4, 1]} /><meshBasicMaterial color={mistura("#FFF3B0", "#FF8A3C", Math.max(tarde, noite))} fog={false} /></mesh>
      <mesh position={[28, -6 + noite * 34, -70]}><icosahedronGeometry args={[3, 1]} /><meshBasicMaterial color="#F2F4FF" fog={false} /></mesh>
      {noite > 0.3 && Array.from({ length: 70 }, (_, i) => (
        <mesh key={`e${i}`} position={[(random(`ex${i}`) - 0.5) * 160, 12 + random(`ey${i}`) * 40, -75]}><sphereGeometry args={[0.12 + random(`es${i}`) * 0.12, 4, 4]} /><meshBasicMaterial color="#FFFFFF" transparent opacity={(noite - 0.3) / 0.7} fog={false} /></mesh>
      ))}
    </>
  );
};

/** Luz do sol (ou da lua, à noite) com sombra forte. */
export const Luz3D: React.FC<{ noite?: number; tarde?: number }> = ({ noite = 0, tarde = 0 }) => {
  const real = useContext(Qualidade3D) === "realista";
  return (
  <>
    <hemisphereLight args={[mistura("#E4F0FF", "#5A6FA8", noite), mistura("#D9B27C", "#1C2440", noite), 1.6 - noite * 1.05]} />
    <ambientLight intensity={0.3} />
    <directionalLight position={[8 - noite * 14, 14, 6]} color={mistura(mistura("#FFFFFF", "#FFB070", tarde), "#9DB4FF", noite)} intensity={2.4 - noite * 1.6} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={14} shadow-camera-bottom={-14} shadow-radius={real ? 6 : 1} shadow-bias={-0.0004} />
    {/* realista: luz de recorte por trás (contorno do animal) */}
    {real && <directionalLight position={[-10, 6, -8]} color="#FFE2B8" intensity={0.9 - noite * 0.5} />}
  </>
  );
};

/**
 * Espera a placa de vídeo terminar de compilar os materiais da cena antes de liberar o quadro. Sem isso, o three.js
 * pula o objeto cujo material ainda está compilando: o animal sumia (só a sombra ficava) nos primeiros quadros de
 * cada aba do render, e piscava. `chave` muda quando entra coisa nova (animal, objeto, raio X).
 */
export const ShadersProntos: React.FC<{ chave: string }> = ({ chave }) => {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    const pausa = delayRender(`compilando materiais ${chave}`);
    let vivo = true;
    // o canvas do Remotion só redesenha quando o quadro muda: o que chega depois (modelo, material) ficaria fora da
    // imagem daquele quadro. Compila, desenha de novo na hora e só então libera o quadro.
    const liberar = () => { if (!vivo) return; gl.render(scene, camera); requestAnimationFrame(() => vivo && continueRender(pausa)); };
    requestAnimationFrame(() => {
      gl.compileAsync(scene, camera).then(liberar, liberar);
    });
    return () => { vivo = false; continueRender(pausa); };
  }, [chave, gl, scene, camera]);
  return null;
};

/** Carrega o .glb fora do canvas (o render espera com delayRender). arq vazio = nada a carregar. */
export function useModelo(arq: string) {
  const [g, setG] = useState<GLTF | null>(null);
  const [pausa] = useState(() => (arq ? delayRender(`modelo ${arq}`) : null));
  useEffect(() => {
    if (!arq || pausa === null) return;
    // libera o render só 2 quadros de tela depois: antes disso o canvas ainda não desenhou o modelo e a cena
    // começava sem o animal (ele "piscava" na troca de cena)
    new GLTFLoader().load(staticFile(arq), (m) => { setG(m); requestAnimationFrame(() => requestAnimationFrame(() => continueRender(pausa))); }, undefined, (e) => cancelRender(e));
  }, [arq, pausa]);
  return g;
}

// ação pedida no plano → pedaço do nome da animação nos modelos do catálogo (o primeiro que existir)
const ACOES: Record<string, string[]> = { andar: ["walk"], galopar: ["gallop", "run"], comer: ["eating", "eat"], parado: ["idle"], pular: ["jump"], atacar: ["attack", "punch"], bater: ["hammer"], sentar: ["sit"], olhar: ["look"] };
/** Quanto o animal anda por quadro em cada ação (no ritmo do passo, para a pata não escorregar). */
export const PASSO: Record<string, number> = { andar: 0.036, galopar: 0.11, pular: 0.09 };
const AZUL_RAIOX = new THREE.Color("#7FB8FF");

/** Animação da ação no modelo: nome exato primeiro ("Idle", não "Idle_HitReact_Left"); nunca golpe, morte ou reação, que parecem um tique. */
function clipeDe(g: GLTF, acao: string) {
  const nomes = ACOES[acao] ?? ACOES.andar;
  const ruim = /hit|react|death|die|morte/i;
  const nomeDe = (x: THREE.AnimationClip) => x.name.toLowerCase().split("|").pop()!;
  return nomes.map((n) => g.animations.find((x) => nomeDe(x) === n) ?? g.animations.find((x) => nomeDe(x).includes(n) && !ruim.test(x.name))).find(Boolean) ?? g.animations.find((x) => !ruim.test(x.name)) ?? g.animations[0];
}

// voz de cada bicho (graficos/public/sons/3d, scripts/gerar-sons-3d.ts)
const VOZ: Record<string, string> = { burro: "zurro", cavalo: "relincho", "cavalo-branco": "relincho", alpaca: "alpaca", touro: "touro", vaca: "mugido", cervo: "cervo", veado: "cervo", raposa: "raposa", lobo: "uivo", husky: "latido", gato: "miado", cobra: "cobra_sibilo" };

// só a voz do bicho, baixinho: os passos/cascos saíram (a pessoa achou ruim, 30/10/2026)
const SomAnimal: React.FC<{ id: string; voz: boolean }> = ({ id, voz }) => (voz && VOZ[id] ? <Audio src={staticFile(`sons/3d/${VOZ[id]}.wav`)} volume={0.28} /> : null);

type P3 = [number, number, number];
// raio por trechos (u de 0 a 1): [[u, raio], ...]
const perfil = (u: number, k: [number, number][]) => {
  for (let i = 1; i < k.length; i++) if (u <= k[i][0]) { const [a, ra] = k[i - 1], [b, rb] = k[i], t = (u - a) / (b - a); return ra + (rb - ra) * (t * t * (3 - 2 * t)); }
  return k[k.length - 1][1];
};
/** Tubo de raio variável ao longo de uma curva: dá forma de órgão (estômago, intestino, aorta, coluna), não de bola. */
function tubo(pts: P3[], raio: (u: number) => number, seg = 80, lados = 20) {
  const curva = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const fr = curva.computeFrenetFrames(seg, false);
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, c = curva.getPointAt(u), r = raio(u);
    for (let j = 0; j <= lados; j++) {
      const a = (j / lados) * Math.PI * 2;
      const n = fr.normals[i].clone().multiplyScalar(Math.cos(a)).add(fr.binormals[i].clone().multiplyScalar(Math.sin(a)));
      pos.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < lados; j++) { const a = i * (lados + 1) + j, b = a + lados + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Esfera deformada (pulmão, cérebro, coração): fn recebe o ponto da esfera unitária e devolve o novo ponto. */
function bolha(fn: (v: THREE.Vector3) => THREE.Vector3, seg = 48) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = fn(v.clone()); p.setXYZ(i, n.x, n.y, n.z); }
  g.computeVertexNormals();
  return g;
}

/**
 * Órgão que aparece no raio X (só quando a fala explica o órgão): forma de anatomia de verdade, desenhada em código,
 * com acabamento úmido. Fica DENTRO do corpo: cada órgão cabe na sua parte do tronco medido do próprio animal
 * (corpo), com escala única para não deformar. O cérebro segue a cabeça. k = quanto o raio X já entrou (0 a 1).
 */
const Orgao: React.FC<{ tipo: string; f: number; k: number; corpo: Corpo; cabeca?: THREE.Vector3 }> = ({ tipo, f, k, corpo, cabeca }) => {
  const T = corpo.tronco;
  const ts = T.getSize(new THREE.Vector3());
  const cz = (T.min.z + T.max.z) / 2;
  // pedaço do tronco: frações de comprimento (x, 0 = trás), altura (y) e largura (z)
  const pedaco = (x0: number, x1: number, y0: number, y1: number, z0 = 0.15, z1 = 0.85) =>
    new THREE.Box3(new THREE.Vector3(T.min.x + ts.x * x0, T.min.y + ts.y * y0, T.min.z + ts.z * z0), new THREE.Vector3(T.min.x + ts.x * x1, T.min.y + ts.y * y1, T.min.z + ts.z * z1));
  // encaixa o desenho (tamanho tam, centro meio) na caixa: escala única, centralizado
  const encaixe = (alvo: THREE.Box3, tam: P3, meio: P3 = [0, 0, 0]) => {
    const s = alvo.getSize(new THREE.Vector3()), c = alvo.getCenter(new THREE.Vector3());
    const e = Math.min(s.x / tam[0], s.y / tam[1], s.z / tam[2]);
    return { position: [c.x - meio[0] * e, c.y - meio[1] * e, c.z - meio[2] * e] as P3, e };
  };
  const G = useMemo((): Record<string, THREE.BufferGeometry> => {
    if (tipo === "coracao") return {
      corpo: bolha((v) => { const y = v.y; const r = y < 0 ? 1 - (-y) ** 1.6 * 0.75 : 1; return new THREE.Vector3(v.x * r * 0.85, y * (y < 0 ? 1.25 : 0.9), v.z * r * 0.75); }),
      aorta: tubo([[0.05, 0.75, 0], [0.1, 1.25, 0], [-0.25, 1.45, 0], [-0.55, 1.2, 0], [-0.6, 0.6, 0]], (u) => perfil(u, [[0, 0.17], [0.6, 0.15], [1, 0.12]]), 50, 16),
      veia: tubo([[0.35, 0.6, 0.15], [0.55, 1.05, 0.2], [0.5, 1.35, 0.1]], () => 0.1, 30, 14),
    };
    if (tipo === "pulmao") return {
      // pulmão: cone alto (ponta em cima), base larga cortada na diagonal, face de dentro reta e fissura entre os lobos
      lobo: bolha((v) => { const y = v.y; const r = (1 - (y + 1) * 0.32) * (1 - Math.max(0, -y - 0.6) * 0.8); const fis = Math.exp(-(((y + v.x * 0.6) / 0.08) ** 2)) * 0.12; return new THREE.Vector3(v.x * 1.15 * r * (1 - fis) - y * 0.2, y * 1.3 + v.x * 0.25, (v.z < 0 ? v.z * 0.15 : v.z * 0.6) * r * (1 - fis)); }, 64),
      traqueia: tubo([[0.9, 1.6, 0], [0.4, 1.3, 0], [0.1, 0.9, 0]], (u) => 0.09 + Math.abs(Math.sin(u * Math.PI * 9)) * 0.015, 60, 14),
      bronquio: tubo([[0.1, 0.9, 0], [-0.05, 0.7, 0.35], [-0.2, 0.3, 0.55]], (u) => 0.07 * (1 - u * 0.5), 30, 12),
    };
    if (tipo === "cerebro") return {
      cortex: bolha((v) => { const sulco = Math.exp(-((v.z / 0.12) ** 2)) * 0.12 * Math.max(0, v.y); const gir = 0.045 * Math.sin(v.x * 17 + Math.sin(v.y * 9) * 2) * Math.sin(v.y * 15 + v.z * 11) + 0.025 * Math.sin(v.z * 23 + v.x * 7); const r = 1 + gir - sulco; return new THREE.Vector3(v.x * 1.3 * r, v.y * 0.85 * r, v.z * 0.95 * r); }, 96),
      cerebelo: bolha((v) => { const r = 1 + 0.05 * Math.sin(v.y * 40); return new THREE.Vector3(v.x * 0.45 * r, v.y * 0.32 * r, v.z * 0.75 * r); }),
    };
    if (tipo === "intestino") {
      // alças enroladas, como no abdome
      const pts: P3[] = Array.from({ length: 40 }, (_, i) => { const a = i * 0.9, r = 0.25 + (i % 8) * 0.07; return [Math.cos(a) * r * 1.4, Math.sin(i * 0.37) * 0.35 - i * 0.004, Math.sin(a) * r * 0.8]; });
      return { tubo: tubo(pts, (u) => 0.075 + Math.sin(u * 140) * 0.008, 600, 14) };
    }
    if (tipo === "ossos") {
      // esqueleto montado nas medidas do próprio animal: coluna no alto do tronco até a cabeça, costelas dentro do
      // tronco, uma perna em cada pata até o chão e o crânio na cabeça
      const r = ts.y * 0.035, topo = T.max.y - ts.y * 0.14, baixo = T.min.y + ts.y * 0.08;
      const cab = corpo.cabeca.isEmpty() ? new THREE.Vector3(T.max.x + ts.x * 0.3, T.max.y, cz) : corpo.cabeca.getCenter(new THREE.Vector3());
      const g: Record<string, THREE.BufferGeometry> = {
        coluna: tubo([[T.min.x - ts.x * 0.08, topo - ts.y * 0.1, cz], [T.min.x + ts.x * 0.2, topo, cz], [T.max.x - ts.x * 0.1, topo, cz], [T.max.x + ts.x * 0.08, topo + ts.y * 0.1, cz], [cab.x - ts.x * 0.08, cab.y, cab.z]],
          (u) => r * (0.8 + Math.abs(Math.sin(u * Math.PI * 34)) * 0.5), 300, 10),
        cranio: bolha((v) => new THREE.Vector3(v.x * (v.x > 0 ? 1.6 : 0.9), v.y * 0.55 * (1 - Math.max(0, v.x) * 0.3), v.z * 0.6)),
      };
      for (let i = 0; i < 12; i++) {
        const x = T.min.x + ts.x * (0.3 + i * 0.055), alto = 1 - Math.abs(i - 7) / 12;
        for (const l of [-1, 1]) g[`c${i}${l}`] = tubo([[x, topo, cz], [x, topo - ts.y * 0.2, cz + l * ts.z * 0.4], [x + ts.x * 0.02, baixo + ts.y * (0.4 - alto * 0.3), cz + l * ts.z * 0.36], [x + ts.x * 0.05, baixo + ts.y * (0.25 - alto * 0.2), cz + l * ts.z * 0.08]], (u) => r * 0.55 * (1 - u * 0.4), 24, 8);
      }
      corpo.patas.forEach((p, i) => {
        const y0 = T.min.y + ts.y * 0.3, y1 = corpo.chao + r;
        g[`p${i}`] = tubo([[p.x, y0, p.z], [p.x + ts.x * 0.02, (y0 * 2 + y1) / 3, p.z], [p.x - ts.x * 0.02, (y0 + y1 * 2) / 3, p.z], [p.x, y1, p.z]], (u) => r * (0.7 + Math.exp(-(((u - 0.5) / 0.07) ** 2)) * 0.6 + Math.exp(-((u / 0.08) ** 2)) * 0.8), 50, 10);
      });
      return g;
    }
    // estômago de ruminante: esôfago → rúmen (o saco grande) → retículo → omaso → abomaso (vai para o intestino)
    return {
      estomago: tubo([[1.05, 0.75, 0], [0.75, 0.35, 0], [0.2, 0.25, 0], [-0.55, 0.2, 0], [-0.85, -0.25, 0], [-0.45, -0.6, 0], [0.25, -0.6, 0], [0.75, -0.4, 0.12], [1.05, -0.1, 0.2], [1.25, 0.15, 0.2]],
        (u) => perfil(u, [[0, 0.06], [0.1, 0.07], [0.2, 0.36], [0.45, 0.5], [0.62, 0.42], [0.7, 0.26], [0.78, 0.3], [0.86, 0.2], [0.95, 0.12], [1, 0.06]]) * (1 + Math.sin(u * 60) * 0.025), 140, 28),
    };
  }, [tipo, corpo]);
  const umido = (cor: string, e = 0.35) => <meshPhysicalMaterial color={cor} emissive={cor} emissiveIntensity={e} roughness={0.38} clearcoat={1} clearcoatRoughness={0.15} sheen={0.6} sheenColor="#ffd0d8" transparent opacity={Math.min(1, k * 1.5)} />;
  const leve = 1 + Math.sin(f / 5) * 0.03;
  const bate = 1 + Math.max(0, Math.sin(f / 2.2)) ** 6 * 0.14;
  const osso = "#EEE7D6";
  if (tipo === "ossos")
    return <group scale={[1, 1, 1]}>{Object.entries(G).filter(([n]) => n !== "cranio").map(([n, geo]) => <mesh key={n} geometry={geo}>{umido(osso, 0.4)}</mesh>)}
      {!corpo.cabeca.isEmpty() && (() => { const s = corpo.cabeca.getSize(new THREE.Vector3()), c = cabeca ?? corpo.cabeca.getCenter(new THREE.Vector3()); return <mesh geometry={G.cranio} position={c} scale={[s.x * 0.3, s.y * 0.45, s.z * 0.5]}>{umido(osso, 0.4)}</mesh>; })()}
    </group>;
  if (tipo === "cerebro") {
    const s = corpo.cabeca.getSize(new THREE.Vector3());
    const c = cabeca ?? corpo.cabeca.getCenter(new THREE.Vector3());
    const alvo = new THREE.Box3().setFromCenterAndSize(c.clone().add(new THREE.Vector3(-s.x * 0.12, s.y * 0.08, 0)), s.clone().multiplyScalar(0.42));
    const { position, e } = encaixe(alvo, [2.75, 1.9, 1.9], [-0.07, 0, 0]);
    return (
      <group position={position} scale={e * leve}>
        <mesh geometry={G.cortex}>{umido("#E7A3B1", 0.3)}</mesh>
        <mesh geometry={G.cerebelo} position={[-1.0, -0.55, 0]}>{umido("#D98597", 0.3)}</mesh>
      </group>
    );
  }
  if (tipo === "coracao") {
    const { position, e } = encaixe(pedaco(0.68, 0.92, 0.12, 0.55, 0.3, 0.7), [1.7, 2.85, 1.5], [0, 0.17, 0]);
    return (
      <group position={position} scale={e} rotation={[0.25, 0, -0.35]}>
        <mesh geometry={G.corpo} scale={bate}>{umido("#A3142A")}</mesh>
        <mesh geometry={G.aorta}>{umido("#C8343E", 0.3)}</mesh>
        <mesh geometry={G.veia}>{umido("#4A5FB8", 0.3)}</mesh>
      </group>
    );
  }
  if (tipo === "pulmao") {
    const { position, e } = encaixe(pedaco(0.55, 0.95, 0.3, 0.92, 0.1, 0.9), [2.5, 2.6, 2.5], [0, 0.3, 0]);
    return (
      <group position={position} scale={e}>
        {[-1, 1].map((l) => <mesh key={l} geometry={G.lobo} position={[0, 0, l * 0.18]} scale={[1, 1 + Math.sin(f / 9) * 0.05, l]}>{umido("#E58C99", 0.3)}</mesh>)}
        <mesh geometry={G.traqueia}>{umido("#F2D4D0", 0.25)}</mesh>
        {[-1, 1].map((l) => <mesh key={`b${l}`} geometry={G.bronquio} scale={[1, 1, l]}>{umido("#F2D4D0", 0.25)}</mesh>)}
      </group>
    );
  }
  if (tipo === "intestino") {
    const { position, e } = encaixe(pedaco(0.08, 0.55, 0.08, 0.6), [2.2, 0.95, 1.35]);
    return <group position={position} scale={e * leve}><mesh geometry={G.tubo}>{umido("#E0957A", 0.3)}</mesh></group>;
  }
  const { position, e } = encaixe(pedaco(0.22, 0.72, 0.08, 0.78), [2.65, 1.9, 1.2], [0, -0.15, 0.1]);
  return <group position={position} scale={e * leve}><mesh geometry={G.estomago}>{umido("#D9826A", 0.3)}</mesh></group>;
};

/** Carga no lombo (cangalha de madeira com dois sacos e uma corda), para "carregar cargas pesadas". */
const Carga: React.FC<{ L: number; W: number; H: number; f: number }> = ({ L, W, H, f }) => {
  const balanca = Math.sin(f / 6) * 0.03;
  const mat = (cor: string) => <meshStandardMaterial color={cor} flatShading roughness={0.9} />;
  return (
    <group position={[-L * 0.05, H * 0.82, 0]} rotation={[balanca, 0, 0]}>
      <mesh castShadow><boxGeometry args={[L * 0.55, 0.08, W * 2.1]} />{mat("#7A5230")}</mesh>
      {[-1, 1].map((l) => (
        <mesh key={l} position={[0, -0.32, l * W * 1.25]} castShadow scale={[1, 1.15, 0.85]}><dodecahedronGeometry args={[0.26, 1]} />{mat("#C9A66B")}</mesh>
      ))}
      <mesh position={[0, 0.22, 0]} castShadow><boxGeometry args={[L * 0.4, 0.34, W * 1.3]} />{mat("#B08A55")}</mesh>
      <mesh position={[0, 0.4, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[W * 0.7, 0.025, 4, 16]} />{mat("#5A3B20")}</mesh>
    </group>
  );
};

/** Animal ou objeto do catálogo: animação tocada pelo quadro (mixer.setTime), sempre igual no render; raio X azul. */
export const Animal: React.FC<{ g: GLTF; f: number; raiox?: number; acao?: string; anda?: number; angulo?: number; altura?: number; comprimento?: number; posicao?: [number, number]; orgao?: boolean | string; destaque?: string; carga?: boolean; mira?: Mira; vida?: boolean; veste?: string; total?: number; cor?: string; tinta?: number }> = ({ g, f, raiox = 0, acao = "andar", anda = 0, angulo = -0.5, altura = 2.7, comprimento = 5, posicao, orgao = true, destaque, carga, mira, vida = true, veste, total = 90, cor, tinta = 1 }) => {
  const real = useContext(Qualidade3D) === "realista";
  // cor do personagem (elenco: "cervo preto" × amigo castanho); tinta 0→1 = a cor chegando (balde de tinta)
  const corK = useMemo(() => (cor ? new THREE.Color(cor) : null), [cor]);
  const m = useMemo(() => {
    const cena = clonarComOssos(g.scene);
    const mixer = new THREE.AnimationMixer(cena);
    const clipe = clipeDe(g, acao);
    if (clipe) mixer.clipAction(clipe).play();
    const mats: THREE.MeshStandardMaterial[] = [];
    cena.traverse((o) => {
      const malha = o as THREE.Mesh;
      if (!malha.isMesh) return;
      malha.castShadow = true;
      malha.frustumCulled = false;
      const lista = (Array.isArray(malha.material) ? malha.material : [malha.material]).map((x) => {
        const c = (x as THREE.MeshStandardMaterial).clone();
        c.userData.cor = c.color.clone();
        // realista: superfície lisa (sem facetas) e um pouco de brilho de pele
        c.flatShading = !real;
        if (real) { c.roughness = 0.72; c.metalness = 0; }
        // transparente desde o começo: trocar no meio do vídeo pede recompilar o material (e o raio X sairia opaco)
        c.transparent = true;
        mats.push(c);
        return c;
      });
      malha.material = Array.isArray(malha.material) ? lista : lista[0];
    });
    // o clone vem com as matrizes zeradas: sem atualizar, a caixa ignora a escala do esqueleto e o animal sai gigante
    cena.updateMatrixWorld(true);
    const caixa = new THREE.Box3().setFromObject(cena);
    // altura alvo (burro ~2,7), mas bicho comprido (lobo, cobra) não passa do comprimento
    const tam = caixa.getSize(new THREE.Vector3());
    const escala = Math.min(altura / tam.y, comprimento / Math.max(tam.x, tam.z));
    // meio comprimento, meia largura e altura já na escala (o modelo gira 90°: o comprimento dele vira o eixo x)
    cena.scale.setScalar(escala);
    cena.position.set(0, -caixa.min.y * escala > 0.01 ? -caixa.min.y * escala : 0, 0);
    cena.rotation.set(0, Math.PI / 2, 0);
    cena.updateMatrixWorld(true);
    return { cena, mixer, mats, escala, meio: (caixa.max.y + caixa.min.y) * 0.5 * escala * 0.85, base: -caixa.min.y * escala, L: (tam.z * escala) / 2, W: (tam.x * escala) / 2, H: tam.y * escala };
  }, [g, acao, altura, comprimento, real]);
  // bater: onde a pedra (osso "Pedra" do modelo) chega mais baixo no golpe = onde ficam o tronco e a castanha
  const impacto = useMemo(() => {
    if (acao !== "bater") return null;
    let osso: THREE.Object3D | undefined;
    m.cena.traverse((o) => { if (!osso && /pedra|stone|rock/i.test(o.name) && (o as THREE.Bone).isBone) osso = o; });
    const clipe = clipeDe(g, "bater");
    if (!osso || !clipe) return null;
    const v = new THREE.Vector3();
    let melhor: THREE.Vector3 | null = null, tGolpe = 0;
    for (let i = 0; i <= 48; i++) {
      const t = (clipe.duration * i) / 48;
      m.mixer.setTime(t);
      m.cena.updateMatrixWorld(true);
      osso.getWorldPosition(v);
      if (!melhor || v.y < melhor.y) { melhor = v.clone(); tGolpe = t; }
    }
    return melhor ? { p: melhor, t: tGolpe, dur: clipe.duration } : null;
  }, [m, g, acao]);
  // parado e comendo um pouco mais devagar (mais natural); andar e galopar no ritmo do passo (a pata não escorrega)
  m.mixer.setTime((f / 30) * (acao === "parado" || acao === "comer" ? 0.75 : 1));
  // modelo sem animação (estátua baixada da internet): a peça dá a vida — respira, olha em volta; andando, saltita
  const estatico = vida && g.animations.length === 0;
  const anda3d = acao === "andar" || acao === "galopar" || acao === "pular";
  const vivo = estatico
    ? anda3d
      ? { y: Math.abs(Math.sin(f / (acao === "galopar" ? 3 : 5))) * m.H * 0.07, rz: Math.sin(f / (acao === "galopar" ? 3 : 5)) * 0.05, ry: 0, s: 1 }
      : { y: 0, rz: 0, ry: Math.sin(f / 38) * 0.12, s: 1 + Math.sin(f / 9) * 0.012 }
    : null;
  // partes achadas na hora, pela malha deste animal: a pintada (destaque), a que a câmera mira e a cabeça (cérebro)
  // raio X do chifre: o chifre fica cor de osso por dentro do corpo azul (não é oco)
  const chifreRX = (orgao === "chifre" || orgao === "musculo") && raiox > 0.05;
  const pintada = orgao === "chifre" && chifreRX ? "chifres" : chifreRX ? nomeParte(destaque || "costas") : destaque ? nomeParte(destaque) : "";
  const comOrgao = !!orgao && orgao !== "chifre" && orgao !== "musculo" && raiox > 0.05;
  const partes = useMemo(() => {
    const out: Record<string, Parte | undefined> = {};
    for (const n of new Set([pintada, mira?.parte ?? "", comOrgao || veste ? "cabeca" : ""])) if (n) out[n] = acharParte(m.cena, n);
    return out;
  }, [m, pintada, mira?.parte, comOrgao, veste]);
  const corpo = useMemo(() => (comOrgao ? corpoDe(m.cena) : undefined), [m, comOrgao]);
  // pintura amarela na parte (presa no esqueleto, anda junto); sai quando a cena troca
  const pintura = useMemo(() => {
    const p = pintada ? partes[pintada] : undefined;
    return p ? pinturaDa(p, orgao === "musculo" && chifreRX ? "#B0232F" : chifreRX ? "#F4EEDF" : "#FFD43B") : undefined;
  }, [partes, pintada, chifreRX, orgao]);
  useEffect(() => () => { for (const o of pintura?.objetos ?? []) o.removeFromParent(); }, [pintura]);
  if (pintura) pintura.material.opacity = chifreRX ? raiox : interpolate(f, [0, 10], [0, 0.55], { extrapolateRight: "clamp" }) + Math.sin(f / 6) * 0.08 + 0.3;
  if (mira) {
    const p = partes[mira.parte];
    const v = p ? ondeEsta(p, m.cena) : undefined;
    mira.p = v ? [v.x, v.z, v.y] : undefined;
    mira.r = p?.raio;
  }
  const cabeca = comOrgao && partes.cabeca ? ondeEsta(partes.cabeca, m.cena) : undefined;
  for (const c of m.mats) {
    c.opacity = 1 - raiox * 0.62;
    c.depthWrite = raiox < 0.5;
    c.color.copy(c.userData.cor);
    // 85%: a pelagem fica da cor pedida sem perder o desenho do modelo (olho, focinho e chifre ainda se distinguem)
    if (corK) c.color.lerp(corK, Math.max(0, Math.min(1, tinta)) * 0.85);
    c.color.lerp(AZUL_RAIOX, raiox);
    c.emissive.set("#2A6BFF");
    c.emissiveIntensity = raiox * 0.6;
  }
  const [px, pz] = posicao ?? [Math.cos(-angulo) * anda, Math.sin(-angulo) * anda];
  return (
    <group rotation={[0, angulo, 0]} position={[px, 0, pz]}>
      {vivo ? (
        <group position={[0, vivo.y, 0]} rotation={[0, vivo.ry, vivo.rz]} scale={[1, vivo.s, 1]}>
          <primitive object={m.cena} />
        </group>
      ) : (
        <primitive object={m.cena} />
      )}
      {impacto && <Bigorna p={impacto.p} H={m.H} fase={((f / 30) % impacto.dur) - impacto.t} />}
      {comOrgao && corpo && <Orgao tipo={typeof orgao === "string" ? orgao : "estomago"} f={f} k={raiox} corpo={corpo} cabeca={cabeca} />}
      {carga ? <Carga L={m.L} W={m.W} H={m.H} f={f} /> : null}
      {/* transformação na metáfora: o acessório surge na cabeça com um estalo de brilho (a 25% da cena) */}
      {veste && partes.cabeca ? (() => {
        const c = ondeEsta(partes.cabeca!, m.cena);
        const t0 = total * 0.25, k = f < t0 ? 0 : Math.min(1.25, (f - t0) / 6) - Math.max(0, (f - t0 - 6) / 30) * 0.25;
        const r = partes.cabeca!.raio;
        return (
          <group position={[c.x, c.y + r * 0.45, c.z]}>
            <group scale={Math.max(0, k) * r * 0.85}>{veste === "coroa" ? <ObjetoDesenhado id="coroa" f={0} pos={[0, 0, 0]} /> : <Capelo />}</group>
            {f >= t0 && f < t0 + 14 && Array.from({ length: 10 }, (_, i) => <mesh key={i} position={[Math.cos(i * 0.63) * r * (1 + (f - t0) * 0.15), Math.sin(i * 1.7) * r * 0.6, Math.sin(i * 0.63) * r * (1 + (f - t0) * 0.15)]}><octahedronGeometry args={[r * 0.12, 0]} /><meshBasicMaterial color="#FFE680" transparent opacity={1 - (f - t0) / 14} /></mesh>)}
          </group>
        );
      })() : null}
    </group>
  );
};

/** Capelo de formatura (preto, com a borla amarela). */
const Capelo: React.FC = () => (
  <group>
    <mesh castShadow position={[0, 0.25, 0]}><boxGeometry args={[1.1, 0.06, 1.1]} /><meshStandardMaterial color="#1B1B1F" roughness={0.6} /></mesh>
    <mesh position={[0, 0.08, 0]}><cylinderGeometry args={[0.36, 0.4, 0.3, 12]} /><meshStandardMaterial color="#1B1B1F" roughness={0.6} /></mesh>
    <mesh position={[0.5, 0.05, 0.5]}><cylinderGeometry args={[0.03, 0.06, 0.4, 6]} /><meshStandardMaterial color="#FFD43B" /></mesh>
  </group>
);

/**
 * Bigorna da ação bater: tronco deitado no chão com a castanha em cima, bem embaixo de onde a pedra desce (p, no
 * espaço do animal). fase = segundos desde o golpe: logo depois dele a castanha abre em duas e solta lascas.
 */
const Bigorna: React.FC<{ p: THREE.Vector3; H: number; fase: number }> = ({ p, H, fase }) => {
  const rNoz = H * 0.055;
  const base = Math.max(H * 0.12, p.y - H * 0.07);
  const rTronco = Math.min(H * 0.22, Math.max(H * 0.07, (base - rNoz * 2) / 2));
  const aberta = fase >= 0 && fase < 0.45;
  const k = aberta ? Math.min(1, fase / 0.12) : 0;
  const madeira = <meshStandardMaterial color="#6E4B2A" flatShading roughness={0.9} />;
  return (
    <group position={[p.x, 0, p.z]}>
      <mesh castShadow receiveShadow position={[0, rTronco, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[rTronco, rTronco * 1.05, H * 0.75, 9]} />{madeira}</mesh>
      {[-1, 1].map((l) => <mesh key={l} position={[0, rTronco, l * H * 0.376]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[rTronco * 0.96, rTronco * 0.96, 0.01, 9]} /><meshStandardMaterial color="#C9A26B" flatShading /></mesh>)}
      {aberta ? (
        [-1, 1].map((l) => (
          <mesh key={l} castShadow position={[l * rNoz * (0.6 + k * 0.9), rTronco * 2 + rNoz * 0.6, 0]} rotation={[0, 0, l * (0.4 + k * 0.8)]}>
            <sphereGeometry args={[rNoz, 7, 5, 0, Math.PI]} />
            <meshStandardMaterial color={l < 0 ? "#7A4A22" : "#E9D3A6"} flatShading side={THREE.DoubleSide} />
          </mesh>
        ))
      ) : (
        <mesh castShadow position={[0, rTronco * 2 + rNoz * 0.85, 0]} scale={[1, 0.85, 1]}><icosahedronGeometry args={[rNoz, 0]} /><meshStandardMaterial color="#7A4A22" flatShading /></mesh>
      )}
      {aberta && [0, 1, 2, 3, 4].map((i) => (
        <mesh key={`l${i}`} position={[Math.cos(i * 1.3) * rNoz * (1 + k * 2.5), rTronco * 2 + rNoz * (0.5 + k * 1.2 - k * k), Math.sin(i * 1.3) * rNoz * (1 + k * 2.5)]}>
          <tetrahedronGeometry args={[rNoz * 0.22, 0]} /><meshStandardMaterial color="#D9BE8C" flatShading />
        </mesh>
      ))}
    </group>
  );
};

/** Objetos desenhados em código (metáforas sem modelo): panela, fogo, gota, coração, sol, pedra, castanha e tronco. Giram devagar. */
export const ObjetoDesenhado: React.FC<{ id: string; f: number; pos: [number, number, number] }> = ({ id, f, pos }) => {
  const pulsa = 1 + Math.sin(f / 5) * 0.05;
  const m = (cor: string, brilho = 0) => <meshStandardMaterial color={cor} flatShading emissive={cor} emissiveIntensity={brilho} metalness={id === "panela" ? 0.6 : 0} roughness={0.5} />;
  return (
    <group position={pos} rotation={[0, f / 25, 0]} scale={pulsa}>
      {id === "panela" && (
        <>
          <mesh castShadow><cylinderGeometry args={[0.7, 0.6, 0.6, 10, 1, true]} />{m("#8C9099")}</mesh>
          <mesh position={[0, -0.3, 0]}><cylinderGeometry args={[0.6, 0.6, 0.04, 10]} />{m("#6D7078")}</mesh>
          <mesh position={[1.05, 0.15, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.07, 0.07, 0.7, 6]} />{m("#2A2A2A")}</mesh>
          {[0, 1, 2].map((i) => <mesh key={i} position={[(i - 1) * 0.25, -0.6 + Math.sin(f / 3 + i) * 0.05, 0]}><coneGeometry args={[0.16, 0.45 + Math.sin(f / 2 + i) * 0.1, 5]} />{m(i === 1 ? "#FFD23F" : "#FF6A1A", 1.2)}</mesh>)}
        </>
      )}
      {id === "fogo" && [0, 1, 2, 3].map((i) => <mesh key={i} position={[Math.cos(i * 1.6) * 0.25, 0.4 + Math.sin(f / 3 + i) * 0.08, Math.sin(i * 1.6) * 0.25]}><coneGeometry args={[0.3 - i * 0.04, 1.1 + Math.sin(f / 2 + i) * 0.25, 5]} />{m(i % 2 ? "#FFD23F" : "#FF5A1A", 1.4)}</mesh>)}
      {id === "gota" && (
        <>
          <mesh><sphereGeometry args={[0.5, 10, 8]} />{m("#3BA7FF", 0.3)}</mesh>
          <mesh position={[0, 0.55, 0]}><coneGeometry args={[0.43, 0.75, 10]} />{m("#3BA7FF", 0.3)}</mesh>
        </>
      )}
      {id === "coracao" && (
        <group rotation={[0, 0, Math.PI]}>
          {[-1, 1].map((l) => <mesh key={l} position={[l * 0.3, -0.2, 0]}><sphereGeometry args={[0.38, 10, 8]} />{m("#E8233B", 0.4)}</mesh>)}
          <mesh position={[0, 0.3, 0]} rotation={[0, 0, Math.PI]}><coneGeometry args={[0.66, 0.9, 10]} />{m("#E8233B", 0.4)}</mesh>
        </group>
      )}
      {id === "sol" && <mesh><icosahedronGeometry args={[0.7, 1]} />{m("#FFC93C", 1.4)}</mesh>}
      {id === "pedra" && <mesh castShadow scale={[1, 0.72, 0.86]}><dodecahedronGeometry args={[0.62, 0]} />{m("#8F8A82")}</mesh>}
      {id === "castanha" && (
        <>
          <mesh castShadow scale={[1, 0.82, 0.9]}><icosahedronGeometry args={[0.5, 1]} />{m("#7A4A22")}</mesh>
          <mesh position={[0, 0.36, 0]}><coneGeometry args={[0.2, 0.22, 6]} />{m("#C9A26B")}</mesh>
        </>
      )}
      {id === "ferramentas" && [0, 1, 2].map((i) => <mesh key={i} castShadow position={[(i - 1) * 0.55, 0, (i % 2) * 0.2]} rotation={[0.3, i * 1.1, 0.5 - i * 0.3]} scale={[0.32, 0.55, 0.14]}><octahedronGeometry args={[1, 0]} />{m(i === 1 ? "#A39A8C" : "#7D766B")}</mesh>)}
      {id === "coroa" && (
        <>
          <mesh castShadow><cylinderGeometry args={[0.55, 0.55, 0.35, 10, 1, true]} /><meshStandardMaterial color="#F2C230" metalness={0.8} roughness={0.25} flatShading side={THREE.DoubleSide} emissive="#F2C230" emissiveIntensity={0.25} /></mesh>
          {[0, 1, 2, 3, 4].map((i) => <mesh key={i} position={[Math.cos((i / 5) * Math.PI * 2) * 0.55, 0.35, Math.sin((i / 5) * Math.PI * 2) * 0.55]}><coneGeometry args={[0.13, 0.4, 4]} /><meshStandardMaterial color="#F2C230" metalness={0.8} roughness={0.25} flatShading /></mesh>)}
        </>
      )}
      {id === "ampulheta" && (
        <>
          {[-1, 1].map((l) => <mesh key={l} position={[0, l * 0.36, 0]} rotation={[l > 0 ? Math.PI : 0, 0, 0]}><coneGeometry args={[0.4, 0.7, 10]} /><meshStandardMaterial color="#BFE3FF" transparent opacity={0.45} /></mesh>)}
          <mesh position={[0, -0.45, 0]}><coneGeometry args={[0.3 * Math.min(1, f / 60), 0.35 * Math.min(1, f / 60), 10]} />{m("#E6B566")}</mesh>
          {[-1, 1].map((l) => <mesh key={`t${l}`} position={[0, l * 0.75, 0]}><cylinderGeometry args={[0.5, 0.5, 0.08, 10]} />{m("#6E4B2A")}</mesh>)}
        </>
      )}
      {id === "livro" && [-1, 1].map((l) => <mesh key={l} castShadow position={[l * 0.36, 0, 0]} rotation={[-0.4, 0, l * 0.18]}><boxGeometry args={[0.7, 0.04, 0.95]} />{m(l < 0 ? "#F5EFE0" : "#EFE6D0")}</mesh>)}
      {id === "lampada" && (
        <>
          <mesh><sphereGeometry args={[0.5, 14, 10]} /><meshStandardMaterial color="#FFE680" emissive="#FFD23F" emissiveIntensity={1.4} /></mesh>
          <mesh position={[0, -0.55, 0]}><cylinderGeometry args={[0.22, 0.22, 0.3, 10]} />{m("#9AA0A8")}</mesh>
        </>
      )}
      {id === "capelo" && <Capelo />}
      {id === "tronco" && (
        <group rotation={[0, 0, Math.PI / 2]}>
          <mesh castShadow><cylinderGeometry args={[0.42, 0.45, 1.6, 9]} />{m("#6E4B2A")}</mesh>
          {[-1, 1].map((l) => <mesh key={l} position={[0, l * 0.805, 0]}><cylinderGeometry args={[0.4, 0.4, 0.02, 9]} />{m("#C9A26B")}</mesh>)}
        </group>
      )}
    </group>
  );
};

// ---------- câmera: enquadramentos que sempre se mexem (de onde → para onde, durante a cena)
// posição e alvo em coordenadas do animal: [frente, lado, altura] (lado + = lado de quem assiste)
export { CAMERAS, type Mira };
const noMundo = (p: Ponto, a: [number, number], ang: number): THREE.Vector3 => {
  const F = [Math.cos(-ang), Math.sin(-ang)], S = [-F[1], F[0]];
  return new THREE.Vector3(a[0] + F[0] * p[0] + S[0] * p[1], p[2], a[1] + F[1] * p[0] + S[1] * p[1]);
};
export const CameraPreset: React.FC<{ nome: string; t: number; animal: [number, number]; angulo: number; f: number; tremor?: number; mira?: Mira }> = ({ nome, t, animal, angulo, f, tremor = 0, mira }) => {
  const { camera, size } = useThree();
  const c = CAMERAS[nome] ?? CAMERAS.lateral_seguindo;
  // no vertical, o centro da imagem vai para o centro da área segura dos apps (sobe ~5% e vai ~2% para a esquerda)
  const cam = camera as THREE.PerspectiveCamera;
  if (size.height / size.width > 1.2) cam.setViewOffset(size.width, size.height, size.width * 0.037, size.height * 0.052, size.width, size.height);
  else cam.clearViewOffset();
  const e = Easing.inOut(Easing.sin)(t);
  const lerp = (a: Ponto, b: Ponto): Ponto => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
  // a câmera do chão mira a poça; as outras, o animal
  const base: [number, number] = c.mundo ? AGUA : c.meioAgua ? [(animal[0] + AGUA[0]) / 2, (animal[1] + AGUA[1]) / 2] : animal;
  // no céu, [x, z, altura] já são do mundo
  const mundo = (q: Ponto) => new THREE.Vector3(q[0], q[2], q[1]);
  const parte = c.perto && mira?.p;
  const soma = (a: Ponto, b: Ponto): Ponto => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  // perto = direção de onde a câmera olha a parte; a distância vem do tamanho da parte (chifre perto, patas mais longe)
  const dist = Math.min(6, Math.max(2, (mira?.r ?? 0.5) * 4.2)) * (c.longe ?? 1) * (1.1 - 0.12 * e);
  const dir = c.perto ? new THREE.Vector3(...lerp(c.perto[0], c.perto[1])).normalize().multiplyScalar(dist) : undefined;
  const daParte = parte && dir ? soma(parte, [dir.x, dir.y, dir.z]) : undefined;
  if (daParte) daParte[2] = Math.max(0.3, daParte[2]);
  const p = c.ceu ? mundo(lerp(c.de, c.ate)) : noMundo(daParte ?? lerp(c.de, c.ate), base, angulo);
  const alvo = c.ceu ? mundo(lerp(c.alvo, c.alvoAte ?? c.alvo)) : noMundo(parte || lerp(c.alvo, c.alvoAte ?? c.alvo), base, angulo);
  if (tremor) p.add(new THREE.Vector3((random(`cx${f}`) - 0.5) * tremor, (random(`cy${f}`) - 0.5) * tremor, 0));
  // câmera mais afastada (a pessoa achou perto demais): a distância até o alvo cresce 35% (closes, 15%)
  if (!c.ceu && !parte) p.sub(alvo).multiplyScalar(nome.startsWith("close") ? 1.15 : 1.35).add(alvo);
  camera.position.copy(p);
  camera.lookAt(alvo);
  return null;
};

/** Trilha pontilhada no chão do animal até a poça (aparece na vista aérea). */
const Trilha: React.FC<{ de: [number, number]; t: number }> = ({ de, t }) => (
  <>
    {Array.from({ length: 18 }, (_, i) => i / 18).filter((k) => k < t * 1.2).map((k, i) => (
      <mesh key={i} position={[de[0] + (AGUA[0] - de[0]) * k, 0.06, de[1] + (AGUA[1] - de[1]) * k]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.16, 6]} /><meshBasicMaterial color="#FFFFFF" /></mesh>
    ))}
  </>
);

/** Balde que vira em cima do personagem e derrama tinta (efeito "tinta"): k = 0 → 1 ao longo da virada. */
const Balde: React.FC<{ pos: THREE.Vector3; alto: number; k: number; f: number; cor: string }> = ({ pos, alto, k, f, cor }) => {
  const giro = Easing.inOut(Easing.cubic)(Math.min(1, k * 1.6)) * 2.1;
  const pinga = k > 0.35 && k < 0.95;
  return (
    <group position={[pos.x, alto + 1.6 - Math.min(1, k * 2) * 0.4, pos.z]}>
      <group rotation={[0, 0, giro]}>
        <mesh castShadow><cylinderGeometry args={[0.62, 0.48, 0.9, 12, 1, true]} /><meshStandardMaterial color="#B9BEC6" metalness={0.5} roughness={0.4} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, -0.45, 0]}><cylinderGeometry args={[0.48, 0.48, 0.03, 12]} /><meshStandardMaterial color="#9AA0A8" /></mesh>
        <mesh position={[0, 0.3, 0]}><cylinderGeometry args={[0.58, 0.58, 0.04, 12]} /><meshStandardMaterial color={cor} roughness={0.2} /></mesh>
        <mesh position={[0, 0.62, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.6, 0.025, 6, 16, Math.PI]} /><meshStandardMaterial color="#6D7078" /></mesh>
      </group>
      {pinga && Array.from({ length: 14 }, (_, i) => {
        const fase = ((f * 0.06 + i / 14) % 1);
        return <mesh key={i} position={[0.55 + (random(`bx${i}`) - 0.5) * 0.8, -fase * (alto + 1.2), (random(`bz${i}`) - 0.5) * 0.9]} scale={[1, 1.6, 1]}><sphereGeometry args={[0.09 + random(`br${i}`) * 0.06, 6, 5]} /><meshStandardMaterial color={cor} roughness={0.15} /></mesh>;
      })}
    </group>
  );
};

/** Pino de GPS que cai e fica balançando em cima do personagem, com a onda no chão (efeito "gps"). */
const PinoGPS: React.FC<{ x: number; z: number; alto: number; f: number; atraso?: number }> = ({ x, z, alto, f, atraso = 0 }) => {
  const g = f - atraso;
  if (g < 0) return null;
  const cai = Math.min(1, g / 10);
  const y = alto + 0.9 + (1 - Easing.out(Easing.back(2))(cai)) * 4 + Math.sin(g / 8) * 0.12;
  const onda = (g % 30) / 30;
  return (
    <>
      <group position={[x, y, z]} rotation={[0, g / 20, 0]}>
        <mesh position={[0, 0.55, 0]}><sphereGeometry args={[0.42, 16, 12]} /><meshStandardMaterial color="#E8233B" emissive="#E8233B" emissiveIntensity={0.35} /></mesh>
        <mesh position={[0, 0.55, 0.3]}><sphereGeometry args={[0.16, 10, 8]} /><meshBasicMaterial color="#FFFFFF" /></mesh>
        <mesh rotation={[Math.PI, 0, 0]} position={[0, 0.05, 0]}><coneGeometry args={[0.36, 0.75, 16]} /><meshStandardMaterial color="#E8233B" emissive="#E8233B" emissiveIntensity={0.35} /></mesh>
      </group>
      <mesh position={[x, 0.05, z]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.4 + onda * 1.6, 0.52 + onda * 1.6, 32]} /><meshBasicMaterial color="#E8233B" transparent opacity={(1 - onda) * 0.8} /></mesh>
    </>
  );
};

// contorno simplificado da América do Sul (longitude, latitude), desenhado em código
const AMERICA_DO_SUL: [number, number][] = [[-77.5, 8.5], [-75, 10.8], [-72, 11.8], [-71.3, 10.5], [-68, 10.5], [-64, 10.6], [-61, 10.7], [-60, 8.5], [-57.5, 6], [-54, 5.8], [-52, 5], [-51, 4], [-50, 1.8], [-49.5, 0], [-48, -1], [-44.5, -2.5], [-41, -3], [-38.5, -3.7], [-35.2, -5.5], [-34.8, -7.5], [-35.3, -9.5], [-37, -11], [-38.5, -13], [-39, -17], [-40.5, -20.5], [-42, -23], [-44.5, -23.3], [-47, -24.5], [-48.5, -26.5], [-48.8, -28.5], [-50.5, -31], [-52.5, -33.5], [-53.5, -34.5], [-55, -35], [-57.5, -35], [-58.4, -34.3], [-57, -36.3], [-57.6, -38.3], [-62, -39], [-62.3, -40.8], [-65, -41], [-64.3, -42.5], [-65.5, -45], [-67.5, -46.5], [-65.8, -48], [-68.3, -50.2], [-69, -52], [-68.5, -53], [-67, -54.9], [-69, -55.5], [-71.5, -54], [-74, -52], [-75.5, -48.5], [-74.5, -46], [-74, -43.5], [-73.5, -41.5], [-73.5, -39], [-73.2, -37], [-71.6, -33], [-71.4, -30], [-71.3, -27], [-70.5, -23.5], [-70.2, -20], [-70.4, -18.3], [-71.4, -17.5], [-75, -15.5], [-76.2, -13.5], [-77.5, -11.5], [-79, -8], [-80.9, -6], [-81.2, -4.5], [-80.3, -3.4], [-80.9, -2], [-80, 0], [-80, 1.5], [-78.8, 1.8], [-77.5, 4], [-77.3, 6.5]];
const mapaXY = (lon: number, lat: number): [number, number] => [((lon + 82) / 48) * 480, ((13 - lat) / 69) * 690];

/** Mapa (efeito "mapa"): o continente se desenha, o pino cai no lugar e a onda de GPS pulsa. */
const Mapa: React.FC<{ pinos: { rotulo?: string; lon: number; lat: number }[]; f: number; total: number; fonte: string; cor: string; seg: { x0: number; x1: number; y0: number; y1: number } }> = ({ pinos, f, total, fonte, cor, seg }) => {
  const traco = interpolate(f, [0, total * 0.35], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const d = `M${AMERICA_DO_SUL.map(([lo, la]) => mapaXY(lo, la).map((v) => v.toFixed(1)).join(",")).join("L")}Z`;
  // o terço de cima da área segura fica para o rótulo/contador; o mapa ocupa o resto, sem ficar embaixo deles
  const topo = seg.y0 + (seg.y1 - seg.y0) * 0.3;
  const larg = Math.min(seg.x1 - seg.x0, ((seg.y1 - topo) * 520) / 730) * 0.95;
  return (
    <AbsoluteFill style={{ background: "rgba(8,14,22,.78)" }}>
      <svg viewBox="-20 -20 520 730" style={{ width: larg, position: "absolute", left: (seg.x0 + seg.x1) / 2 - larg / 2, top: topo }}>
        <path d={d} fill="#2F7D4F" fillOpacity={1 - traco} stroke="#BFF3D0" strokeWidth={4} strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={traco} />
        {pinos.map((p, i) => {
          const [x, y] = mapaXY(p.lon, p.lat);
          const g = f - total * 0.35 - i * 8;
          if (g < 0) return null;
          const cai = Easing.out(Easing.back(2))(Math.min(1, g / 10));
          const onda = (g % 24) / 24;
          return (
            <g key={i}>
              <circle cx={x} cy={y} r={10 + onda * 46} fill="none" stroke="#E8233B" strokeWidth={4} opacity={1 - onda} />
              <g transform={`translate(${x},${y - (1 - cai) * 120})`}>
                <path d="M0,0 C-8,-18 -22,-26 -22,-42 A22,22 0 1 1 22,-42 C22,-26 8,-18 0,0Z" fill="#E8233B" stroke="#FFF" strokeWidth={3} />
                <circle cx={0} cy={-42} r={8} fill="#FFF" />
              </g>
              {p.rotulo ? <text x={x + 30} y={y - 30} fontFamily={fonte} fontWeight={900} fontSize={34} fill={cor} stroke="#1A1A1A" strokeWidth={2} paintOrder="stroke" opacity={Math.min(1, g / 8)}>{String(p.rotulo).toUpperCase()}</text> : null}
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

type Dados = Record<string, unknown>;
const textoDe = (v: unknown) => (v === undefined || v === null ? "" : String(v));
/** Onde fica o bando (x, z do chão e direção): atrás e dos lados, longe da câmera. */
export const BANDO: [number, number, number][] = [[-7, -9, 0.6], [6, -12, -1.9], [-12, -16, 2.4], [11, -19, 0.2]];
const DESENHADOS = ["panela", "fogo", "gota", "coracao", "sol", "pedra", "castanha", "tronco", "ferramentas", "lampada", "livro", "coroa", "ampulheta", "capelo"];
/**
 * Peça lv_animal3d. dados: modelo3d (animal do catálogo), objeto3d (metáfora: do catálogo ou desenhado), acao,
 * cenario, camera (CAMERAS), hora (dia|tarde|noite|dia_para_noite), raiox, rotulo, texto.
 */
export const PecaAnimal3D: React.FC<{ dados: Dados; duracao_s: number; fonte?: string; cor_destaque?: string }> = ({ dados, duracao_s, fonte = "Arial, sans-serif", cor_destaque = "#FFD43B" }) => {
  const f = useCurrentFrame();
  const { width: w, height: h, fps } = useVideoConfig();
  const qualidade = useContext(Qualidade3D);
  const blender = textoDe(dados.blender);
  const cenario = textoDe(dados.cenario) || "deserto";
  const camera = CAMERAS[textoDe(dados.camera)] ? textoDe(dados.camera) : "lateral_seguindo";
  // esqueleto no raio X: animal parado (as pernas de osso não andam)
  const acao = camera === "disparada" ? "galopar" : textoDe(dados.orgao) === "ossos" && (dados.raiox === true || dados.raiox === "true") ? "parado" : textoDe(dados.acao) || "andar";
  const idAnimal = textoDe(dados.modelo3d);
  const idObjeto = textoDe(dados.objeto3d);
  const desenhado = DESENHADOS.includes(idObjeto);
  // o arquivo do modelo vem da pasta do vídeo (a montagem põe em dados.arquivo3d); sem ele, o banco antigo
  const g = useModelo(idAnimal && !CAMERAS[camera].semAnimal ? textoDe(dados.arquivo3d) || `modelos/${idAnimal}.glb` : "");
  const go = useModelo(idObjeto && !desenhado ? textoDe(dados.arquivo_objeto3d) || `modelos/${idObjeto}.glb` : "");
  // companheiro: o 2º personagem do elenco lado a lado (o amigo, o rival, "os dois")
  const idComp = textoDe(dados.companheiro);
  const gc = useModelo(idComp && !CAMERAS[camera].semAnimal ? textoDe(dados.arquivo_companheiro) || `modelos/${idComp}.glb` : "");
  const efeito = textoDe(dados.efeito);
  const corChao = textoDe(dados.cor_chao) || undefined;
  // cenário baixado na hora sempre usa a textura dele
  const texturas = useTexturas(cenario === "fazenda" ? "campo" : cenario, qualidade === "realista" || !(cenario in CENARIOS));
  const mira = useMemo<Mira | undefined>(() => (CAMERAS[camera].parte ? { parte: CAMERAS[camera].parte! } : undefined), [camera]);
  const total = Math.max(1, duracao_s * fps);
  const t = Math.min(1, f / total);
  const { noite, tarde } = horaEm(textoDe(dados.hora) || "dia", t);
  const passo = (PASSO[acao] ?? 0) * (camera === "disparada" ? 1.3 : 1);
  const briga = dados.briga === true || dados.briga === "true";
  const bando = dados.bando === true || dados.bando === "true";
  // na briga os dois ficam parados frente a frente (o do plano um pouco para trás, o rival na frente dele)
  const anda = briga ? -2.3 : (f - total / 2) * passo;
  const angulo = -0.5;
  const animal: [number, number] = [Math.cos(-angulo) * anda, Math.sin(-angulo) * anda];
  const raiox = dados.raiox === true || dados.raiox === "true" ? interpolate(f, [total * 0.15, total * 0.3], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  // lado a lado: o personagem e o companheiro afastados para os lados (a câmera dupla pega os dois)
  const F = [Math.cos(-angulo), Math.sin(-angulo)], S = [-F[1], F[0]];
  const lado = gc ? 1.1 : 0;
  const posAnimal: [number, number] = [animal[0] - S[0] * lado, animal[1] - S[1] * lado];
  const posComp: [number, number] = [animal[0] + S[0] * lado, animal[1] + S[1] * lado];
  // tinta: o balde vira entre 15% e 45% da cena e a cor chega no personagem entre 35% e 65%
  const tinta = efeito === "tinta" ? interpolate(f, [total * 0.35, total * 0.65], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  const corAnimal = efeito === "tinta" ? textoDe(dados.cor_tinta) || textoDe(dados.cor_animal) || "#2B2523" : textoDe(dados.cor_animal);
  // objeto da metáfora: na frente do animal, olhando para ele; sem animal na câmera, fica onde a câmera olha
  // (antes ficava no lugar do animal e a câmera do chão mirava a poça: os pesquisadores saíam do quadro)
  const semAnimal = !!CAMERAS[camera].semAnimal;
  const ondeOlha: [number, number] = CAMERAS[camera].mundo ? AGUA : animal;
  // pessoas ao lado do bicho (na frente dele elas tapavam a câmera de frente)
  const frente = semAnimal ? new THREE.Vector3(ondeOlha[0], 0, ondeOlha[1]) : noMundo(idAnimal ? (idObjeto === "pessoa" ? [1.8, 3.4, 0] : [3.2, 0.6, 0]) : [0, 0, 0], animal, angulo);
  // sem animal, as pessoas olham para a câmera; com animal, para ele
  const camXZ = noMundo(CAMERAS[camera].de, ondeOlha, angulo);
  const viraPessoa = semAnimal ? -Math.atan2(camXZ.z - frente.z, camXZ.x - frente.x) : -Math.atan2(animal[1] - frente.z, animal[0] - frente.x);
  const pessoas = idObjeto === "pessoa" && (dados.pessoas === true || dados.pessoas === "true") ? [-1.4, 0, 1.4] : [0];
  const altObjeto = idObjeto === "pessoa" ? 2.4 : idObjeto === "cobra" ? 0.5 : 1.0;
  const rotulo = textoDe(dados.rotulo);
  // textos só dentro da área segura dos apps (no vertical)
  const seg = areaSegura(w, h);
  const e = spring({ frame: f - total * 0.3, fps, config: { damping: 12, stiffness: 170 } });
  return (
    <AbsoluteFill style={{ background: ceuDe(noite, tarde) }}>
      {/* qualidade Blender: a cena já vem renderizada (src/montagem/blender.ts); aqui só o que vai por cima */}
      {blender ? <OffthreadVideo src={staticFile(blender)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <AbsoluteFill style={{ filter: camera === "disparada" ? "blur(1.2px)" : undefined }}>
        <ThreeCanvas width={w} height={h} gl={{ antialias: true, alpha: true }} shadows={qualidade === "realista" ? "soft" : true} camera={{ fov: camera.startsWith("close") ? 42 : w > h ? 40 : 52, near: 0.05, far: 200 }}>
          <Luz3D noite={noite} tarde={tarde} />
          <ShadersProntos chave={`${g ? 1 : 0}${go ? 1 : 0}${raiox > 0 ? 1 : 0}`} />
          <Cenario3D tipo={cenario} cor={corChao} noite={noite} tarde={tarde} texturas={texturas} />
          {/* trilha até a água só onde tem água (no sertão não tem) */}
          {camera === "aerea" && !!cen(cenario, corChao).agua && <Trilha de={animal} t={t} />}
          {g && <Animal g={g} f={f} veste={textoDe(dados.veste) || undefined} total={total} raiox={raiox} acao={acao} anda={anda} angulo={angulo} posicao={gc ? posAnimal : undefined} cor={corAnimal || undefined} tinta={tinta} destaque={typeof dados.destaque === "string" ? dados.destaque : undefined} orgao={typeof dados.orgao === "string" ? dados.orgao : false} carga={dados.carga === true || dados.carga === "true"} mira={mira} />}
          {gc && <Animal g={gc} f={f + 17} acao={acao} angulo={angulo} posicao={posComp} cor={textoDe(dados.cor_companheiro) || undefined} />}
          {g && efeito === "tinta" && <Balde pos={new THREE.Vector3(...(gc ? [posAnimal[0], 0, posAnimal[1]] : [animal[0], 0, animal[1]]) as [number, number, number])} alto={2.7} k={interpolate(f, [total * 0.15, total * 0.45], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} f={f} cor={corAnimal || "#2B2523"} />}
          {efeito === "gps" && (g || gc) && <>
            {g && <PinoGPS x={gc ? posAnimal[0] : animal[0]} z={gc ? posAnimal[1] : animal[1]} alto={2.7} f={f} atraso={total * 0.15} />}
            {gc && <PinoGPS x={posComp[0]} z={posComp[1]} alto={2.7} f={f} atraso={total * 0.15 + 8} />}
          </>}
          <CameraPreset nome={camera} t={t} animal={animal} angulo={angulo} f={f} tremor={camera === "disparada" ? 0.12 : 0} mira={mira} />
          {/* filhote (bezerro) ao lado do adulto, menor; mamando quando a fala fala de mamar */}
          {g && (dados.filhote === true || dados.filhote === "true") && <Animal g={g} f={f + 11} acao={acao === "parado" ? "comer" : acao} angulo={angulo} altura={1.35} comprimento={2.5} posicao={[Math.cos(-angulo) * anda + Math.sin(-angulo) * 1.3, Math.sin(-angulo) * anda - Math.cos(-angulo) * 1.3]} />}
          {/* bando: outros do mesmo bicho pastando ao fundo (como nas referências) */}
          {g && bando && BANDO.map(([x, z, a], i) => <Animal key={`b${i}`} g={g} f={f + 23 * (i + 1)} acao="comer" angulo={a} posicao={[x, z]} />)}
          {g && briga && <Animal g={g} f={f + 14} acao="atacar" angulo={angulo + Math.PI} posicao={[Math.cos(-angulo) * 2.3, Math.sin(-angulo) * 2.3]} />}
          {/* pessoas=true: 3 pesquisadores lado a lado (o campo existia no pedido, mas a peça desenhava 1 só, fora do quadro) */}
          {go && pessoas.map((l, i) => <Animal key={`o${i}`} g={go} f={f + i * 9} vida={false} raiox={raiox} acao={idObjeto === "cobra" ? "andar" : "parado"} posicao={[frente.x + Math.sin(viraPessoa) * l + (i % 2) * 0.5 * Math.cos(viraPessoa), frente.z + Math.cos(viraPessoa) * l - (i % 2) * 0.5 * Math.sin(viraPessoa)]} angulo={idObjeto === "pessoa" ? viraPessoa : angulo + Math.PI} altura={altObjeto} comprimento={idObjeto === "cobra" ? 3 : altObjeto * 2} orgao={idObjeto === "pessoa"} />)}
          {desenhado && !(acao === "bater" && ["pedra", "castanha", "tronco"].includes(idObjeto)) && <group scale={({ ferramentas: 0.55, ampulheta: 0.6, coroa: 0.7 } as Record<string, number>)[idObjeto] ?? 1}><ObjetoDesenhado id={idObjeto} f={idObjeto === "ferramentas" ? 0 : f} pos={[frente.x / (({ ferramentas: 0.55, ampulheta: 0.6, coroa: 0.7 } as Record<string, number>)[idObjeto] ?? 1), ({ panela: 0.9, ferramentas: 0.25, ampulheta: 1.3, coroa: 1.4 } as Record<string, number>)[idObjeto] ?? 1.6, frente.z / (({ ferramentas: 0.55, ampulheta: 0.6, coroa: 0.7 } as Record<string, number>)[idObjeto] ?? 1)]} /></group>}
        </ThreeCanvas>
      </AbsoluteFill>}
      {g && !dados.mudo && <SomAnimal id={idAnimal} voz={dados.voz === true || dados.voz === "true" || acao === "atacar"} />}
      {go && idObjeto === "cobra" && !dados.mudo && <Audio src={staticFile("sons/3d/cobra_chocalho.wav")} volume={0.2} />}
      {camera === "disparada" && Array.from({ length: 16 }, (_, i) => (
        <div key={i} style={{ position: "absolute", left: (((random(`l${i}`) * w - f * 60) % w) + w) % w, top: random(`t${i}`) * h, width: w * 0.25, height: 3, background: "rgba(255,255,255,.5)", filter: "blur(1px)" }} />
      ))}
      {/* foto: visor de câmera (cantos e foco) e o clarão do disparo a 45% da cena */}
      {efeito === "foto" ? (() => {
        const t0 = total * 0.45, clarao = f >= t0 ? Math.max(0, 1 - (f - t0) / 9) : 0;
        const m = w * 0.06, L = w * 0.12, esp = Math.max(4, Math.round(w * 0.008));
        const canto = (s: React.CSSProperties) => <div style={{ position: "absolute", width: L, height: L, borderColor: "#FFF", borderStyle: "solid", borderWidth: 0, ...s }} />;
        return (
          <>
            {canto({ left: seg.x0 + m, top: seg.y0 + m, borderTopWidth: esp, borderLeftWidth: esp })}
            {canto({ right: w - seg.x1 + m, top: seg.y0 + m, borderTopWidth: esp, borderRightWidth: esp })}
            {canto({ left: seg.x0 + m, bottom: h - seg.y1 + m, borderBottomWidth: esp, borderLeftWidth: esp })}
            {canto({ right: w - seg.x1 + m, bottom: h - seg.y1 + m, borderBottomWidth: esp, borderRightWidth: esp })}
            <div style={{ position: "absolute", left: (seg.x0 + seg.x1) / 2 - L * 0.6, top: (seg.y0 + seg.y1) / 2 - L * 0.6, width: L * 1.2, height: L * 1.2, border: `${esp / 2}px solid rgba(255,255,255,.8)`, transform: `scale(${f < t0 ? 1.25 - 0.25 * Math.min(1, f / t0) : 1})` }} />
            <AbsoluteFill style={{ background: "#FFF", opacity: clarao }} />
          </>
        );
      })() : null}
      {/* sinal entre os dois personagens (= mesma espécie, ≠ diferentes, VS rivais), grande e no alto */}
      {dados.sinal ? (() => {
        const s = textoDe(dados.sinal), k = spring({ frame: f - total * 0.2, fps, config: { damping: 10, stiffness: 160 } });
        const r = w * 0.11;
        return (
          <div style={{ position: "absolute", left: w / 2 - r, top: Math.max(h * 0.2, seg.y0 + h * 0.04), width: r * 2, height: r * 2, borderRadius: r, background: s === "≠" ? "#E8233B" : "#FFF", color: s === "≠" ? "#FFF" : "#1A1A1A", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: fonte, fontWeight: 900, fontSize: s.length > 1 ? r * 0.8 : r * 1.4, boxShadow: "0 8px 24px rgba(0,0,0,.45)", transform: `scale(${k})` }}>{s}</div>
        );
      })() : null}
      {dados.mapa && typeof dados.mapa === "object" ? <Mapa pinos={((dados.mapa as { pinos?: unknown[] }).pinos ?? []).filter((p): p is { rotulo?: string; lon: number; lat: number } => !!p && typeof (p as { lon?: unknown }).lon === "number" && typeof (p as { lat?: unknown }).lat === "number")} f={f} total={total} fonte={fonte} cor={cor_destaque} seg={seg} /> : null}
      {/* número da fala ("3 mil anos"): conta de 0 até o valor, grande, no alto (os números animados das referências) */}
      {dados.contador && typeof dados.contador === "object" ? (() => {
        const cv = dados.contador as { valor?: number; sufixo?: string };
        const alvo = Number(cv.valor) || 0;
        const k = interpolate(f, [total * 0.1, total * 0.6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
        // ano ("Em 2026"): sem ponto de milhar e contando só os últimos anos (contar de 0 mostrava "2.008")
        const ano = /^ANOS?$/i.test(String(cv.sufixo ?? "")) && alvo >= 1000 && alvo <= 2999;
        const n = ano ? String(Math.round(alvo - 25 * (1 - k))) : Math.round(alvo * k).toLocaleString("pt-BR");
        return (
          <div style={{ position: "absolute", left: seg.x0, right: w - seg.x1, top: Math.max(h * 0.16, seg.y0 + h * 0.03), textAlign: "center", fontFamily: fonte, fontWeight: 900, color: "#FFF", textShadow: "0 6px 18px rgba(0,0,0,.6)", transform: `scale(${0.7 + 0.3 * spring({ frame: f, fps, config: { damping: 11 } })})` }}>
            <div style={{ fontSize: w * 0.15, lineHeight: 1 }}>{n}</div>
            {cv.sufixo ? <div style={{ fontSize: w * 0.055, color: cor_destaque, WebkitTextStroke: `${Math.round(w * 0.002)}px #1A1A1A` }}>{String(cv.sufixo)}</div> : null}
          </div>
        );
      })() : null}
      {rotulo ? (
        <div style={{ position: "absolute", left: seg.x0, right: w - seg.x1, top: Math.max(h * 0.27, seg.y0 + h * 0.08), textAlign: "center", fontFamily: fonte, fontWeight: 800, fontSize: w * 0.06, color: cor_destaque, WebkitTextStroke: `${Math.round(w * 0.003)}px #1A1A1A`, transform: `rotate(-6deg) scale(${0.6 + 0.4 * e})`, opacity: Math.min(1, e) }}><Seguro nome="lv_animal3d rótulo">{rotulo.toUpperCase()}</Seguro></div>
      ) : null}
      {dados.texto ? (
        <div style={{ position: "absolute", left: seg.x0, right: w - seg.x1, top: Math.max(h * 0.12, seg.y0 + 10), textAlign: "center", fontFamily: fonte, fontWeight: 800, fontSize: w * 0.075, color: "#FFF", textShadow: "0 4px 14px rgba(0,0,0,.55)" }}><Seguro nome="lv_animal3d texto">{textoDe(dados.texto)}</Seguro></div>
      ) : null}
    </AbsoluteFill>
  );
};

/** Câmera livre (prévia): gira em volta de um ponto e acompanha o animal. */
export const CameraSegue: React.FC<{ alvo: [number, number]; giro: number; dist: number; altura: number }> = ({ alvo, giro, dist, altura }) => {
  const { camera } = useThree();
  camera.position.set(alvo[0] + Math.sin(giro) * dist, altura, alvo[1] + Math.cos(giro) * dist);
  camera.lookAt(alvo[0] + 0.3, 1.5, alvo[1]);
  return null;
};
