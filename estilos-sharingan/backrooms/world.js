// Espaço: rota feita à mão (corredor A + transversal B/C) dentro de escritórios gerados; luz de milhares de painéis numa textura de dados.
// Técnica de iluminação/neblina adaptada do motor do estilo; layout, objetos e telas são deste filme.
import * as THREE from 'three';
import { mulberry, hash } from '/core/lib.js';
import * as TX from './tex.js';
import { P, ZC } from './story.js';
import * as NT from './notices.js';

export const H = 2.7;
export const LX = 2.4, LZ = 2.4;
export const LOX = 0.1, LOZ = 0.6;
const WT = 0.16;
const LN = 128, LOFF = 64;

export const WALLS = [];
const wx = (z, x0, x1) => WALLS.push({ a: 'x', c: z, s0: Math.min(x0, x1), s1: Math.max(x0, x1) });
const wz = (x, z0, z1) => WALLS.push({ a: 'z', c: x, s0: Math.min(z0, z1), s1: Math.max(z0, z1) });
const AW = -1.6, AE = 1.8, ZN = ZC - 1.3, ZS = ZC + 1.3, BX = P.mural.x, CX = P.sign.x;
[[3.2, -2.4], [-4.6, ZS], [ZN, -26], [-28.5, -34], [-38.5, -48], [-50.5, -80]].forEach(([a, b]) => wz(AW, a, b));
[[3.2, -1.0], [-3.4, ZS], [ZN, -24], [-26.4, -33], [-38.5, -45], [-47.5, -80]].forEach(([a, b]) => wz(AE, a, b));
wx(3.2, AW, AE);
wx(ZS, BX, AW); wx(ZN, BX, AW); wz(BX, ZS, ZN);                       // corredor B (mural no fundo)
wx(ZS, AE, 4.2); wx(ZS, 5.8, CX); wx(ZN, AE, 7.6); wx(ZN, 9.2, CX); wz(CX, ZS, ZN);   // corredor C (placa verde no fundo)
const KEEP = [
  [AW - 0.3, -85, AE + 0.3, 3.5],
  [BX - 0.3, ZN - 0.3, AW, ZS + 0.3],
  [AE, ZN - 0.3, CX + 0.3, ZS + 0.3],
];
const inKeep = (x0, z0, x1, z1, m = 0.25) => KEEP.some(([a, b, c, d]) => x1 > a - m && x0 < c + m && z1 > b - m && z0 < d + m);
{
  const R = mulberry(4321);
  const GX = x => 2.4 * x + 1.3, GZ = z => 2.4 * z + 1.8;
  for (let i = -16; i <= 16; i++) for (let j = -36; j <= 2; j++) {
    const x = GX(i), z = GZ(j);
    if (R() < 0.22 && !inKeep(x, z - WT, x + 2.4, z + WT)) wx(z, x, x + 2.4);
    if (R() < 0.22 && !inKeep(x - WT, z, x + WT, z + 2.4)) wz(x, z, z + 2.4);
  }
}
export const PILLARS = [];
{
  const R = mulberry(78);
  for (let i = -16; i <= 16; i++) for (let j = -36; j <= 2; j++) {
    const x = 2.4 * i + 1.3, z = 2.4 * j + 1.8;
    if (R() < 0.07 && !inKeep(x - .3, z - .3, x + .3, z + .3, .5)) PILLARS.push([x, z]);
  }
  PILLARS.push([-0.95, -44.4]);
}

export const lightData = new Float32Array(LN * LN * 4);
export const lightTex = new THREE.DataTexture(lightData, LN, LN, THREE.RGBAFormat, THREE.FloatType);
lightTex.magFilter = lightTex.minFilter = THREE.NearestFilter;
export const LIGHTS = [];
const wallHitsRect = (x0, z0, x1, z1) => WALLS.some(w => w.a === 'x'
  ? (w.c + WT / 2 > z0 && w.c - WT / 2 < z1 && w.s1 > x0 && w.s0 < x1)
  : (w.c + WT / 2 > x0 && w.c - WT / 2 < x1 && w.s1 > z0 && w.s0 < z1));
{
  const R = mulberry(991);
  for (let i = -LOFF; i < LOFF; i++) for (let j = -LOFF; j < LOFF; j++) {
    const x = LX * i + LOX, z = LZ * j + LOZ;
    if (Math.abs(x) > 50 || z > 12 || z < -110) continue;
    if (wallHitsRect(x - .32, z - .62, x + .32, z + .62)) continue;
    const r = R(), warm = (R() - .5) * 0.16, green = R() * 0.07;
    let kind = r < 0.035 ? 'dead' : r < 0.06 ? 'flicker' : 'ok';
    const onRoute = (Math.abs(x - LOX) < .5 && z > -40 && z < 4) || (Math.abs(z - ZC) < .5 && x > BX && x < CX);
    if (onRoute && kind !== 'ok') kind = 'ok';
    if (Math.abs(x - LOX) < 5 && z < -52) kind = R() < .5 ? 'dead' : 'dim';   // o fundo do corredor A se apaga na neblina
    const base = kind === 'dead' ? 0 : kind === 'dim' ? 0.12 + R() * 0.1 : 0.85 + R() * 0.3;
    LIGHTS.push({ i, j, x, z, base, col: [1 + warm, 1 + green, 0.84 - warm * 0.6], kind, ph: R() * 100 });
  }
}
export function updateLights(t, g = 1, extra = null) {
  lightData.fill(0);
  for (const L of LIGHTS) {
    let k = L.base;
    if (L.kind === 'flicker') {
      const s = Math.floor(t * 24 + L.ph), h1 = hash(s * 1.7 + L.ph), h2 = hash(Math.floor(t * 1.3 + L.ph));
      k *= h2 < 0.35 ? (h1 < 0.5 ? 0.15 : 0.9) : 1.0;
    }
    if (extra) k *= extra(L, t);
    const o = ((L.j + LOFF) * LN + (L.i + LOFF)) * 4;
    lightData[o] = L.col[0] * k * g; lightData[o + 1] = L.col[1] * k * g; lightData[o + 2] = L.col[2] * k * g; lightData[o + 3] = 1;
  }
  lightTex.needsUpdate = true;
}

export const U = {
  uLights: { value: lightTex }, uAmb: { value: 0.16 }, uI: { value: 2.2 },
  uExitPos: { value: new THREE.Vector3(CX - 0.35, P.sign.y - 0.05, ZC) }, uExitI: { value: 0.0 },
  uFogCol: { value: new THREE.Color(0.19, 0.16, 0.075) }, uFogD: { value: 0.03 }, uFogG: { value: 1 },
  uTime: { value: 0 },
};
const VS = `
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w; }`;
const COMMON = `
uniform sampler2D uLights; uniform float uAmb, uI, uExitI, uFogD, uFogG, uTime; uniform vec3 uExitPos, uFogCol;
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int k = 0; k < 5; k++){ s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
// Light-grid lighting: the 5×5 surrounding lights (each approximated as a downward-facing area light), plus a "bounce light" that follows the local brightness
void lightAt(vec3 P, vec3 N, vec3 V, float shin, out vec3 dif, out vec3 spc, out vec3 amb){
  dif = vec3(0); spc = vec3(0); amb = vec3(0);
  float gi = floor((P.x - ${LOX.toFixed(2)}) / ${LX.toFixed(2)} + .5), gj = floor((P.z - ${LOZ.toFixed(2)}) / ${LZ.toFixed(2)} + .5);
  for (int di = -2; di <= 2; di++) for (int dj = -2; dj <= 2; dj++) {
    float i = gi + float(di), j = gj + float(dj);
    vec4 L = texture2D(uLights, (vec2(i, j) + ${LOFF}.5) / ${LN}.);
    if (L.a < .5) continue;
    vec3 lp = vec3(i * ${LX.toFixed(2)} + ${LOX.toFixed(2)}, ${(H - 0.02).toFixed(2)}, j * ${LZ.toFixed(2)} + ${LOZ.toFixed(2)});
    vec3 d = lp - P; float d2 = dot(d, d); vec3 l = d * inversesqrt(d2);
    float emit = .3 + .7 * max(l.y, 0.);
    float ndl = max(dot(N, l), 0.);
    dif += L.rgb * ndl * emit / (d2 + .3);
    if (shin > 0.) { vec3 hv = normalize(l + V); spc += L.rgb * pow(max(dot(N, hv), 0.), shin) * emit / (d2 + .3); }
    vec2 dh = d.xz; amb += L.rgb / (dot(dh, dh) + 3.);
  }
  dif *= uI; spc *= uI; amb *= uAmb;
  // Red light from the exit sign
  if (uExitI > 0.) { vec3 d = uExitPos - P; float d2 = dot(d, d); vec3 l = d * inversesqrt(d2);
    dif += vec3(.12, 1., .35) * uExitI * (max(dot(N, l), 0.) * .9 + .04) / (d2 + .15); }
}
vec3 fog(vec3 c, vec3 P){ float d = length(P - cameraPosition); float f = 1. - exp(-d * uFogD); return mix(c, uFogCol * uFogG, f); }
// Fog colour follows the local brightness: where the lights are dead the fog is dark too (only then is the silhouette "a hole in the light")
vec3 fogA(vec3 c, vec3 P, vec3 a){ float d = length(P - cameraPosition); float f = 1. - exp(-d * uFogD);
  float k = clamp(dot(a, vec3(.333)) / (.2 * uAmb / .16), .15, 1.25); return mix(c, uFogCol * uFogG * k, f); }
`;
function mat(frag, extraU = {}, defs = {}) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...extraU }, vertexShader: VS, fragmentShader: COMMON + frag, defines: defs });
}

// Walls: wallpaper (world-space UVs chosen by normal) + fading differences between widths + water stains + skirting board
const WALL_FS = `
uniform sampler2D map;
void main(){
  vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  float u = abs(N.x) > .5 ? vW.z * sign(N.x) : -vW.x * sign(N.z);
  float roll = floor(u / .53);
  vec3 alb = texture2D(map, vec2(u / .53, vW.y / .53)).rgb;
  alb *= .92 + .12 * h21(vec2(roll, 3.1));                       // each wallpaper width fades by a different amount
  float st = fbm(vec2(u * .9, vW.y * 1.4) + 5.);               // large stains
  alb *= mix(vec3(1.), vec3(.82, .74, .55), smoothstep(.55, .78, st) * .8);
  float wmask = smoothstep(.45, .65, fbm(vec2(u * .23, 7.)));   // only some wall sections have water stains
  float wet = (fbm(vec2(u * .8, 3.)) * .5 + .05) * wmask;       // water stains at the foot of the wall (tide marks at varying heights)
  float tide = smoothstep(wet + .05, wet - .06, vW.y) * wmask;
  alb *= mix(vec3(1.), vec3(.74, .63, .42), tide * .55);
  alb *= 1. - .2 * smoothstep(.04, 0., abs(vW.y - wet)) * step(.15, wet);   // dark edge of the tide mark
  alb *= mix(vec3(1.), vec3(.86, .8, .62), smoothstep(${(H - 0.35).toFixed(2)}, ${H.toFixed(2)}, vW.y) * .6); // nicotine yellow below the ceiling
  // Lifting seams: a thin dark line at the width edge + a little light beside it
  float sx = fract(u / .53) * .53;
  alb *= 1. - .4 * smoothstep(.008, 0., sx) * step(.3, h21(vec2(roll, 7.)));
  alb *= 1. + .12 * smoothstep(.012, .004, abs(sx - .012)) * step(.3, h21(vec2(roll, 7.)));
  // On a few widths the seam lifts in the upper half: showing the whitish paper back (a triangle) + a shadow under it
  if (h21(vec2(roll, 11.)) > .93) {
    float y0 = ${(H - 0.3).toFixed(2)} - 1.1 * h21(vec2(roll, 13.)), k = clamp((vW.y - y0) / (${H.toFixed(2)} - y0), 0., 1.);
    float wpe = .075 * k * (vW.y > y0 ? 1. : 0.);
    float tri = step(sx, wpe);
    alb = mix(alb, vec3(.8, .75, .58), tri * .9);
    alb *= 1. - .4 * smoothstep(.025, 0., sx - wpe) * step(wpe, sx) * step(.001, wpe);
  }
  // Occasional small stains (very few)
  float sp = vn(vec2(u * 3.1, vW.y * 3.1) + 40.);
  alb *= 1. - .22 * smoothstep(.86, .93, sp) * step(.6, h21(vec2(floor(u / 2.), 9.)));
  // Skirting board
  if (vW.y < .1) alb = vec3(.30, .24, .15) * (.9 + .1 * vn(vec2(u * 30., 1.)));
  vec3 d, s, a; lightAt(vW + N * .02, N, V, 0., d, s, a);
  vec3 c = alb * (d + a);
  gl_FragColor = vec4(fogA(c, vW, a), 1.);
}`;
// Carpet: pile + damp, darkened patches (darker and shinier) + dirtier near the walls
const FLOOR_FS = `
uniform sampler2D map;
void main(){
  vec3 N = vec3(0, 1, 0); vec3 V = normalize(cameraPosition - vW);
  vec3 alb = texture2D(map, vW.xz / .9).rgb;
  alb *= .9 + .2 * vn(vW.xz * 1.3);
  float damp = smoothstep(.5, .68, fbm(vW.xz * .45 + 3.));
  alb *= mix(1., .6, damp);
  alb = mix(alb, alb * vec3(.95, .9, .8), smoothstep(.6, .8, fbm(vW.xz * 1.1)) * .5);
  alb *= .88 + .24 * fbm(vW.xz * 7.);                                          // close-up pile mottling
  alb *= 1. - .16 * smoothstep(.64, .72, fbm(vW.xz * 2.3 + 11.));                 // small damp prints
  vec3 d, s, a; lightAt(vW, N, V, 22., d, s, a);
  vec3 c = alb * (d + a * .7) + s * (.012 + .09 * damp) * vec3(1., .95, .8);
  gl_FragColor = vec4(fogA(c, vW, a), 1.);
}`;
// Ceiling: mineral-fibre tiles + T-bar grid + yellow-brown water stains on a few tiles
const CEIL_FS = `
uniform sampler2D map;
void main(){
  vec3 N = vec3(0, -1, 0); vec3 V = normalize(cameraPosition - vW);
  vec2 q = vec2((vW.x + .2) / 1.2, (vW.z - 1.2) / 1.2);
  vec3 alb = texture2D(map, q).rgb;
  vec2 tile = floor(vec2((vW.x + .2) / .6, (vW.z - 1.2) / 1.2));
  float hs = h21(tile);
  alb *= .95 + .08 * hs;
  vec2 f0 = fract(vec2((vW.x + .2) / .6, (vW.z - 1.2) / 1.2));
  bool inner = f0.x > .03 && f0.x < .97 && f0.y > .015 && f0.y < .985;
  float kind = h21(tile + 71.);
  bool missing = kind > .992 && inner, vent = kind > .972 && kind <= .992, yell = kind > .93 && kind <= .972;
  if (yell) alb *= mix(vec3(.93, .86, .7), vec3(.8, .68, .45), smoothstep(.2, .5, length(f0 - .5)));   // whole tile yellowed
  if (vent) { vec2 g = (f0 - .5) * vec2(1., 2.); float sq = step(max(abs(g.x), abs(g.y)), .38);          // return-air vent: square grille
    float slot = step(.5, fract(g.y * 11.)); alb = mix(alb, mix(vec3(.2, .19, .16), vec3(.78, .76, .7), slot), sq);
    alb *= 1. - .3 * sq * step(.34, max(abs(g.x), abs(g.y))); }
  if (hs > .93 && !vent && !missing) { vec2 f = fract(vec2((vW.x + .2) / .6, (vW.z - 1.2) / 1.2)) - .5; f.x *= .5;
    float r = length(f + (vec2(h21(tile + 3.), h21(tile + 5.)) - .5) * .3); float ring = smoothstep(.22, .19, r) * (.5 + .5 * smoothstep(.12, .2, r));
    alb *= mix(vec3(1.), vec3(.72, .58, .34), ring * .8); }
  vec3 d, s, a; lightAt(vW - vec3(0, .05, 0), N, V, 0., d, s, a);
  vec3 c = alb * (d * .55 + a * 1.05);
  if (missing) c = vec3(.012, .01, .008) * (1. + 2. * smoothstep(.3, .0, min(min(f0.x, 1. - f0.x), min(f0.y, 1. - f0.y) * 2.)));   // a tile missing: a black hole, with a tiny bit of light at the edge
  gl_FragColor = vec4(fogA(c, vW, a), 1.);
}`;
// Fluorescent panels: emissive area = texture brightness × each light's own colour and brightness
const TROF_FS = `
uniform sampler2D map; uniform float uEmit;
void main(){
  vec2 cell = vec2(floor((vW.x - ${LOX.toFixed(2)}) / ${LX.toFixed(2)} + .5), floor((vW.z - ${LOZ.toFixed(2)}) / ${LZ.toFixed(2)} + .5));
  vec4 L = texture2D(uLights, (cell + ${LOFF}.5) / ${LN}.);
  vec3 tx = texture2D(map, vUv).rgb;
  float glow = smoothstep(.75, .95, dot(tx, vec3(.33)));
  vec3 c = mix(tx * .25 * (L.rgb * .3 + .05), tx * L.rgb * uEmit, glow);
  gl_FragColor = vec4(fog(c, vW), 1.);
}`;
// Generic: diffuse objects with a texture or flat colour (notices, corkboard, door, sockets, shoes and trousers…)
const PAINT_FS = `
uniform sampler2D map; uniform vec3 color; uniform float useMap, shin, spec, emit;
void main(){
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(cameraPosition - vW);
  vec3 alb = color; if (useMap > .5) alb *= texture2D(map, vUv).rgb;
  vec3 d, s, a; lightAt(vW + N * .02, N, V, shin, d, s, a);
  vec3 c = alb * (d + a) + s * spec + alb * emit;
  gl_FragColor = vec4(fogA(c, vW, a), 1.);
}`;
// Silhouette: alpha test, takes almost no light (only a tiny bit), takes fog
const SIL_FS = `
uniform sampler2D map;
void main(){
  vec4 tx = texture2D(map, vUv); if (tx.a < .5) discard;
  vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  vec3 d, s, a; lightAt(vW + N * .05, N, V, 0., d, s, a);
  vec3 c = vec3(.012, .011, .009) * (d + a);
  gl_FragColor = vec4(fogA(c, vW, a), 1.);
}`;

// Tela CRT acesa: imagem emissiva (canvas ou a própria fita) + vidro que reflete a luz do teto + borda escura da curvatura
const SCREEN_FS = `
uniform sampler2D map, over; uniform float emit, on, useRT, useOver; uniform vec4 crop;
void main(){
  vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  vec2 q = vUv;
  vec3 img;
  if (useRT > .5) { img = texture2D(map, crop.xy + q * crop.zw).rgb * 1.15; }
  else img = texture2D(map, q).rgb;
  if (useOver > .5) { vec4 o = texture2D(over, q); img = mix(img, o.rgb, o.a); }
  vec2 e = abs(q - .5) * 2.; float edge = smoothstep(1., .82, max(e.x, e.y)); float corner = 1. - .35 * dot(e, e) * .5;
  vec3 c = img * emit * on * edge * corner;
  vec3 d, s, a; lightAt(vW + N * .02, N, V, 90., d, s, a);
  c += vec3(.035, .036, .034) * (d + a) + s * .06;
  gl_FragColor = vec4(fog(c, vW), 1.);
}`;
export function screenMat(map, o = {}) {
  const m = mat(SCREEN_FS, {
    map: { value: map }, over: { value: o.over || null }, emit: { value: o.emit ?? 1.7 }, on: { value: 1 },
    useRT: { value: 0 }, useOver: { value: o.over ? 1 : 0 }, crop: { value: new THREE.Vector4(0, 0, 1, 1) },
  });
  return m;
}
export function paint(o = {}) {
  return mat(PAINT_FS, {
    map: { value: o.map || null }, color: { value: new THREE.Color(o.color ?? '#ffffff') }, useMap: { value: o.map ? 1 : 0 },
    shin: { value: o.shin ?? 0 }, spec: { value: o.spec ?? 0 }, emit: { value: o.emit ?? 0 },
  });
}

function boxInto(pos, nor, uv, x0, y0, z0, x1, y1, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const ni = g.toNonIndexed();
  pos.push(...ni.attributes.position.array); nor.push(...ni.attributes.normal.array); uv.push(...ni.attributes.uv.array);
}
function merged(pos, nor, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
export function buildWorld(scene) {
  const T = { wall: TX.wallpaper(), carpet: TX.carpet(), ceil: TX.ceiling(), trof: TX.troffer() };
  const Pp = [], N = [], UV = [];
  for (const w of WALLS) {
    if (w.a === 'x') boxInto(Pp, N, UV, w.s0, 0, w.c - WT / 2, w.s1, H, w.c + WT / 2);
    else boxInto(Pp, N, UV, w.c - WT / 2, 0, w.s0, w.c + WT / 2, H, w.s1);
  }
  for (const [x, z] of PILLARS) boxInto(Pp, N, UV, x - .24, 0, z - .24, x + .24, H, z + .24);
  const walls = new THREE.Mesh(merged(Pp, N, UV), mat(WALL_FS, { map: { value: T.wall } })); scene.add(walls);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), mat(FLOOR_FS, { map: { value: T.carpet } }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -40); scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), mat(CEIL_FS, { map: { value: T.ceil } }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, -40); scene.add(ceil);
  const tp = [], tn = [], tu = [];
  for (const L of LIGHTS) {
    const x0 = L.x - .3, x1 = L.x + .3, z0 = L.z - .6, z1 = L.z + .6, y = H - .004;
    tp.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z0, x1, y, z1, x0, y, z1);
    for (let k = 0; k < 6; k++) tn.push(0, -1, 0);
    tu.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  const trofMat = mat(TROF_FS, { map: { value: T.trof }, uEmit: { value: 5.0 } });
  const trof = new THREE.Mesh(merged(tp, tn, tu), trofMat); scene.add(trof);
  return { walls, floor, ceil, trof, trofMat, T };
}

// —— Objetos ——
const beige = () => paint({ color: '#c9c1a8', shin: 30, spec: .05 });
const dark = () => paint({ color: '#2b2924', shin: 20, spec: .05 });
const metal = () => paint({ color: '#77736a', shin: 50, spec: .2 });
const lam = () => paint({ color: '#8f8470', shin: 25, spec: .04 });
function box(w, h, d, m) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); }
function canvasTex(w, h) { const c = NT.cv(w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return { c, x: c.getContext('2d'), t }; }
// Monitor CRT: grupo com a frente para +z local. sw×sh = tela (m)
function crt(sw, sh, cw, ch, o = {}) {
  const g = new THREE.Group(), bz = .05, D = o.depth ?? sw * .85;
  const body = box(sw + .09, sh + .1, bz, o.bezel || beige()); body.position.z = -bz / 2; g.add(body);
  const back = box(sw * .8, sh * .82, D - bz, o.bezel || beige()); back.position.z = -bz - (D - bz) / 2; g.add(back);
  const C = canvasTex(cw, ch);
  const m = screenMat(C.t, o);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), m); scr.position.z = .002; g.add(scr);
  const led = box(.012, .012, .004, paint({ color: '#cfc8b0', emit: .6 })); led.position.set(sw / 2 - .02, -sh / 2 - .03, .001); g.add(led);
  g.userData = { C, m, scr, sw, sh, D };
  return g;
}
function desk(scene, x, z, w, d, ry = 0, h = .74) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
  const top = box(w, .035, d, lam()); top.position.y = h; g.add(top);
  const mp = box(w - .06, .45, .02, lam()); mp.position.set(0, h - .27, -d / 2 + .04); g.add(mp);
  for (const sx of [-1, 1]) { const s = box(.03, h, d - .04, lam()); s.position.set(sx * (w / 2 - .02), h / 2, 0); g.add(s); }
  scene.add(g); return g;
}
export function buildProps(scene) {
  const out = { screens: [] };
  // 1) Parede de monitores (3×3) numa estante metálica, parede leste; telas viradas para −x
  {
    const g = new THREE.Group(); g.position.set(AE - WT / 2, 0, 0); scene.add(g);
    const zs = P.bank.z, D = .4, fx = -D - .02;
    const shelfY = P.bank.y.map(y => y - .25);
    for (const y of shelfY) { const s = box(.46, .025, 2.2, metal()); s.position.set(-.23, y, (zs[0] + zs[2]) / 2); g.add(s); }
    for (const z of [zs[0] + .4, zs[2] - .4]) for (const xx of [-.44, -.02]) { const p = box(.03, 2.05, .03, metal()); p.position.set(xx, 1.02, z); g.add(p); }
    let k = 0;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const m = crt(.4, .3, 256, 192, { depth: .36 }); m.position.set(-.40, P.bank.y[2 - r], zs[c]); m.rotation.y = -Math.PI / 2; g.add(m);
      out.screens.push({ kind: 'bank', style: k, g: m, ...m.userData }); k++;
    }
    out.bankX = AE - WT / 2 - .40;
  }
  // 2) Monitor que mostra a própria fita (recursão) numa mesinha
  {
    const t = box(.6, .03, .6, lam()); t.position.set(AE - .4, 1.06, P.rec.z); scene.add(t);
    for (const [dx, dz] of [[-.27, -.27], [-.27, .27], [.25, -.27], [.25, .27]]) { const l = box(.03, 1.06, .03, metal()); l.position.set(AE - .4 + dx, .53, P.rec.z + dz); scene.add(l); }
    const ov = canvasTex(384, 288);
    const m = crt(.4, .3, 64, 48, { depth: .38, over: ov.t, emit: 1.0 }); m.position.set(AE - .08 - .4, P.rec.y, P.rec.z); m.rotation.y = -Math.PI / 2; scene.add(m);
    out.rec = { g: m, ...m.userData, ov };
  }
  // 3) Aba Moldes: monitor em pé (página inteira) numa mesa na parede oeste
  {
    desk(scene, AW + .42, P.moldes.z, 1.3, .7, Math.PI / 2);
    const m = crt(.36, .48, 384, 512, { depth: .36, emit: .78 }); m.position.set(AW + .5, P.moldes.y, P.moldes.z); m.rotation.y = Math.PI / 2; scene.add(m);
    const st = box(.16, P.moldes.y - .29 - .76, .16, dark()); st.position.set(AW + .32, (P.moldes.y - .29 + .76) / 2, P.moldes.z); scene.add(st);
    const kb = box(.16, .02, .44, paint({ color: '#bdb59c' })); kb.position.set(AW + .78, .77, P.moldes.z); scene.add(kb);
    out.moldes = { g: m, ...m.userData }; out.screens.push({ kind: 'moldes', g: m, ...m.userData });
  }
  // 4) "Edição simples": monitor numa mesa do lado leste, virado para quem vem do sul
  {
    desk(scene, AE - .4, P.simple.z, 1.2, .7, -Math.PI / 2);
    const m = crt(.4, .3, 256, 192, { depth: .36 }); m.position.set(AE - .5, P.simple.y, P.simple.z); m.rotation.y = -1.15; scene.add(m);
    out.screens.push({ kind: 'simple', g: m, ...m.userData });
  }
  // 5) Tela de projeção pendurada no fundo do corredor A ("cinematográfica")
  {
    const c = P.cinema, g = new THREE.Group(); g.position.set(c.x, c.y, c.z); scene.add(g);
    const fr = box(c.w + .1, c.h + .1, .03, dark()); fr.position.z = -.02; g.add(fr);
    const C = canvasTex(640, 360); const m = screenMat(C.t, { emit: 1.9 });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(c.w, c.h), m); g.add(s);
    for (const sx of [-1, 1]) { const w = box(.008, H - c.y - c.h / 2, .008, dark()); w.position.set(sx * c.w * .4, c.h / 2 + (H - c.y - c.h / 2) / 2, -.02); g.add(w); }
    out.screens.push({ kind: 'cinema', g, C, m, scr: s });
  }
  // 6) Carrinho de TV com 3 monitores (miniatura / título / descrição), virado para −x
  {
    const g = new THREE.Group(); g.position.set(P.cart.x, 0, P.cart.z); g.rotation.y = -Math.PI / 2; scene.add(g);
    const shelfY = P.cart.y.map(y => y - .29);
    for (const y of shelfY) { const s = box(.8, .03, .6, metal()); s.position.set(0, y, -.2); g.add(s); }
    for (const sx of [-.38, .38]) for (const sz of [-.48, .08]) { const p = box(.03, shelfY[2] + .02, .03, metal()); p.position.set(sx, (shelfY[2] + .02) / 2, sz); g.add(p); }
    for (const sx of [-.36, .36]) for (const sz of [-.46, .06]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .03, 12), dark()); w.rotation.z = Math.PI / 2; w.position.set(sx, .04, sz); g.add(w); }
    ['thumb', 'title', 'desc'].forEach((kind, i) => {
      const m = crt(.52, .39, 320, 240, { depth: .44, emit: 1.7 }); m.position.set(0, P.cart.y[2 - i], .02); g.add(m);
      out.screens.push({ kind, g: m, ...m.userData });
    });
    const cord = box(.01, .01, 1.2, dark()); cord.position.set(.3, .01, -.9); g.add(cord);
  }
  // 7) Placas verdes: uma pendurada no cruzamento ("SAÍDA →") e a grande no fim do corredor C (vira o CTA)
  {
    const C1 = canvasTex(960, 360); NT.drawSign(C1.c, 'saida', 'right'); C1.t.needsUpdate = true;
    const g = new THREE.Group(); g.position.set(LOX, H - .3, ZC - 1.0); scene.add(g);
    g.add(box(.94, .36, .08, paint({ color: '#d9d4c4' })));
    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(.88, .33), paint({ map: C1.t, emit: 7 })); f1.position.z = .041; g.add(f1);
    for (const sx of [-.3, .3]) { const r = box(.01, .14, .01, metal()); r.position.set(sx, .25, 0); g.add(r); }
    out.hang = g;
    const C2 = canvasTex(960, 360); NT.drawSign(C2.c, 'saida', 'down'); C2.t.needsUpdate = true;
    const g2 = new THREE.Group(); g2.position.set(CX - WT / 2, P.sign.y, ZC); g2.rotation.y = -Math.PI / 2; scene.add(g2);
    const bb = box(1.24, .5, .09, paint({ color: '#d9d4c4' })); bb.position.z = .045; g2.add(bb);
    const f2m = paint({ map: C2.t, emit: 7 });
    const f2 = new THREE.Mesh(new THREE.PlaneGeometry(1.18, .44), f2m); f2.position.z = .091; g2.add(f2);
    out.sign = { C: C2, m: f2m, mode: 'saida' };
    // porta embaixo da placa
    const door = box(.05, 2.1, .92, paint({ color: '#a39a86', shin: 30, spec: .05 })); door.position.set(CX - WT / 2 - .03, 1.05, ZC); scene.add(door);
    const bar = box(.05, .04, .6, metal()); bar.position.set(CX - WT / 2 - .07, 1.0, ZC + .1); scene.add(bar);
    const fm = paint({ color: '#7d7462', shin: 20, spec: .05 });
    for (const dz of [-.49, .49]) { const j = box(.08, 2.15, .06, fm); j.position.set(CX - WT / 2 - .04, 1.075, ZC + dz); scene.add(j); }
    const hd = box(.08, .06, 1.04, fm); hd.position.set(CX - WT / 2 - .04, 2.15, ZC); scene.add(hd);
  }
  // 8) Mural de regras no fundo do corredor B (cortiça), folha principal + bilhete + folhas que vão se multiplicando
  {
    const g = new THREE.Group(); g.position.set(BX + WT / 2, 0, ZC); g.rotation.y = Math.PI / 2; scene.add(g);
    const frame = box(2.1, 1.3, .03, paint({ color: '#5a4630' })); frame.position.set(0, 1.45, .015); g.add(frame);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.2), paint({ map: TX.cork() })); board.position.set(0, 1.45, .031); g.add(board);
    const base1 = NT.muralSheet(1), base2 = NT.muralSheet(2);
    const S = canvasTex(base1.width, base1.height); S.x.drawImage(base1, 0, 0); S.t.minFilter = THREE.LinearMipmapLinearFilter; S.t.generateMipmaps = true; S.t.anisotropy = 16; S.t.needsUpdate = true;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(.42, .56), paint({ map: S.t })); sheet.position.set(0, P.mural.y, .034); g.add(sheet);
    const pins = [];
    for (const [px, py] of [[-.18, P.mural.y + .265], [.18, P.mural.y + .265]]) { const pin = new THREE.Mesh(new THREE.SphereGeometry(.009, 8, 6), paint({ color: '#3d3a33', shin: 40, spec: .3 })); pin.position.set(px, py, .04); g.add(pin); pins.push(pin); }
    const pi = new THREE.Mesh(new THREE.PlaneGeometry(.13, .13), paint({ map: NT.postit() }));
    const ry = base1.ruleY[3][0] / base1.height; pi.position.set(.2, P.mural.y + .28 - ry * .56 - .01, .037); pi.rotation.z = -.07; pi.visible = false; g.add(pi);
    // folhas menores: 10 texturas, muitas cópias; stage 0 = desde o início, 1 = depois do rasgo, 2 = depois da 2ª piscada
    const SM = Array.from({ length: 10 }, (_, k) => paint({ map: NT.smallSheet(k) }));
    const R = mulberry(555), extra = [[], [], []];
    const add = (parent, x, y, z, ry0, stage, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(.21, .297), SM[k % 10]); m.position.set(x, y, z); m.rotation.set(0, ry0, (R() - .5) * .06);
      parent.add(m); extra[stage].push(m); m.visible = stage === 0;
    };
    // no próprio mural
    [[-.62, 1.73, 0], [.64, 1.2, 0], [-.66, 1.18, 1], [.62, 1.74, 1], [-.9, 1.45, 2], [.92, 1.46, 2], [-.36, 1.86, 2], [.38, 1.04, 2]]
      .forEach(([x, y, st], i) => add(g, x, y, .036 + i * .0004, 0, st, i));
    // paredes laterais do corredor B
    let kk = 3;
    for (const [zw, ry0, dz] of [[ZN + WT / 2 + .003, 0, 1], [ZS - WT / 2 - .003, Math.PI, -1]]) {
      for (let c = 0; c < 10; c++) for (const y of [0.95, 1.35, 1.75, 2.15]) {
        const x = AW - .35 - c * .33 + (R() - .5) * .04, r = R();
        const st = (c >= 3 && c <= 7 && y > 1 && y < 2 && r < .18) ? 0 : r < .5 ? 1 : 2;
        const m = new THREE.Group(); m.position.set(x, 0, zw); scene.add(m);
        add(m, 0, y + (R() - .5) * .05, 0, ry0, st, kk++);
      }
    }
    out.mural = { S, base1, base2, sheet, postit: pi, extra, lastKey: '' };
  }
  // 9) Tomadas, pra vida
  {
    const ot = TX.outlet(), m = paint({ map: ot });
    for (const [x, z, s] of [[AW, -3.0, 1], [AE, -2.0, -1], [AW, -24, 1], [AE, -29, -1]]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(.07, .12), m); o.position.set(x + s * (WT / 2 + .003), .32, z); o.rotation.y = s * Math.PI / 2; scene.add(o); }
  }
  return out;
}
