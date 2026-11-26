"""SHARINGAN — ASCII CRT: trilha original de sintetizador analógico + foley sintetizado + narração do Narrador (ducking ~-8 dB) → out/mix.wav
Rodar com o Python do sistema (numpy, scipy, soundfile, numba). Eventos vêm de events.json (node core/render/events.mjs exporta window.EV)."""
import json, os, subprocess, numpy as np, soundfile as sf
from numba import njit
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
D = os.path.dirname(os.path.abspath(__file__))
SR = 48000
rng = np.random.default_rng(11)
E = json.load(open(os.path.join(D, 'events.json'), encoding='utf-8'))
DUR = E['dur']; N = int(DUR * SR)
tt = np.arange(N) / SR
def T(d): return np.arange(int(round(d * SR))) / SR
def nz(d): return rng.standard_normal(int(round(d * SR)))
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
bus = {k: np.zeros((N, 2)) for k in ['sfx', 'bed', 'vo', 'music']}
def add(name, x, at, g=1.0, pan=0.0):
    i = int(round(at * SR))
    if i >= N or len(x) == 0: return
    if i < 0: x = x[-i:]; i = 0
    x = x[:N - i] * g
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    if x.ndim == 1:
        bus[name][i:i + len(x), 0] += x * l * 1.414; bus[name][i:i + len(x), 1] += x * r * 1.414
    else:
        bus[name][i:i + len(x)] += x

# ======================= Foley =======================
def key(v=1.0, kind='key'):
    """tecla buckling-spring: clique de plástico + ping da mola + 'thock' da tecla voltando"""
    d = .09; t = T(d); p = rng.uniform(.93, 1.08)
    clickn = hp(nz(d), 2200) * np.exp(-t / .0028)
    ping = np.sin(2 * np.pi * 3400 * p * t) * np.exp(-t / .03) * .22 + np.sin(2 * np.pi * 5230 * p * t) * np.exp(-t / .015) * .1
    thock = bp(nz(d), 260 * p, 900 * p) * np.exp(-np.maximum(0, t - .012) / .012) * (t > .01) * 1.3
    if kind == 'space': thock = lp(thock * 1.6, 500); ping *= .4
    if kind == 'enter': thock *= 2.2
    if kind == 'bs': ping *= .6; clickn *= .7
    return (clickn * .8 + ping + thock) * v
def tick(v=1.0, f=1850):
    d = .03; t = T(d)
    return (bp(nz(d), 1200, 4200) * np.exp(-t / .004) + np.sin(2 * np.pi * f * t) * np.exp(-t / .008) * .3) * v
def mach(v=1.0):          # saída da máquina: tique seco e agudo, bem leve
    d = .02; t = T(d)
    return (hp(nz(d), 3000) * np.exp(-t / .0018) + np.sin(2 * np.pi * 2600 * t) * np.exp(-t / .004) * .25) * v
def relay(v=1.0):
    d = .12; t = T(d)
    return (hp(nz(d), 1500) * np.exp(-t / .004) * .8 + bp(nz(d), 80, 400) * np.exp(-t / .03) * 1.4 +
            hp(nz(d), 1500) * np.exp(-np.maximum(0, t - .035) / .003) * (t > .035) * .4) * v
def degauss(v=1.0):
    d = 1.3; t = T(d); wob = 1 + .04 * np.sin(2 * np.pi * 7 * t)
    hum = sum(np.sin(2 * np.pi * 60 * h * t * wob) / h for h in (1, 2, 3, 5)) * np.exp(-t / .35)
    th = lp(nz(d), 120) * np.exp(-t / .08) * 3
    return (np.tanh(hum * 1.5) * .6 + th) * v
def chirp(v=1.0):
    d = .05; t = T(d); f = rng.choice([1200, 1500, 1800, 2200])
    return np.sign(np.sin(2 * np.pi * f * t)) * np.exp(-t / .015) * .25 * v
def ratchet(v=1.0):
    d = .02; t = T(d); return hp(nz(d), 2500) * np.exp(-t / .002) * v
def beep(f=466, d=.16, v=1.0):
    t = T(d); x = np.sign(np.sin(2 * np.pi * f * t)) * .5 + np.sin(2 * np.pi * f * 2 * t) * .15
    e = np.minimum(1, t / .004) * np.minimum(1, (d - t) / .01)
    return lp(np.tanh(x * 1.6), 3500) * e * v
def bel(v=1.0):
    d = .9; t = T(d)
    return (np.sin(2 * np.pi * 1000 * t) + .3 * np.sin(2 * np.pi * 2000 * t)) * np.exp(-t / .22) * np.minimum(1, t / .003) * v
def swell(d, v=1.0, down=False):
    t = T(d); e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
    f = np.linspace(180, 1500, len(t)) if not down else np.linspace(1500, 180, len(t))
    return (lp(nz(d), 900) * e * .6 + np.sin(2 * np.pi * np.cumsum(f) / SR) * e * .06) * v
def scan(d, v=1.0):       # varredura do feixe desenhando a imagem: ruído em banda com tiques de linha
    t = T(d); e = np.minimum(1, t / .02) * np.minimum(1, (d - t) / .05)
    lines = (np.sin(2 * np.pi * 42 * t) > .6).astype(float)
    return (bp(nz(d), 2500, 7000) * .25 * (.4 + .6 * lines) + np.sin(2 * np.pi * np.cumsum(np.linspace(800, 1600, len(t))) / SR) * .04) * e * v
def clack(v=1.0):         # claquete: estalo seco de madeira + corpo
    d = .25; t = T(d)
    return (bp(nz(d), 900, 6000) * np.exp(-t / .006) * 1.4 + bp(nz(d), 150, 700) * np.exp(-t / .04) * .9) * v
def restyle(v=1.0):       # redesenho duro: blip quadrado + relé
    d = .09; t = T(d); f = rng.choice([660, 880, 990, 1320])
    return (np.sign(np.sin(2 * np.pi * f * t)) * np.exp(-t / .03) * .3 + hp(nz(d), 2000) * np.exp(-t / .003) * .5) * v
def gated_hit(v=1.0):     # batida com reverb gated (anos 80)
    d = .42; t = T(d)
    body = np.sin(2 * np.pi * (90 + 70 * np.exp(-t / .03)) * t) * np.exp(-t / .09)
    nzt = bp(nz(d), 400, 5000) * (np.exp(-t / .02) + .35 * (t < .3)) * np.minimum(1, (d - t) / .04)
    return (body * .8 + nzt * .5) * v
def node(v=1.0):
    d = .14; t = T(d); return np.sign(np.sin(2 * np.pi * 523.25 * t)) * np.exp(-t / .05) * .25 * v
def okbeep(v=1.0):
    d = .2; t = T(d); f = np.where(t < .08, 1046.5, 1568)
    return np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.minimum(1, (d - t) / .02) * .22 * v
def clear(v=1.0):
    d = .25; t = T(d); return (hp(nz(d), 1800) * np.exp(-t / .002) * .6 + lp(nz(d), 1500) * np.exp(-t / .05) * .25) * v
def landtick(n, v=1.0):
    d = .02; t = T(d); x = np.zeros_like(t)
    for _ in range(min(n, 6)):
        f = rng.uniform(2200, 6000); o = rng.uniform(0, .008)
        x += np.sin(2 * np.pi * f * t) * np.exp(-np.maximum(0, t - o) / .003) * (t >= o)
    return x * v * min(1.8, np.sqrt(n) / 4)

for e in E['ev']:
    t, ty = e['t'], e['type']; pan = rng.uniform(-.25, .25)
    if ty in ('key', 'space', 'enter', 'bs'): add('sfx', key(1.0, ty), t, .55 if ty != 'enter' else .7, pan)
    elif ty == 'remote': add('sfx', tick(1.0, rng.choice([1700, 1850, 2000])), t, .3, .2)
    elif ty == 'mach': add('sfx', mach(), t, .22, pan * .5)
    elif ty == 'relay': add('sfx', relay(), t, .8)
    elif ty == 'degauss': add('sfx', degauss(), t, .6)
    elif ty == 'bootline': add('sfx', chirp(), t, .45, pan)
    elif ty == 'ratchet': add('sfx', ratchet(), t, .25, .3)
    elif ty == 'scrolltick': add('sfx', tick(.6, 2400), t, .16, rng.uniform(-.3, .3))
    elif ty == 'clunk': add('sfx', relay(), t, .45)
    elif ty == 'err': add('sfx', beep(466), t, .38)
    elif ty == 'err2': add('sfx', beep(233, .38), t, .4)
    elif ty == 'bel': add('sfx', bel(), t, .28)
    elif ty == 'zoomIn': add('sfx', swell(e['d'] + .3), t - .05, .3)
    elif ty == 'zoomOut': add('sfx', swell(e['d'] + .3, down=True), t - .05, .28)
    elif ty == 'swellUp': add('sfx', swell(e['d'] + .2), t - .35, .22)
    elif ty == 'scan': add('sfx', scan(e['d'] + .05), t, .5)
    elif ty == 'clack': add('sfx', clack(), t, .7)
    elif ty == 'restyle': add('sfx', restyle(), t, .45, pan)
    elif ty == 'hit': add('sfx', gated_hit(), t, .5)
    elif ty == 'node': add('sfx', node(), t, .35, pan)
    elif ty == 'ok': add('sfx', okbeep(), t, .35)
    elif ty == 'clear': add('sfx', clear(), t, .35)
    elif ty == 'land': add('sfx', landtick(e['n']), t, .1, rng.uniform(-.5, .5))

# ---------- room tone: ventoinha + 120 Hz + whine do flyback (bem baixo) ----------
fan = lp(rng.standard_normal(N), 700) * .045 + lp(rng.standard_normal(N), 180) * .05 + np.sin(2 * np.pi * 120 * tt) * .005
fan *= np.clip((tt - .05) / 1.0, 0, 1) ** 1.5
whine = np.sin(2 * np.pi * np.cumsum(15734 - 1800 * np.exp(-np.maximum(0, tt - .1) / .25)) / SR) * .0018 * (tt > .1)
bus['bed'][:, 0] += fan + whine; bus['bed'][:, 1] += fan * .97 + whine

# ======================= Trilha: sintetizador analógico (PolyBLEP + ladder 4 polos + wow de fita) =======================
@njit(cache=True)
def blep_saw(freq, sr):
    out = np.zeros(len(freq)); ph = 0.0
    for i in range(len(freq)):
        dt = freq[i] / sr; ph += dt
        if ph >= 1.0: ph -= 1.0
        y = 2.0 * ph - 1.0
        if ph < dt: x = ph / dt; y -= x + x - x * x - 1.0
        elif ph > 1.0 - dt: x = (ph - 1.0) / dt; y -= x * x + x + x + 1.0
        out[i] = y
    return out
@njit(cache=True)
def blep_sq(freq, sr, pw):
    out = np.zeros(len(freq)); ph = 0.0
    for i in range(len(freq)):
        dt = freq[i] / sr; ph += dt
        if ph >= 1.0: ph -= 1.0
        y = 1.0 if ph < pw else -1.0
        if ph < dt: x = ph / dt; y += x + x - x * x - 1.0
        elif ph > 1.0 - dt: x = (ph - 1.0) / dt; y += x * x + x + x + 1.0
        p2 = ph - pw
        if p2 < 0: p2 += 1.0
        if p2 < dt: x = p2 / dt; y -= x + x - x * x - 1.0
        elif p2 > 1.0 - dt: x = (p2 - 1.0) / dt; y -= x * x + x + x + 1.0
        out[i] = y
    return out
@njit(cache=True)
def ladder(x, cut, res, sr):
    y = np.zeros(len(x)); s1 = s2 = s3 = s4 = 0.0
    for i in range(len(x)):
        g = 1.0 - np.exp(-2.0 * np.pi * min(cut[i], sr * .45) / sr)
        u = np.tanh(x[i] - res * 4.0 * s4)
        s1 += g * (u - s1); s2 += g * (s1 - s2); s3 += g * (s2 - s3); s4 += g * (s3 - s4)
        y[i] = s4
    return y
def midi(n): return 440.0 * 2 ** ((n - 69) / 12)
def env(points):   # envelope por partes lineares [(t, v), ...]
    p = np.array(points); return np.interp(tt, p[:, 0], p[:, 1])
wow = 2 ** ((3 * np.sin(2 * np.pi * .43 * tt) + 1.5 * np.sin(2 * np.pi * .11 * tt + 1)) / 1200)   # ± alguns cents
BPM = 110; BEAT = 60 / BPM; BAR = 4 * BEAT; S16 = BEAT / 4; G0 = 5.5
CH = [(57, 'm'), (53, 'M'), (50, 'm'), (52, 'M')]            # Lá menor · Fá · Ré menor · Mi (dominante)
def bar_of(t): return int(np.floor((t - G0) / BAR)) % 4 if t >= G0 else 0
# drone grave
drone_f = np.full(N, midi(33)) * wow
drone = blep_saw(drone_f, SR) * .5 + blep_saw(drone_f * 1.498, SR) * .25 + blep_saw(drone_f * .5 * 1.003, SR) * .4
drone = ladder(drone, 240 + 140 * (.5 + .5 * np.sin(2 * np.pi * .07 * tt)), .25, SR)
drone *= env([(0, 0), (.4, 0), (2.0, .8), (54.0, .8), (55.0, .45), (57.2, .45), (57.3, 0), (60, 0)])
# sequenciador de 16 avos (baixo quadrado filtrado), cresce com as imagens
seq_f = np.zeros(N); seq_g = np.zeros(N); seq_c = np.zeros(N)
PAT = [0, 12, 7, 12, 3, 12, 7, 15]
n16 = int((DUR - G0) / S16) + 1
for k in range(n16):
    t0 = G0 + k * S16; i0 = int(t0 * SR); i1 = min(N, int((t0 + S16) * SR))
    if i0 >= N: break
    root, q = CH[int(np.floor(k / 16)) % 4]
    iv = PAT[k % 8]; iv = 4 if (iv == 3 and q == 'M') else iv; iv = 16 if (iv == 15 and q == 'M') else iv
    dense = (t0 >= 13.5) or (k % 2 == 0)          # começa em colcheias, vira semicolcheias na aba Moldes
    if not dense: continue
    seq_f[i0:i1] = midi(root - 12 + iv)
    tl = np.arange(i1 - i0) / SR
    seq_g[i0:i1] = np.exp(-tl / .11); seq_c[i0:i1] = np.exp(-tl / .05)
seq_f = np.where(seq_f > 0, seq_f, midi(45)) * wow
open_c = env([(0, 250), (5.5, 300), (18.9, 700), (23.7, 1300), (31.4, 1600), (32.2, 500), (38, 900), (43.3, 1500), (54.2, 2000), (60, 2000)])
seq = ladder(blep_sq(seq_f, SR, .5) * .6 + blep_saw(seq_f * 1.004, SR) * .4, open_c * (1 + 3.5 * seq_c), .55, SR) * seq_g
seq *= env([(0, 0), (5.4, 0), (5.6, .55), (13.4, .6), (23.6, .8), (31.4, .85), (32.2, .5), (38, .7), (43.3, .9), (54.0, .9), (54.4, 0), (60, 0)])
# arpejo agudo (saw desafinado) que "cresce" quando a imagem se forma
arp_f = np.zeros(N); arp_g = np.zeros(N)
APAT = [0, 7, 12, 15, 19, 15, 12, 7]
for k in range(n16):
    t0 = G0 + k * S16; i0 = int(t0 * SR); i1 = min(N, int((t0 + S16) * SR))
    if i0 >= N: break
    on = (6.8 <= t0 < 10.8) or (18.9 <= t0 < 23.7) or (41.5 <= t0 < 43.3) or (45.5 <= t0 < 54.2)
    if not on: continue
    root, q = CH[int(np.floor(k / 16)) % 4]
    iv = APAT[k % 8]; iv = 16 if (iv == 15 and q == 'M') else iv
    arp_f[i0:i1] = midi(root + 12 + iv); tl = np.arange(i1 - i0) / SR; arp_g[i0:i1] = np.exp(-tl / .09)
arp_f = np.where(arp_f > 0, arp_f, midi(69)) * wow
arp = blep_saw(arp_f * 1.003, SR) * .5 + blep_saw(arp_f * .997, SR) * .5
arp = ladder(arp, env([(0, 900), (18.9, 900), (23.6, 4000), (41.5, 1500), (43.3, 4500), (45.5, 2000), (54, 4000), (60, 4000)]) * (1 + arp_g), .35, SR) * arp_g
arp *= env([(0, .25), (18.9, .3), (23.6, .65), (41.5, .4), (43.2, .8), (45.5, .45), (54.0, .6), (54.3, 0), (60, 0)])
# pad (acordes por compasso), entra em "evoluiu"
def chord_notes(root, q): return [root - 12, root - 12 + (3 if q == 'm' else 4), root - 12 + 7, root]
pad = np.zeros(N)
for b in range(int((DUR - G0) / BAR) + 1):
    t0 = G0 + b * BAR; i0 = int(t0 * SR); i1 = min(N, int((t0 + BAR) * SR))
    if i0 >= N: break
    root, q = CH[b % 4]
    f = np.zeros(i1 - i0)
    seg = np.zeros(i1 - i0)
    for n in chord_notes(root, q):
        for det in (-.007, .0, .007):
            ff = np.full(i1 - i0, midi(n) * (1 + det)) * wow[i0:i1]
            seg += blep_saw(ff, SR)
    pad[i0:i1] = seg / 12
pad = lp(pad, 1400, 2) * env([(0, 0), (35.0, 0), (36.2, .55), (43.3, .5), (51.2, .45), (54.2, .3), (55, 0), (60, 0)])
# o único acorde maior: Lá maior no "sim" (57,62)
tf = np.clip(tt - 57.62, 0, None)
amaj = np.zeros(N)
for n in (45, 57, 61, 64, 69, 73):
    for det in (-.006, .006):
        amaj += blep_saw(np.full(N, midi(n) * (1 + det)) * wow, SR)
amaj = ladder(amaj / 10, 500 + 3000 * (1 - np.exp(-tf / .4)), .2, SR) * (tt >= 57.62) * (1 - np.exp(-tf / .05)) * np.exp(-tf / 3.5)
amaj += np.sin(2 * np.pi * midi(33) * tt) * .4 * (tt >= 57.62) * np.exp(-tf / 2.5) * (1 - np.exp(-tf / .02))
# batidas gated no tempo forte (workflow e geração)
hits = np.zeros(N)
for b in range(int((DUR - G0) / BAR) + 1):
    for bt in (0, 2):
        t0 = G0 + b * BAR + bt * BEAT
        if (23.7 <= t0 < 31.4) or (43.3 <= t0 < 54.2):
            x = gated_hit(.5); i = int(t0 * SR); hits[i:i + len(x)] += x[:max(0, N - i)]
dry = drone * .5 + seq * .55 + arp * .3 + pad * .6 + hits * .5
dry_amaj = amaj * .9
# reverb longo (IR de ruído com decaimento exponencial, estéreo decorrelacionado)
def reverb(x, sec=2.6, wet=.35):
    n = int(sec * SR); t = np.arange(n) / SR
    out = np.zeros((len(x), 2))
    for c in range(2):
        ir = rng.standard_normal(n) * np.exp(-t / (sec / 6.9)); ir = lp(ir, 5000); ir /= np.sqrt((ir ** 2).sum())
        out[:, c] = x * (1 - wet) + fftconvolve(x, ir)[:len(x)] * wet * 2.2
    return out
music = reverb(dry, 2.4, .3) + reverb(dry_amaj, 4.0, .45)
# zero digital: tudo cai, cauda de reverb incluída (o erro; e antes do "sim")
mask = np.ones(N)
for a, b in ((31.40, 31.86), (57.30, 57.62)):
    mask[int(a * SR):int(b * SR)] = 0
mask = np.minimum(mask, 1 - .85 * ((tt >= 41.36) & (tt < 41.62)))     # quase silêncio antes das letras caírem
music *= mask[:, None]
bus['music'] += music

# ======================= Narração (voz do Narrador, sem cortes) =======================
wav = os.path.join(D, 'out', 'voz.wav')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(D, 'narracao.mp3'), '-ac', '1', '-ar', str(SR), wav], check=True)
y, sr = sf.read(wav)
y = hp(y, 70)
pk = np.abs(y).max(); y = y / pk * .8
# compressão suave (envelope RMS)
envv = np.sqrt(np.maximum(lp(y ** 2, 12), 0) + 1e-9); gain = np.minimum(1, (.18 / np.maximum(envv, 1e-4)) ** .4); y = y * gain
y = y / np.abs(y).max() * .85
add('vo', y, 0.0, 1.0, 0)
# envelope de fala pelas palavras (faster-whisper) → ducking ~-8 dB
words = [w for s in json.load(open(os.path.join(D, 'transcricao.json'), encoding='utf-8')) for w in s['words']]
va = np.zeros(N)
for w in words: va[int(max(0, w['s'] - .05) * SR):int(min(DUR, w['e'] + .12) * SR)] = 1
k = int(.2 * SR); va = np.clip(np.convolve(va, np.ones(k) / k, 'same') * 1.4, 0, 1)
duck_m = 1 - .6 * va           # -8 dB na música
duck_s = 1 - .3 * va           # efeitos um pouco abaixo também
mix = bus['vo'] * 1.0 + bus['music'] * duck_m[:, None] * .42 + bus['sfx'] * duck_s[:, None] * .55 + bus['bed'] * .6
mix = np.tanh(mix * .9) / .9
# nível e picos: leva a ~-14,5 LUFS e limita os picos a -2,5 dBFS (o loudnorm do mux.sh então não estoura)
import pyloudnorm as pyln
_m = pyln.Meter(SR); mix *= 10 ** ((-14.5 - _m.integrated_loudness(mix)) / 20)
thr = 10 ** (-2.5 / 20); la = int(.004 * SR)
pkenv = np.abs(mix).max(1)
from scipy.ndimage import maximum_filter1d
pkenv = maximum_filter1d(pkenv, size=2 * la + 1)
gl = np.minimum(1, thr / np.maximum(pkenv, 1e-9))
rel = int(.06 * SR); kk = np.exp(-np.arange(rel) / (rel / 5)); kk /= kk.sum()
gl = np.minimum(gl, np.convolve(gl, kk, 'full')[:N])     # liberação suave
mix *= gl[:, None]
mix = np.clip(mix, -thr, thr)
sf.write(os.path.join(D, 'out', 'mix.wav'), mix.astype(np.float32), SR, subtype='FLOAT')
# medição rápida
try:
    import pyloudnorm as pyln
    m = pyln.Meter(SR); print('LUFS mix', round(m.integrated_loudness(mix), 1), '| LUFS voz', round(m.integrated_loudness(bus['vo']), 1),
                             '| LUFS música (duck)', round(m.integrated_loudness(bus['music'] * duck_m[:, None] * .42), 1))
except Exception as ex: print('sem pyloudnorm', ex)
print('ok', os.path.join(D, 'out', 'mix.wav'))
