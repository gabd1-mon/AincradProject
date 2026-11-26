"""Som da fita → out/mix.wav (48 kHz estéreo). Sem trilha: só o que a fita gravaria.
Zumbido fluorescente (seguindo a curva de luz da imagem), música de espera abafada vinda do teto (original, sintetizada, Fá maior 96 BPM,
fica meio tom abaixo depois do rasgo), passos no carpete, roupa, câmera (clack, motor, zoom, autofoco), teclado, caneta, papel, CRTs ligando,
carimbos, placa, luzes morrendo e reacendendo, rasgo de fita, silêncio digital — e a narração dele (narracao.mp3) por cima, sem cortes,
com tudo abaixando ~8 dB sob a voz. Todos os tempos vêm de events.json (exportado do window.EV da página)."""
import os, json, subprocess
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.ndimage import uniform_filter1d, maximum_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 48000
E = json.load(open(os.path.join(HERE, 'events.json'), encoding='utf-8')); DUR = E['dur']; EV = E['ev']
N = int(round(DUR * SR)); tt = np.arange(N) / SR
rng = np.random.default_rng(27)
ev = lambda ty: [e for e in EV if e['type'] == ty]
one = lambda ty: ev(ty)[0]
def sec(d): return int(round(d * SR))
def nz(n): return rng.standard_normal(n)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x, axis=0)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def env_ar(n, a, r):
    x = np.ones(n); na = min(n, sec(a)); x[:na] = np.linspace(0, 1, na)
    nr = min(n, sec(r)); x[n - nr:] *= np.exp(-np.linspace(0, 5, nr)); return x
def fade(n, fi=.01, fo=.01):
    x = np.ones(n); a, b = min(n, sec(fi)), min(n, sec(fo)); x[:a] = np.linspace(0, 1, a); x[n - b:] *= np.linspace(1, 0, b); return x
def bus(): return np.zeros((N, 2))
def put(b, x, t, g=1., pan=0.):
    i = sec(t)
    if i >= N: return
    if i < 0: x = x[-i:]; i = 0
    j = min(N, i + len(x)); x = x[:j - i]
    if x.ndim == 2: b[i:j] += x * g; return
    b[i:j, 0] += x * g * np.cos((pan + 1) * np.pi / 4) * 1.414; b[i:j, 1] += x * g * np.sin((pan + 1) * np.pi / 4) * 1.414
def reverb(x, dur=1.4, damp=3000, mix=.5, seed=1):
    r = np.random.default_rng(seed); n = sec(dur); t = np.arange(n) / SR
    out = np.zeros_like(x)
    for c in range(x.shape[1]):
        ir = r.standard_normal(n) * np.exp(-t / (dur / 6.9)); ir = lp(ir, damp); ir[:sec(.012)] = 0; ir /= np.sqrt((ir ** 2).sum())
        out[:, c] = fftconvolve(x[:, c], ir)[:len(x)]
    return x * (1 - mix) + out * mix * .7
def db(x): return 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-12)

TOFF = one('recOff')['t']; TEAR = one('tear'); HUSH = one('hush'); RS = one('restrike')['t']
gc = one('gcurve'); G = np.interp(tt, np.arange(len(gc['v'])) * gc['dt'], gc['v'])
alive = (tt < TOFF).astype(float)
DIE0 = min(e['t'] for e in ev('die'))

# ———————— Voz (a narração dele, intacta) ————————
wav = os.path.join(HERE, 'out', 'voz48.wav'); os.makedirs(os.path.dirname(wav), exist_ok=True)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', os.path.join(HERE, 'narracao.mp3'), '-ac', '2', '-ar', str(SR), wav], check=True)
v, _ = sf.read(wav); V = np.zeros((N, 2)); L = min(N, len(v)); V[:L] = v[:L]
V = hp(V, 60)
va = np.abs(V.mean(1)); envv = uniform_filter1d(va, sec(.05)); thr = np.percentile(envv[envv > 1e-4], 25)
vact = uniform_filter1d(maximum_filter1d((envv > thr).astype(float), sec(.25)), sec(.2))
duck = 10 ** (-8 * vact / 20)             # −8 dB sob a voz
duckfx = 10 ** (-3 * vact / 20)
vr = db(V[np.abs(V.mean(1)) > 1e-3])

# ———————— Zumbido fluorescente ————————
wob = 1 + .004 * np.sin(2 * np.pi * .13 * tt) + .002 * np.sin(2 * np.pi * .71 * tt)
ph = 2 * np.pi * 120 * np.cumsum(wob) / SR
hum = sum(a * np.sin(k * ph + k * 1.3) for k, a in [(1, 1.), (2, .55), (3, .42), (4, .22), (5, .16), (7, .06)])
buzz = bp(np.sign(np.sin(ph)) * .3 + nz(N) * .05, 900, 3200) * .5
whine = np.sin(2 * np.pi * 9150 * tt + .3 * np.sin(2 * np.pi * .2 * tt)) * .04
room = 1 + .35 * ((tt > 26.0) & (tt < 38.5))          # corredor curto do mural: zumbido mais perto
hum_bed = (hum * .1 + buzz * .05 + whine * .2) * G * room
for k in range(8):
    t0 = rng.uniform(3, 50); d = rng.uniform(.4, 1.1); n = sec(d)
    z = bp(nz(n), 1800, 4200) * (rng.random(n // 480 + 1).repeat(480)[:n] > .5) * env_ar(n, .05, .2)
    a = sec(t0); hum_bed[a:a + n] += z * .016
hum_bed *= alive
HB = np.stack([hum_bed, np.roll(hum_bed, 37)], 1)

# ———————— Música de espera (original, sintetizada) vinda de um alto-falante no teto ————————
BPM = 96; B = 60 / BPM; BAR = 4 * B
def mid(n):
    names = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}; k = names[n[0]]; i = 1
    while i < len(n) and n[i] in '#b': k += 1 if n[i] == '#' else -1; i += 1
    return k + 12 * (int(n[i:]) + 1)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
CH = [['F3', 'A3', 'C4', 'E4'], ['D3', 'F3', 'A3', 'C4'], ['G3', 'Bb3', 'D4', 'F4'], ['C3', 'E3', 'G3', 'Bb3'],
      ['A3', 'C4', 'E4', 'G4'], ['D3', 'F#3', 'A3', 'C4'], ['G3', 'Bb3', 'D4', 'F4'], ['C3', 'F3', 'G3', 'Bb3']]
BASS = ['F2', 'D2', 'G2', 'C2', 'A2', 'D2', 'G2', 'C2']
MEL = [[('C5', 1.5), ('A4', .5), ('G4', 1), ('A4', 1)], [('F4', 3), (None, 1)], [('Bb4', 1.5), ('A4', .5), ('G4', 1), ('F4', 1)], [('E4', 2), ('G4', 2)],
       [('E5', 1.5), ('D5', .5), ('C5', 1), ('A4', 1)], [('F#4', 2), ('A4', 1), ('C5', 1)], [('D5', 1.5), ('C5', .5), ('Bb4', 1), ('G4', 1)], [('F4', 4)]]
ML = int(70 * SR); mus = np.zeros(ML)
def addm(x, t, g):
    i = int(t * SR); j = min(ML, i + len(x)); mus[i:j] += x[:j - i] * g
def epiano(f, d):
    n = sec(d + .4); t = np.arange(n) / SR; I = 1.6 * np.exp(-t / .25)
    return np.sin(2 * np.pi * f * t + I * np.sin(2 * np.pi * f * t)) * np.exp(-t / (d * .8 + .2)) * fade(n, .004, .08)
def vib(f, d):
    n = sec(d + .8); t = np.arange(n) / SR
    x = (np.sin(2 * np.pi * f * t) + .25 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t / .08)) * np.exp(-t / 1.1) * (1 + .25 * np.sin(2 * np.pi * 5.2 * t))
    return x * fade(n, .002, .1)
def bass(f, d):
    n = sec(d); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t) + .12 * np.sin(6 * np.pi * f * t)) * np.exp(-t / .9) * fade(n, .005, .05)
for bar in range(int(70 / BAR)):
    t0 = bar * BAR; ch = CH[bar % 8]
    addm(bass(hz(mid(BASS[bar % 8])), B * 1.8), t0, .5); addm(bass(hz(mid(BASS[bar % 8]) + 7), B * 1.6), t0 + 2 * B, .4)
    for beat in (1, 3):
        for k, p in enumerate(ch): addm(epiano(hz(mid(p)), B * .7), t0 + beat * B + k * .01, .12)
    t = t0
    for p, d in MEL[bar % 8]:
        if p: addm(vib(hz(mid(p)), d * B), t, .3)
        t += d * B
mus /= np.abs(mus).max()
# velocidade da fita: normal até o rasgo; depois meio tom abaixo, com wow
spd = np.interp(tt, [0, TEAR['t'], TEAR['t'] + .6, DUR], [1.0, .995, .944, .94])
spd = spd * (1 + np.interp(tt, [0, TEAR['t'], DUR], [.0015, .003, .008]) * np.sin(2 * np.pi * .47 * tt))
pos = np.cumsum(spd) + 6.0 * SR
m = np.interp(np.clip(pos, 0, ML - 1), np.arange(ML), mus)
m = bp(m, 330, 2600) + .4 * bp(m, 900, 1500)
m = np.tanh(2.0 * m / (np.abs(m).max() + 1e-9))
m = m * np.interp(tt, [0, 1.0, 2.5, DIE0, DIE0 + 1.5, DUR], [0, .5, 1, 1, 0, 0]) * (G > .45) * alive
MZ = reverb(np.stack([m, m], 1), 1.6, 2400, .55, 3)

# ———————— Foley ————————
FX = bus()
def clack(n=.08):
    k = sec(n); t = np.arange(k) / SR
    return hp(nz(k), 1500) * np.exp(-t / .006) + np.sin(2 * np.pi * 180 * t) * np.exp(-t / .02) * .8
def motor(d, f0, f1):
    k = sec(d); t = np.arange(k) / SR; f = np.linspace(f0, f1, k); p = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(p) + .4 * np.sin(2 * p) + .2 * np.sin(3 * p)) * env_ar(k, .05, d * .6) * .3 + bp(nz(k), 800, 3000) * .05 * env_ar(k, .05, d * .6)
def tink(k=.12):
    n = sec(k); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 3150 * t) + .6 * np.sin(2 * np.pi * 4720 * t)) * np.exp(-t / .03) * .15 + bp(np.sign(np.sin(2 * np.pi * 120 * t)) + nz(n) * .3, 1500, 4000) * np.exp(-t / .04) * .3
for e in ev('step'):
    n = sec(.2); t = np.arange(n) / SR; vv = e['v'] * rng.uniform(.8, 1.1)
    th = np.sin(2 * np.pi * rng.uniform(62, 84) * t) * np.exp(-t / .045) + lp(nz(n), 320) * np.exp(-t / .05) * 1.4
    sq = bp(nz(n), 900, 2600) * np.exp(-np.maximum(t - .025, 0) / .03) * (t > .02) * rng.uniform(.25, .45)
    put(FX, (th * .8 + sq) * vv, e['t'], .3, rng.uniform(-.15, .15))
for e in ev('rustle'):
    d = rng.uniform(.35, .6); n = sec(d)
    x = bp(nz(n), 1500, 6500) * env_ar(n, d * .3, d * .5) * (.5 + .5 * np.abs(uniform_filter1d(nz(n), 300)) * 8)
    put(FX, x * e['v'], e['t'], .07, rng.uniform(-.3, .3))
put(FX, clack(), 0.0, .4); put(FX, motor(.8, 90, 230), .04, .12)
put(FX, clack(), TOFF, .45); put(FX, motor(.6, 230, 60), TOFF + .03, .14)
for e in ev('zoom'):
    k = sec(e['d']); t = np.arange(k) / SR; p = 2 * np.pi * np.cumsum(1350 + 60 * np.sin(2 * np.pi * 11 * t)) / SR
    x = (np.sin(p) + .15 * np.sign(np.sin(p))) * fade(k, .06, .1) + bp(nz(k), 2000, 5000) * .15 * fade(k, .06, .1)
    put(FX, bp(x, 700, 5000), e['t'], .035)
for e in ev('af'):
    for j in range(rng.integers(3, 6)):
        k = sec(.012); c = hp(nz(k), 3000) * np.exp(-np.arange(k) / SR / .002); put(FX, c, e['t'] + j * rng.uniform(.04, .09), .08)
for e in ev('flick'):
    put(FX, tink(), e['t'], .25); put(FX, tink(), e['t'] + .1, .2)
for e in ev('die'):
    put(FX, tink(), e['t'] - .2, .12 * (.3 + e['v'])); put(FX, tink(.2) * .7, e['t'], .2 * (.3 + e['v']), rng.uniform(-.4, .4))
for e in ev('paper'):
    d = .7; n = sec(d); t = np.arange(n) / SR
    am = np.abs(uniform_filter1d(nz(n), 240)) * 9 * (rng.random(n // 600 + 1).repeat(600)[:n] > .35)
    x = bp(nz(n), 1800, 7000) * am * env_ar(n, .05, .4) + lp(nz(n), 600) * am * .3 * env_ar(n, .05, .3)
    put(FX, x, e['t'], .09 * e['v'], .2)
for e in ev('strike'):   # caneta riscando sozinha
    n = sec(e['d']); t = np.arange(n) / SR
    sq = np.sin(2 * np.pi * np.cumsum(2100 + 300 * np.sin(2 * np.pi * 7 * t) + 200 * nz(n).cumsum() / np.sqrt(n)) / SR) * .3
    x = (bp(nz(n), 1200, 4500) * (.6 + .4 * np.sin(2 * np.pi * 23 * t)) + sq * (rng.random(n // 900 + 1).repeat(900)[:n] > .4)) * fade(n, .03, .08)
    put(FX, x, e['t'], .06, -.1)
for e in ev('click'):
    k = sec(.03); t = np.arange(k) / SR; put(FX, hp(nz(k), 2500) * np.exp(-t / .004) + np.sin(2 * np.pi * 900 * t) * np.exp(-t / .006) * .4, e['t'], .12, -.3)
for e in ev('key'):
    k = sec(.06); t = np.arange(k) / SR
    x = lp(nz(k), 3500) * np.exp(-t / .008) + np.sin(2 * np.pi * rng.uniform(380, 520) * t) * np.exp(-t / .012) * .5
    put(FX, x * e['v'], e['t'], .1, -.35)
for e in ev('crt'):    # CRT ligando: tunk + estática + desmagnetização
    k = sec(.9); t = np.arange(k) / SR
    thunk = np.sin(2 * np.pi * 55 * t) * np.exp(-t / .12) * (1 + .5 * np.sin(2 * np.pi * 6 * t))
    stat = hp(nz(k), 3000) * (rng.random(k) > .992) * 6 * np.exp(-t / .35) + bp(nz(k), 2000, 8000) * np.exp(-t / .15) * .3
    put(FX, (thunk * .8 + stat) * e['v'], e['t'], .18, .1)
for e in ev('stamp'):
    k = sec(.25); t = np.arange(k) / SR
    put(FX, (np.sin(2 * np.pi * 90 * t) * np.exp(-t / .04) + lp(nz(k), 900) * np.exp(-t / .03)) * e['v'], e['t'], .22)
e = one('signflip')       # relé + carrilhão curto original (dois tons de sino senoidal)
put(FX, clack(.05), e['t'] - .05, .2)
for j, (f, dt) in enumerate([(880.0, 0), (659.25, .32)]):
    k = sec(1.6); t = np.arange(k) / SR
    bell = (np.sin(2 * np.pi * f * t) + .3 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / .2)) * np.exp(-t / .7)
    put(FX, bp(bell, 300, 3500), e['t'] + .1 + dt, .1)
k = sec(1.2); t = np.arange(k) / SR     # reacendimento: todos os reatores de uma vez
th = np.sin(2 * np.pi * 48 * t) * np.exp(-t / .14) + lp(nz(k), 500) * np.exp(-t / .06) * .6 + bp(np.sign(np.sin(2 * np.pi * 120 * t)), 1500, 4000) * np.exp(-t / .25) * .25
put(FX, th, RS, .4)
FX = FX * (tt < TOFF + 1.0)[:, None]
# ———————— Chiado de fita ————————
hiss = hp(nz(N), 3500) * .0028
HS = np.stack([hiss, np.roll(hiss, 91)], 1) * (alive * 1. + .5 * (tt >= TOFF))[:, None]

# ———————— Montagem ————————
def lvl(x, target):    # nível RMS relativo à voz (só onde há sinal)
    m_ = np.abs(x).mean(1) > 1e-6; r = db(x[m_]) if m_.any() else -120
    return x * 10 ** ((vr + target - r) / 20)
HB = lvl(HB, -21); MZ = lvl(MZ, -17); FX = lvl(FX, -12)
D = duck[:, None]; DF = duckfx[:, None]
bed = HB * D + MZ * D + FX * DF + HS
a, b = sec(TEAR['t']), sec(TEAR['t'] + TEAR['d'])           # rasgo: a fita picota (o ambiente, não a voz)
gate = uniform_filter1d(np.repeat((rng.random((b - a) // 960 + 1) > .45).astype(float), 960)[:b - a], 48)
bed[a:b] *= gate[:, None]
burst = bp(nz(b - a), 300, 7000) * .1 * np.sin(np.linspace(0, np.pi, b - a)) ** .5 + bp(nz(b - a), 60, 400) * .06
bed[a:b] += np.stack([burst, np.roll(burst, 13)], 1) * 10 ** ((vr + 2) / 20) / (np.sqrt((burst ** 2).mean()) + 1e-9) * .08
a, b = sec(HUSH['t']), sec(HUSH['t'] + HUSH['d'])            # silêncio digital (só a voz dele continua)
bed[a - sec(.004):a] *= np.linspace(1, 0, sec(.004))[:, None]; bed[a:b] = 0
MIX = V + bed
pk = np.abs(MIX).max(); MIX = MIX / max(1.0, pk / .95)
sf.write(os.path.join(HERE, 'out', 'mix.wav'), MIX.astype(np.float32), SR)
print('mix ok  pico %.2f  voz %.1f dB' % (pk, vr))
for nm, x in [('zumbido', HB), ('musica', MZ), ('foley', FX), ('chiado', HS)]: print('  %-8s %6.1f dB (rel. voz %+.1f)' % (nm, db(x), db(x) - db(V)))
