// Backroom em 3D (Three.js): corredor amarelo, lâmpadas fluorescentes, câmera em primeira pessoa olhando para os
// lados e um vulto de olhos brancos no fundo. Por cima: VHS, grão, "REC" e o "TERROR" no fim.
import React, { useMemo } from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, random } from "remotion";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { Canal, type Cena, H, mola, s, tremor, W } from "./base.tsx";
import { VERMELHO } from "../sharingan-anuncio/olho.tsx";

function textura(desenha: (c: CanvasRenderingContext2D) => void, rep: [number, number]) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  desenha(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...rep);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const papel = (c: CanvasRenderingContext2D) => {
  c.fillStyle = "#C9B25A"; c.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) { c.fillStyle = "#B89F48"; c.fillRect(x, 0, 6, 256); }
  for (let i = 0; i < 1800; i++) { c.fillStyle = `rgba(80,60,10,${Math.random() * 0.08})`; c.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); }
};
const carpete = (c: CanvasRenderingContext2D) => {
  c.fillStyle = "#8C7A3E"; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) { c.fillStyle = `rgba(${Math.random() > 0.5 ? "40,30,5" : "180,160,90"},${Math.random() * 0.25})`; c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
};
const forro = (c: CanvasRenderingContext2D) => {
  c.fillStyle = "#D8D2AE"; c.fillRect(0, 0, 256, 256);
  c.strokeStyle = "#A9A27C"; c.lineWidth = 4; c.strokeRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { c.fillStyle = "rgba(90,80,40,.1)"; c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
};

// paredes do labirinto: [x, z, largura, rotação]
const PAREDES: [number, number, number, number][] = [
  [-2.5, -6, 12, Math.PI / 2], [2.5, -3, 6, -Math.PI / 2], [2.5, -12, 6, -Math.PI / 2], [-2.5, -16, 4, Math.PI / 2],
  [5.5, -6, 6, 0], [-5.5, -12, 6, 0], [0, -24, 10, 0], [-4, -20, 4, Math.PI / 2], [4, -20, 4, -Math.PI / 2],
];

const Cena3D: React.FC<{ f: number }> = ({ f }) => {
  const tex = useMemo(() => ({ parede: textura(papel, [3, 1]), chao: textura(carpete, [8, 16]), teto: textura(forro, [6, 14]) }), []);
  const z = -f * 0.055;
  const olha = f < 30 ? 0 : f < 62 ? Math.sin(((f - 30) / 32) * Math.PI) * 0.75 : f < 96 ? -Math.sin(((f - 62) / 34) * Math.PI) * 0.75 : 0;
  const pisca = f > 100 && random(`p${Math.floor(f / 2)}`) > 0.6 ? 0.15 : 1;
  const vulto = s(f, 100, 120);
  return (
    <>
      <color attach="background" args={["#0d0b05"]} />
      <fog attach="fog" args={["#1d190a", 3, 19]} />
      <ambientLight intensity={0.35 * pisca} color="#fff2b0" />
      {[-3, -9, -15, -21].map((lz, i) => <pointLight key={i} position={[0, 2.7, lz]} intensity={(i === 3 ? 6 * pisca : 9) * (0.92 + 0.08 * random(`l${f}-${i}`))} distance={9} color="#fff6c8" />)}
      <CameraFP z={z} olha={olha} f={f} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -12]}>
        <planeGeometry args={[16, 32]} />
        <meshStandardMaterial map={tex.chao} roughness={1} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 3, -12]}>
        <planeGeometry args={[16, 32]} />
        <meshStandardMaterial map={tex.teto} roughness={0.9} />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} rotation={[Math.PI / 2, 0, 0]} position={[i % 2 ? 1.5 : -1.5, 2.98, -1 - i * 2.6]}>
          <planeGeometry args={[1.1, 0.5]} />
          <meshBasicMaterial color={i > 7 ? new THREE.Color(pisca, pisca, pisca * 0.9) : "#fffbe0"} />
        </mesh>
      ))}
      {PAREDES.map(([x, pz, w, r], i) => (
        <mesh key={i} position={[x, 1.5, pz]} rotation={[0, r, 0]}>
          <planeGeometry args={[w, 3]} />
          <meshStandardMaterial map={tex.parede} side={THREE.DoubleSide} roughness={0.95} />
        </mesh>
      ))}
      <group position={[0.4, 0, -19]} scale={[1, 1 + vulto * 0.05, 1]}>
        <mesh position={[0, 1.25, 0]}><capsuleGeometry args={[0.22, 1.7, 6, 12]} /><meshStandardMaterial color="#050403" roughness={1} /></mesh>
        <mesh position={[0, 2.35, 0]}><sphereGeometry args={[0.24, 16, 16]} /><meshStandardMaterial color="#050403" /></mesh>
        {[-1, 1].map((l) => <mesh key={l} position={[l * 0.32, 1.1, 0]} rotation={[0, 0, l * 0.08]}><capsuleGeometry args={[0.06, 1.5, 4, 8]} /><meshStandardMaterial color="#050403" /></mesh>)}
        {[-1, 1].map((l) => <mesh key={`o${l}`} position={[l * 0.09, 2.38, 0.22]}><sphereGeometry args={[0.035, 8, 8]} /><meshBasicMaterial color={new THREE.Color(vulto * 1.6, vulto * 1.6, vulto * 1.6)} /></mesh>)}
      </group>
    </>
  );
};
const CameraFP: React.FC<{ z: number; olha: number; f: number }> = ({ z, olha, f }) => {
  const { camera } = useThree();
  camera.position.set(Math.sin(f / 9) * 0.04, 1.62 + Math.abs(Math.sin(f / 4.5)) * 0.05, z);
  camera.rotation.set(Math.sin(f / 13) * 0.02, olha, Math.sin(f / 9) * 0.012, "YXZ");
  return null;
};

export const Backroom: React.FC<{ f: number; d: number; semTitulo?: boolean; w?: number; h?: number }> = ({ f, semTitulo, w = W, h = H }) => {
  const t = 146; // "terror" na fala
  const e = mola(f, t, true);
  return (
    <Canal f={f} n={4} nome="TERROR">
      <AbsoluteFill style={{ filter: "contrast(1.15) saturate(0.85) blur(0.6px)" }}>
        <ThreeCanvas width={w} height={h} gl={{ antialias: true }} camera={{ fov: 78, near: 0.05, far: 60 }}>
          <Cena3D f={f} />
        </ThreeCanvas>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "repeating-linear-gradient(0deg, rgba(0,0,0,.28) 0 2px, transparent 2px 5px)" }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: (f * 37) % H, height: 60, background: "rgba(255,255,255,.05)" }} />
      {Array.from({ length: 90 }, (_, i) => <div key={i} style={{ position: "absolute", left: random(`g${f}-${i}`) * w, top: random(`h${f}-${i}`) * h, width: 3, height: 3, background: "#FFF", opacity: 0.25 }} />)}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,.85) 100%)" }} />
      <div style={{ position: "absolute", right: 60, top: 90, fontFamily: "BarlowBold", fontSize: 54, color: "#FFF" }}><span style={{ color: "#F00", opacity: f % 20 < 10 ? 1 : 0 }}>●</span> REC</div>
      <div style={{ position: "absolute", right: 60, bottom: 90, fontFamily: "BarlowBold", fontSize: 46, color: "#FFF" }}>{`NÍVEL 0 · 03:14:${String(7 + Math.floor(f / 30)).padStart(2, "0")}`}</div>
      {!semTitulo && f >= t && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", transform: `${tremor(f, 26)} scale(${1.4 - 0.4 * e})` }}>
          {[["#00FFFF", -14], ["#FF0000", 14], [VERMELHO, 0]].map(([c, o], i) => (
            <div key={i} style={{ position: "absolute", fontFamily: "Anton", fontSize: 260, color: c as string, opacity: i === 2 ? 1 : 0.6, transform: `translateX(${o}px)`, mixBlendMode: i === 2 ? "normal" : "screen", letterSpacing: 8 }}>TERROR</div>
          ))}
        </AbsoluteFill>
      )}
    </Canal>
  );
};
