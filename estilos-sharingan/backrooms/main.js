// SHARINGAN — Fita 01 (Liminal Found Footage, vertical 1080×1920)
// three.js (540×960) → GTAO + profundidade de campo (autofoco caçando) + bloom → passe VHS de camcorder → 1080×1920; legendas 608 por cima
import * as THREE from 'three';
import { makePost } from '/core/three/post.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { clamp, seg, ss, lerp, hash, vnoise, env } from '/core/lib.js';
import { DUR, T, P, ZC, POS, YAW, PITCH, CAMH, FOV, FOCUS, APER, FEAR, clock, battery, DATE } from './story.js';
import { buildWorld, buildProps, updateLights, U, LIGHTS } from './world.js';
import { VHS } from './vhs.js';
import { drawOSD } from './osd.js';
import { drawCaps, CAPS } from './subs.js';
import * as SC from './screens.js';
import * as NT from './notices.js';

const Q = new URLSearchParams(location.search);
const NOSUB = Q.has('nosub'), RAW = Q.has('raw');
for (const f of ["700 30px 'IBM Plex Sans Condensed'", "600 30px 'IBM Plex Sans Condensed'", "400 30px 'IBM Plex Sans'", "600 30px 'IBM Plex Sans'", "700 30px 'IBM Plex Sans'", "600 30px 'IBM Plex Mono'", "500 30px 'IBM Plex Mono'"]) await document.fonts.load(f);
await document.fonts.load("700 30px 'IBM Plex Sans Condensed'", 'ÇÃÍÉÓÚâêô→▸✓');

const W = 1080, H = 1920, SW = 540, SH = 960;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.85;
document.getElementById('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0, 0, 0);
const camera = new THREE.PerspectiveCamera(64, SW / SH, .03, 160); camera.rotation.order = 'YXZ';
const post = makePost(renderer, scene, camera, SW, SH, { ssaa: 1, ao: true, aoRadius: .55, aoThickness: 1.2, aoScale: 1.6, aoAmt: .75 });
post.bloom.strength = .5; post.bloom.radius = .55; post.bloom.threshold = 1.1;
post.vig.uniforms.amt.value = 0; post.vig.uniforms.contrast.value = 0; post.vig.uniforms.sat.value = 1;
post.dof.maxCoc = 12;
const osdCv = document.createElement('canvas'); osdCv.width = SW; osdCv.height = SH;
const osdTex = new THREE.CanvasTexture(osdCv); osdTex.minFilter = osdTex.magFilter = THREE.LinearFilter; osdTex.generateMipmaps = false;
const vhs = new ShaderPass(VHS);
vhs.uniforms.tOSD.value = osdTex; vhs.uniforms.res.value = [W, H]; vhs.uniforms.src.value = [SW, SH];
if (RAW) { vhs.uniforms.sharp.value = 0; vhs.uniforms.lumaW.value = .3; vhs.uniforms.chromaW.value = .01; vhs.uniforms.chromaShift.value = 0; vhs.uniforms.gain.value = 0; vhs.uniforms.jitter.value = 0; vhs.uniforms.barrel.value = 0; vhs.uniforms.dropout.value = 0; vhs.uniforms.smear.value = 0; }
vhs.uniforms.jitter.value = RAW ? 0 : .22;
post.composer.addPass(vhs);

const world = buildWorld(scene);
const props = buildProps(scene);
const ov = document.getElementById('ov'), ox = ov.getContext('2d');

// —— Recursão: o monitor mostra a própria câmera (2 níveis) ——
const rtA = new THREE.WebGLRenderTarget(270, 480, { type: THREE.HalfFloatType }), rtB = rtA.clone();
const blank = new THREE.DataTexture(new Uint8Array([8, 8, 8, 255]), 1, 1); blank.needsUpdate = true;
{ const f = (SW / SH) / (4 / 3); props.rec.m.uniforms.crop.value.set(0, .5 - f / 2 - .04, 1, f); }

// —— Passo: fase pela distância andada (1 passo a cada 0,7 m) ——
const DT = 1 / 240, NS = Math.ceil(DUR / DT) + 2, DIST = new Float32Array(NS);
for (let k = 1; k < NS; k++) { const a = POS((k - 1) * DT), b = POS(k * DT); DIST[k] = DIST[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]); }
const distAt = t => { const f = clamp(t / DT, 0, NS - 1.001), i = Math.floor(f); return lerp(DIST[i], DIST[i + 1], f - i); };
const speedAt = t => (distAt(t + .15) - distAt(t - .15)) / .3;
const STRIDE = .7;

// —— Luz: piscadas, apagão em cadeia, reacendimento ——
function gLight(t) {
  let g = 1;
  T.flick.forEach((f, i) => {
    if (t > f && t < f + .1) g = .02;
    else if (t >= f + .1 && t < f + .22) g = Math.min(g, .5 + .5 * seg(t, f + .1, f + .22));
  });
  if (t >= T.restrike - .02 && t < T.restrike + .1) g = Math.min(g, .55);
  if (t >= T.recOff + .02) g = g;   // imagem congela depois do REC
  return g;
}
const STOP = [4.55, ZC - 0.75];
const dieAt = L => { const d = Math.hypot(L.x - STOP[0], L.z - STOP[1]); return T.die[0] + (T.die[1] - T.die[0]) * (1 - clamp(d / 26)); };
LIGHTS.forEach(L => { L.td = dieAt(L); });
function lightExtra(L, t) {
  if (t > L.td - .25 && t < T.restrike) {
    if (t < L.td) return hash(Math.floor(t * 30) + L.ph) < .45 ? .1 : 1;   // engasga antes de morrer
    return 0;
  }
  return 1;
}
// fração de luz viva perto da câmera (exposição automática e zumbido)
const NEAR = LIGHTS.filter(L => L.kind !== 'dead' && Math.hypot(L.x - STOP[0], L.z - STOP[1]) < 9);
function localAlive(t) { if (t < T.die[0] - .3 || t >= T.restrike) return 1; let a = 0; for (const L of NEAR) a += lightExtra(L, t); return a / NEAR.length; }
const lightLevel = t => gLight(t) * localAlive(t);
function darkMem(t) { let s = 0, w = 0; for (let k = 0; k < 40; k++) { const d = k * .03, e = Math.exp(-d / .45); s += (1 - lightLevel(t - d)) * e; w += e; } return s / w; }

// —— Câmera na mão ——
const nz = (t, f, s) => vnoise(t * f + s * 17.3) - .5;
function camPose(t) {
  const [x, z] = POS(t); let yaw = YAW(t), pitch = PITCH(t), roll = 0;
  const sp = speedAt(t), amp = clamp(sp / 1.25), ph = distAt(t) / STRIDE * Math.PI, fear = FEAR(t);
  const hold = 1 - env(t, T.hush[0] - .1, T.hush[1] + .05, .08, .1);   // respiração presa: tudo congela
  let y = 1.56 + CAMH(t);
  y += .03 * amp * (Math.abs(Math.sin(ph)) - .6);
  const sway = .017 * amp * Math.sin(ph);
  const br = Math.sin(t * Math.PI * 2 * .27);
  const zoomK = 64 / FOV(t);   // tremor ampliado pelo zoom, mas contido
  const tk = 1 / zoomK;
  pitch += (nz(t, 1.1, 1) * .014 + nz(t, 3.7, 2) * .004 * (1 + 2 * fear) + nz(t, 9.5, 3) * .002 * fear + br * .005) * hold * tk;
  yaw += (nz(t, .9, 4) * .016 + nz(t, 3.3, 5) * .004 * (1 + 2 * fear) + .01 * amp * Math.sin(ph)) * hold * tk;
  roll = (nz(t, .6, 6) * .03 + .012 * amp * Math.sin(ph) + nz(t, 7, 7) * .003 * fear) * hold + .01;
  y += br * .005 * hold;
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  return { x: x + rx * sway * hold, y, z: z + rz * sway * hold, yaw, pitch, roll, amp, ph };
}

// —— Telas ——
const scr = Object.fromEntries(['moldes', 'simple', 'cinema', 'thumb', 'title', 'desc'].map(k => [k, props.screens.find(s => s.kind === k)]));
const bank = props.screens.filter(s => s.kind === 'bank');
const upd = s => { s.C.t.needsUpdate = true; };
function drawScreens(t) {
  if (t < 15) bank.forEach((s, i) => { SC.drawStyle(s.C.x, 256, 192, SC.BANK[i], t + i * 1.7, i + 1); upd(s); });
  if (t > 9.5 && t < 14.8) { const sel = ss(seg(t, T.selo - .05, T.selo + .3)); SC.drawRecOverlay(props.rec.ov.x, 384, 288, t, sel); props.rec.ov.t.needsUpdate = true; }
  if (t > 10 && t < 20.8) { SC.drawMoldes(scr.moldes.C.x, 384, 512, t, T); upd(scr.moldes); }
  if (t < 24) { SC.drawSimple(scr.simple.C.x, 256, 192, Math.max(t, 18.9)); upd(scr.simple); }
  if (t < 25) { SC.drawCinemaBig(scr.cinema.C.x, 640, 360, t); upd(scr.cinema); }
  if (t > 43) {
    ['thumb', 'title', 'desc'].forEach((k, i) => {
      const s = scr[k], x = s.C.x, t0 = T.on[i], st = ss(seg(t, T.stamp + i * .08, T.stamp + i * .08 + .25));
      const off = t < t0 || (t > nearDie && t < T.restrike);
      s.m.uniforms.on.value = off ? 0 : 1;
      if (off) return;
      if (t >= T.restrike) { SC.drawStyle(x, 320, 240, ['pixel', 'recorte', 'cinema'][i], t * 1.3 + i, i + 3); SC.crtOn(x, 320, 240, (t - T.restrike) / .35); }
      else { [SC.drawThumb, SC.drawTitle, SC.drawDesc][i](x, 320, 240, t, t0, st); SC.crtOn(x, 320, 240, (t - t0) / .35); }
      upd(s);
    });
  }
}
const nearDie = Math.min(...LIGHTS.filter(L => Math.hypot(L.x - P.cart.x, L.z - P.cart.z) < 2.6).map(L => L.td)) + .05;

// —— Mural: risco da regra 4, bilhete, REV. 2, folhas que se multiplicam ——
function updateMural(t) {
  const M = props.mural, after = t >= T.tear[0] + .27;
  const k = after ? 0 : ss(seg(t, T.strike[0], T.strike[1]));
  const key = (after ? 'B' : 'A') + Math.round(k * 40);
  if (key !== M.lastKey) {
    M.lastKey = key; const x = M.S.x, b = after ? M.base2 : M.base1;
    x.drawImage(b, 0, 0);
    if (!after && k > 0) {
      const [y0, w] = b.ruleY[3], x0 = b.M + 66, x1 = x0 + (w + 22) * k, yy = y0 - b.fs * .34;
      x.strokeStyle = 'rgba(25,24,30,.92)'; x.lineWidth = 14; x.lineCap = 'round';
      x.beginPath(); x.moveTo(x0, yy + 4); for (let s = 0; s <= 20; s++) { const xx = lerp(x0, x1, s / 20); x.lineTo(xx, yy + Math.sin(s * 1.7) * 3 - s * .3); } x.stroke();
    }
    M.S.t.needsUpdate = true;
  }
  M.postit.visible = t >= T.flick[0] + .05 && !after;
  const st = after ? (t >= T.flick[1] + .05 ? 2 : 1) : 0;
  M.extra.forEach((arr, s) => arr.forEach(m => { m.visible = s <= st; }));
}
// —— Placa: SAÍDA → CHAME NA DM ——
function updateSign(t) {
  const S = props.sign, mode = t >= T.signFlip ? 'dm' : 'saida';
  if (mode !== S.mode) { S.mode = mode; NT.drawSign(S.C.c, mode, 'down'); S.C.t.needsUpdate = true; }
  const flipFl = t > T.signFlip - .12 && t < T.signFlip + .1 ? (hash(Math.floor(t * 40)) < .5 ? .15 : 1) : 1;
  S.m.uniforms.emit.value = 7 * flipFl * (.96 + .04 * Math.sin(t * 90));
  U.uExitI.value = .3 * flipFl;
}

// —— Quadro ——
function render(t) {
  const tv = Math.min(t, T.recOff + .02);
  const cp = camPose(tv);
  camera.position.set(cp.x, cp.y, cp.z); camera.rotation.set(cp.pitch, cp.yaw, cp.roll);
  camera.fov = FOV(tv); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const g = gLight(tv);
  updateLights(tv, g, lightExtra);
  U.uFogG.value = .3 + .7 * lightLevel(tv);
  scene.background.copy(U.uFogCol.value).multiplyScalar(U.uFogG.value * .15);
  updateSign(tv); updateMural(tv); drawScreens(tv);
  // monitor da recursão
  const rm = props.rec.m.uniforms;
  if (tv > T.rec[0] && tv < T.rec[1]) {
    rm.useRT.value = 0; rm.map.value = blank;
    renderer.setRenderTarget(rtA); renderer.clear(); renderer.render(scene, camera);
    rm.useRT.value = 1; rm.map.value = rtA.texture;
    renderer.setRenderTarget(rtB); renderer.clear(); renderer.render(scene, camera);
    rm.map.value = rtB.texture; renderer.setRenderTarget(null);
  } else { rm.useRT.value = 0; rm.map.value = blank; }
  post.dof.focus = FOCUS(tv); post.dof.aper = APER(tv);
  // VHS
  const u = vhs.uniforms, dm = darkMem(tv), f = Math.floor(t * 30);
  u.frame.value = f;
  const awb = ss(seg(t, 0.1, 1.9));
  u.tint.value = [lerp(.8, 1.0, awb), lerp(.93, 1.0, awb), lerp(1.4, .95, awb) * (1 + .04 * Math.sin(t * .31))];
  u.expo.value = (1 + .35 * dm) * (0.97 + .03 * Math.sin(t * .47));
  u.gain.value = .03 + .09 * dm + .02 * seg(64 - FOV(tv), 0, 45) + .01 * FEAR(tv);
  let track = 0, roll = 0;
  if (t < .5) { const k = 1 - seg(t, 0, .5); track = k; roll = k * k * .35; }
  track = Math.max(track, env(t, T.tear[0], T.tear[1], .06, .2));
  if (t > T.tear[0] && t < T.tear[1]) roll = (hash(Math.floor(t * 30) * .7) - .5) * .1 * (1 - seg(t, T.tear[1] - .2, T.tear[1]));
  if (t > T.recOff) track = Math.max(track, seg(t, T.recOff, T.recOff + .15));
  u.track.value = track; u.roll.value = roll;
  u.off.value = t > T.recOff + .25 ? 1 : 0;
  const rec = t < T.recOff;
  drawOSD(osdCv, {
    hide: t < .2 || t > T.recOff + .25, t, rec,
    clock: clock(t), date: DATE, bat: battery(t), batBlink: battery(t) <= 1,
    title: t >= T.title[0] && t < T.title[1] ? ['FITA 01', 'EDITADO POR SHARINGAN'] : null, titleS: [8, 4], titleY: .27,
    titleN: Math.floor((t - T.title[0]) * 14),
  });
  osdTex.needsUpdate = true;
  U.uTime.value = t;
  post.composer.render();
  ox.clearRect(0, 0, W, H);
  if (!NOSUB) drawCaps(ox, t);
}

// —— Eventos (som) → events.json ——
const EV = [];
{ let last = 0; for (let t = 0; t < T.recOff; t += 1 / 120) { const n = Math.floor(distAt(t) / STRIDE); if (n > last) { last = n; EV.push({ t, type: 'step', v: clamp(speedAt(t) / 1.2, .35, 1.1) }); } } }
EV.push({ t: 0, type: 'recOn' }, { t: T.recOff, type: 'recOff' });
EV.push({ t: T.tear[0], type: 'tear', d: T.tear[1] - T.tear[0] }, { t: T.hush[0], type: 'hush', d: T.hush[1] - T.hush[0] });
for (const [a, b] of [T.zoom, T.unzoom, T.signZoom, [54.5, 56.4]]) EV.push({ t: a, type: 'zoom', d: b - a });
for (const a of [0.6, 6.4, 10.9, 14.3, 19.6, 20.9, 21.4, 22.1, 22.7, 26.6, 27.4, 52.0, 52.4, 52.75, 55.2, 55.9, 56.6, 57.62]) EV.push({ t: a, type: 'af' });
T.flick.forEach(f => EV.push({ t: f, type: 'flick' }));
EV.push({ t: T.flick[1] + .1, type: 'paper', v: 1 }, { t: T.tear[1] - .05, type: 'paper', v: .5 }, { t: T.flick[0] + .1, type: 'paper', v: .35 });
EV.push({ t: T.strike[0], type: 'strike', d: T.strike[1] - T.strike[0] });
EV.push({ t: T.moldesTab, type: 'click' }, { t: T.save, type: 'click' });
{ const n = SC.PEDIDO.length; for (let k = 0; k < n; k++) if (SC.PEDIDO[k] !== ' ' || k % 3 === 0) EV.push({ t: T.typing[0] + (T.typing[1] - T.typing[0]) * k / n, type: 'key', v: SC.PEDIDO[k] === ' ' ? 1.3 : .7 + hash(k) * .5 }); }
T.on.forEach((t, i) => EV.push({ t, type: 'crt', v: 1 - i * .1 }));
EV.push({ t: T.restrike, type: 'crt', v: 1 }, { t: T.selo, type: 'stamp', v: .5 });
[0, 1, 2].forEach(i => EV.push({ t: T.stamp + i * .08, type: 'stamp', v: 1 }));
EV.push({ t: T.signFlip, type: 'signflip' });
LIGHTS.filter(L => L.kind !== 'dead' && Math.hypot(L.x - STOP[0], L.z - STOP[1]) < 16).forEach(L => EV.push({ t: L.td, type: 'die', v: 1 - Math.hypot(L.x - STOP[0], L.z - STOP[1]) / 16 }));
EV.push({ t: T.restrike, type: 'restrike' });
for (const [t, v] of [[5.6, .7], [10.7, .6], [13.3, .8], [14.5, .7], [18.9, .8], [23.0, .6], [24.0, .7], [38.0, .6], [43.2, .9], [44.2, .7], [47.0, .6], [51.0, .7]]) EV.push({ t, type: 'rustle', v });
{ const v = []; for (let t = 0; t < DUR; t += .01) v.push(+lightLevel(Math.min(t, T.recOff)).toFixed(3)); EV.push({ t: 0, type: 'gcurve', dt: .01, v }); }
EV.sort((a, b) => a.t - b.t);

window.DUR = DUR; window.EV = EV; window.render = render;
window.TEXTS = t => { const c = CAPS.find(c => t >= c.t0 && t < c.t1); return c ? [{ id: 'cap' + c.t0, text: c.rows.join(' '), x0: 100, y0: 1340, x1: 980, y1: 1460 }] : []; };
window.dbg = { camera, scene, post, vhs, U, props, camPose };
render(0);
window.READY = true;
