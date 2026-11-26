"""Trilha original (big band anos 30, 120 BPM) + foley sintetizado nos tempos de events.json + narração (narracao.mp3).
Plano musical do filme EPCAR / ELEMENTAR: estudo leve → suspense (rufo) → fanfarra APROVADO → chegada alegre → apito/correria →
saudade e amizade (clarinete) → marcha do treino → silêncio + trombone triste ("caraca") → subida otimista → tutti final → vinheta do logo.
Instrumentos: VSCO 2 CE (CC0) via core/audio/sampler.py. Saída: out/mix.wav (48 kHz estéreo)."""
import json, os, sys, subprocess
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.environ.get('LIB', os.environ.get('SHARINGAN_LEMO', os.environ.get('GENIE_LEMO', '')))
sys.path.insert(0, LIB)
from core.audio import sampler as S  # noqa: E402
INST = os.path.join(HERE, 'samples', 'core', 'audio', 'instruments')
if not os.path.isdir(INST):   # amostras compartilhadas no D: (C: está cheio) — baixar: ESTILOS/cartoon-1930/samples/dl.sh
    INST = 'D:/Genie-Editor/amostras/vsco2ce'
S.ROOT = INST; S.INDEX = os.path.join(INST, 'index.json'); S.seed(1930)

SR = 48000; DUR = 86.2; N = int(DUR * SR)
BEAT = .5; BAR = 2.0
rng = np.random.default_rng(30)
EV = json.load(open(os.path.join(HERE, 'events.json'), encoding='utf-8'))['ev']

def ns(d): return max(1, int(round(d * SR)))
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=-1)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=-1)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x, axis=-1)
def dec(n, tau): return np.exp(-np.arange(int(n)) / SR / tau)
def tt(d): return np.arange(ns(d)) / SR
def buf(): return np.zeros((2, N), np.float32)
def place(B, t, sig, vol=1.0, pan=0.0):
    i = int(round(t * SR)); sig = np.asarray(sig, np.float32) * vol
    if i >= N or len(sig) == 0: return
    if i < 0: sig = sig[-i:]; i = 0
    j = min(N, i + len(sig)); s = sig[:j - i]
    B[0, i:j] += s * np.cos((pan + 1) * np.pi / 4) * 1.414; B[1, i:j] += s * np.sin((pan + 1) * np.pi / 4) * 1.414
def rms_db(x): return 20 * np.log10(np.sqrt(np.mean(np.asarray(x, np.float64) ** 2) + 1e-20))

# ———————————— MÚSICA ————————————
M = {k: buf() for k in ('lead', 'brass', 'piano', 'bass', 'drums')}
LEAD = {'tuba_stac': .022, 'trumpet': .018, 'trumpet_stac': .012, 'trumpet_mute': .02, 'trombone': .02, 'trombone_stac': .015, 'clarinet': .015, 'clarinet_stac': .008, 'horn_stac': .015}
def tr(p, k): return S.name(S.midi(p) + k) if k else p
def nt(stem, inst, pitch, t, dur, vel=.7, gain=1.0, pan=0.0, k=0):
    x = S.note(inst, tr(pitch, k), dur, vel); place(M[stem], t - LEAD.get(inst, 0), x, gain, pan)
def hit(stem, inst, var, t, vel=.7, gain=1.0, pan=0.0, dur=None):
    x = S.hit(inst, var, vel, dur); place(M[stem], t - .004, x, gain, pan)

CH = {'F': ('F2', 'C2', ['A3', 'C4', 'F4']), 'D7': ('D2', 'A1', ['F#3', 'C4', 'D4']), 'G7': ('G2', 'D2', ['F3', 'B3', 'D4']),
      'C7': ('C2', 'G1', ['E3', 'Bb3', 'C4']), 'Bb': ('Bb1', 'F2', ['F3', 'Bb3', 'D4']), 'Dm': ('D2', 'A1', ['F3', 'A3', 'D4']),
      'A7': ('A1', 'E2', ['G3', 'C#4', 'E4']), 'Gm': ('G2', 'D2', ['Bb3', 'D4', 'G4'])}
PROG = ['F', 'D7', 'G7', 'C7', 'F', 'Bb', 'C7', 'F']
THEME = [
    [(0, 'C5', .5), (.5, 'A4', .5), (1, 'C5', .5), (1.5, 'F5', 1.5), (3, 'E5', .5), (3.5, 'F5', .5)],
    [(0, 'F#5', .75), (1, 'A5', .5), (1.5, 'F#5', .5), (2, 'D5', 1.5), (3.5, 'C5', .5)],
    [(0, 'B4', .5), (.5, 'D5', .5), (1, 'G5', .5), (1.5, 'F5', .5), (2, 'D5', .5), (2.5, 'B4', .5), (3, 'G4', 1)],
    [(0, 'C5', .5), (.5, 'E5', .5), (1, 'G5', .5), (1.5, 'Bb5', 1.5), (3, 'A5', .5), (3.5, 'G5', .5)],
    [(0, 'A5', 1.5), (1.5, 'F5', .5), (2, 'C5', 1), (3, 'A4', .5), (3.5, 'C5', .5)],
    [(0, 'D5', .5), (.5, 'F5', .5), (1, 'Bb5', 1), (2, 'A5', .5), (2.5, 'F5', .5), (3, 'D5', 1)],
    [(0, 'E5', .5), (.5, 'G5', .5), (1, 'C6', .5), (1.5, 'Bb5', .5), (2, 'G5', .5), (2.5, 'E5', .5), (3, 'C5', 1)],
    [(0, 'F5', 1), (1, 'C5', .5), (1.5, 'A4', .5), (2, 'F4', 1.5)],
]
OFF = 0.0
def bt(bar, beat): return OFF + bar * BAR + beat * BEAT
def stride(bar, ch, vel=.55, k=0, gain=1.0):
    root, fifth, tri = CH[ch]
    for b in range(4):
        t = bt(bar, b)
        if b in (0, 2):
            p = root if b == 0 else fifth
            nt('piano', 'upright', p, t, BEAT * .8, vel, .8 * gain, -.15, k + 12); nt('piano', 'upright', p, t, BEAT * .8, vel * .8, .6 * gain, -.15, k + 24)
        else:
            for p in tri: nt('piano', 'upright', p, t, BEAT * .35, vel * .8, .5 * gain, .1, k + 12)
def oompah(bar, ch, vel=.6, k=0, gain=1.0):
    root, fifth, _ = CH[ch]
    for b, p in ((0, root), (2, fifth)):
        p2 = tr(p, 12) if S.midi(p) < 36 else p
        nt('bass', 'tuba_stac', p2, bt(bar, b), BEAT * .6, vel, 1.3 * gain, -.1, k)
def brush(bar, vel=.5, back=True):
    for b in range(4):
        n = ns(BEAT * .9); w = rng.standard_normal(n); w = bp(w, 1800, 7000)
        e = np.linspace(0, 1, n) ** .5 * np.exp(-np.linspace(0, 4, n)); place(M['drums'], bt(bar, b), w * e * .05 * vel, 1, .05)
        if back and b in (1, 3): hit('drums', 'snare', 'off', bt(bar, b), vel * .55, .5)
def backbeat(bar, vel=.6):
    for b in (1, 3): hit('drums', 'snare', 'on', bt(bar, b), vel, .55)
    for b in (0, 2): hit('drums', 'bass_drum', None, bt(bar, b), vel * .8, .8)
def marchdrum(bar, vel=.6):
    for b in range(4):
        hit('drums', 'snare', 'on', bt(bar, b), vel * (1 if b in (0, 2) else .7), .5)
        hit('drums', 'snare', 'off', bt(bar, b + .5), vel * .4, .35)
    for b in (0, 2): hit('drums', 'bass_drum', None, bt(bar, b), vel * .9, .9)
def theme(bar, tb, inst, vel=.7, k=0, gain=1.0, stem='lead', pan=0.0, stac=False):
    for b0, p, d in THEME[tb % 8]:
        nt(stem, inst, p, bt(bar, b0), d * BEAT * (.55 if stac else .92), vel, gain, pan, k)
def band(bar0, bar1, tb0=0, lead='clarinet', k=0, vel=.65, layers=('piano', 'tuba', 'brush'), lgain=1.0):
    for i, bar in enumerate(range(bar0, bar1)):
        ch = PROG[(tb0 + i) % 8]
        if 'piano' in layers: stride(bar, ch, vel * .85, k)
        if 'tuba' in layers: oompah(bar, ch, vel, k)
        if 'brush' in layers: brush(bar, vel * .9)
        if 'back' in layers: backbeat(bar, vel)
        if 'march' in layers: marchdrum(bar, vel)
        if lead: theme(bar, tb0 + i, lead, vel, k, lgain)

TOTAL = buf()
def section(t0, t1, fn, fi=.01, fo=.06):
    global OFF
    for B in M.values(): B[:] = 0
    OFF = 0.0; fn()
    X = sum(M.values()); w = np.zeros(N, np.float32)
    i0, i1 = int(t0 * SR), min(N, int(t1 * SR)); w[i0:i1] = 1
    a = ns(fi); w[i0:i0 + a] *= np.linspace(0, 1, a)
    b = ns(fo); w[max(i0, i1 - b):i1] *= np.linspace(1, 0, i1 - max(i0, i1 - b))
    TOTAL[:] += X * w

def minorpulse(t0, t1, notes=('D2', 'A1'), vel=.5, step=.5):
    i = 0; t = t0
    while t < t1 - .05: nt('bass', 'tuba_stac', tr(notes[i % len(notes)], 12), t, .3, vel, 1.2); t += step; i += 1
def A():   # deboche — banda leve com trompete de surdina "rindo"
    global OFF
    OFF = 0.0
    band(0, 4, 0, 'trumpet_mute', vel=.55, layers=('piano', 'tuba', 'brush'), lgain=.8)
section(0, 6.44, A, fo=.1)
def B():   # Brasil enrolando — preguiçoso: piano stride lento + clarinete
    global OFF
    OFF = 6.44
    band(0, 3, 4, 'clarinet', vel=.42, layers=('piano', 'tuba'), lgain=.7)
    for i, (p, d) in enumerate([('C5', .25), ('A4', .25), ('F4', .25), ('C4', .7)]): nt('brass', 'trumpet_mute', p, 11.66 + i * .18, d, .7, .7)
section(6.44, 12.9, B, fo=.05)
def C2():  # cobra — tema staccato engraçado
    global OFF
    OFF = 12.9
    band(0, 2, 0, 'clarinet_stac', vel=.6, layers=('piano', 'tuba', 'back'), lgain=.9)
section(12.9, 15.92, C2, fo=.08)
def D():   # submarino — tensão em ré menor, tuba pulsando, para no BUM
    minorpulse(15.92, 18.2, ('D2', 'C#2'), .45, .5)
    for i, p in enumerate(['D4', 'F4', 'G#4', 'A4']): nt('lead', 'clarinet', p, 16.2 + i * .5, .45, .4 + i * .05, .8)
    for i, (p, d) in enumerate([('A3', .35), ('G#3', .35), ('G3', .35), ('F#3', 1.2)]): nt('brass', 'trombone', p, 18.9 + i * .38, d, .65, .8)
section(15.92, 20.72, D, fo=.1)
def E():   # declara guerra — fanfarra
    global OFF
    for inst, ps, g in (('trumpet', ['C5', 'F5', 'A5'], .6), ('trombone', ['F3', 'C4', 'A4'], .6)):
        for p in ps: nt('brass', inst, p, 21.0, .8, .85, g); 
    for inst, ps, g in (('trumpet', ['C5', 'F5', 'A5', 'C6'], .6), ('trombone', ['F3', 'C4', 'F4'], .6)):
        for p in ps: nt('brass', inst, p, 22.08, 1.4, .9, g)
    OFF = 21.0
    for bar in range(2): marchdrum(bar, .55)
section(20.72, 24.26, E, fo=.06)
def F2():  # treino + viagem — marcha
    global OFF
    OFF = 24.26
    band(0, 4, 0, 'trumpet', vel=.66, layers=('tuba', 'march'), lgain=.85)
    for bar in range(0, 4): stride(bar, PROG[bar % 8], .42)
    band(4, 5, 4, 'clarinet', vel=.55, layers=('piano', 'tuba', 'brush'))
section(24.26, 32.96, F2, fo=.15)
def G2():  # inverno — frio: clarinete em menor + piano agudo
    SAD = [(0, 'A4', 1), (.6, 'F4', .8), (1.4, 'E4', 1.2), (2.6, 'D4', .6), (3.4, 'C#4', 1.4)]
    for b0, p, d in SAD: nt('lead', 'clarinet', p, 33.2 + b0, d, .45, .9)
    for i in range(10): nt('piano', 'upright', ['D6', 'A5', 'F6', 'E6'][i % 4], 33.0 + i * .5, .3, .3, .45, .3)
    for b in range(5): nt('bass', 'tuba_stac', 'D3', 33.0 + b, .4, .35, 1.0)
section(32.96, 37.96, G2, fo=.1)
def H2():  # combate — ostinato menor + caixa
    global OFF
    minorpulse(37.96, 44.1, ('D2', 'D2', 'F2', 'E2'), .55, .25)
    OFF = 37.96
    for bar in range(3): marchdrum(bar, .5)
    for i, t in enumerate([38.0, 39.24, 40.72, 41.86, 42.88]): nt('brass', 'trombone_stac', ['D3', 'F3', 'E3', 'C#3', 'D3'][i], t, .3, .8, .7)
    for i, (p, d) in enumerate([('F3', .3), ('E3', .3), ('Eb3', .3), ('D3', .9)]): nt('brass', 'trombone', p, 42.9 + i * .3, d, .65, .75)
section(37.96, 44.14, H2, fo=.06)
def I2():  # deboche de novo
    global OFF
    OFF = 44.14
    band(0, 2, 0, 'trumpet_mute', vel=.55, layers=('piano', 'tuba', 'brush'), lgain=.85)
section(44.14, 48.08, I2, fo=.1)
def J2():  # Monte Castelo — metais graves e rufo crescendo
    for t, ch in ((48.08, ['D3', 'A3', 'D4', 'F4']), (50.08, ['Bb2', 'F3', 'Bb3', 'D4']), (52.08, ['G2', 'D3', 'G3', 'Bb3']), (54.08, ['A2', 'E3', 'A3', 'C#4'])):
        for p in ch: nt('brass', 'trombone', p, t, 1.9, .6, .45)
        nt('bass', 'tuba_stac', ch[0], t, .5, .7, 1.4)
    nt('brass', 'trumpet', 'D5', 49.0, .9, .85, .5); nt('brass', 'trumpet', 'A5', 49.2, 1.2, .85, .5)
section(48.08, 56.08, J2, fo=.05)
def K2():  # tentativas — perseguição cômica (para nos BUMs)
    global OFF
    for t0, t1 in ((56.08, 57.8), (58.32, 58.9)):
        n = 0; t = t0
        while t < t1: nt('lead', 'clarinet_stac', ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'][n % 8], t, .1, .6, .7); nt('bass', 'tuba_stac', 'C3' if n % 2 == 0 else 'G2', t, .12, .5, 1.0); t += .125; n += 1
    for t0 in (57.95, 59.0):
        for i, (p, d) in enumerate([('B3', .2), ('Bb3', .2), ('A3', .2), ('Ab3', .6)]): nt('brass', 'trombone', p, t0 + i * .2, d, .6, .7)
section(56.08, 60.02, K2, fo=.08)
def L2():  # rango/frio — triste e começa a crescer
    for i, (p, d) in enumerate([('D5', .9), ('C5', .4), ('A4', .9), ('F4', .5), ('G4', 1.2)]): nt('lead', 'clarinet', p, 60.1 + sum(x[1] for x in [('D5', .9), ('C5', .4), ('A4', .9), ('F4', .5), ('G4', 1.2)][:i]), d, .45, .9)
    for b in range(4): nt('bass', 'tuba_stac', ['D2', 'Bb1', 'G1', 'A1'][b], 60.1 + b, .4, .45, 1.1)
    for i, p in enumerate(['A3', 'C4', 'E4', 'G4', 'A4', 'C5', 'E5', 'G5']): nt('brass', 'trumpet_stac', p, 63.2 + i * .1, .18, .5 + i * .04, .5)
section(60.02, 64.02, L2, fo=.02)
def M2():  # vitória — tutti
    global OFF
    OFF = 64.02
    for inst, ps, g in (('trumpet', ['C5', 'F5', 'A5', 'C6'], .6), ('trombone', ['F3', 'C4', 'A4'], .6), ('tuba_stac', ['F2'], 1.3)):
        for p in ps: nt('brass', inst, p, 64.52, 1.0 if inst != 'tuba_stac' else .4, .9, g)
    band(0, 2, 0, 'trumpet', vel=.75, layers=('piano', 'tuba', 'back'), lgain=.9)
section(64.02, 66.66, M2, fo=.2)
def N2():  # homenagem — tema caloroso
    global OFF
    OFF = 66.66
    band(0, 4, 0, 'clarinet', vel=.5, layers=('piano', 'tuba', 'brush'), lgain=.85)
section(66.66, 74.4, N2, fo=.1)
def O2():  # A COBRA FUMOU — final
    global OFF
    for inst, ps, g in (('trumpet', ['C5', 'F5', 'A5'], .6), ('trombone', ['F3', 'C4', 'A4'], .6)):
        for p in ps: nt('brass', inst, p, 75.16, .9, .85, g)
    OFF = 74.4
    band(0, 4, 0, 'trumpet', vel=.72, layers=('piano', 'tuba', 'back'), lgain=.85)
    for bar in range(0, 4): theme(bar, bar, 'clarinet_stac', .45, 12, .35, 'brass', -.3, stac=True)
    for inst, ps, g in (('trumpet', ['C5', 'F5', 'A5'], .55), ('trombone', ['F3', 'C4', 'A4'], .55), ('tuba_stac', ['F2'], 1.3)):
        for p in ps: nt('brass', inst, p, 82.0, .5 if inst != 'tuba_stac' else .4, .8, g)
section(74.4, 82.5, O2, fo=.25)
def J():   # vinheta do logo: ta-dá + acorde segurado
    T0 = 82.7
    for i, (p, d) in enumerate([('C5', .18), ('F5', 1.6)]):
        for inst, k, g in (('trumpet', 0, .6), ('trombone', -12, .5), ('clarinet', 12, .4)): nt('brass', inst, p, T0 + i * .2, d, .8, g, 0, k)
        nt('bass', 'tuba_stac', 'F2' if i else 'C2', T0 + i * .2, .4, .7, 1.3)
    for p in ['F2', 'C3', 'F3', 'A3', 'C4', 'F4']: nt('piano', 'upright', p, T0 + .2, 2.5, .6, .6)
section(82.6, 86.2, J, fo=.4)
MUS = TOTAL

# ———————————— FOLEY ————————————
F = buf()
def tone(f, d, tau, partials=((1, 1),)):
    t = tt(d); x = sum(a * np.sin(2 * np.pi * f * r * t) for r, a in partials); return x * dec(len(t), tau)
def gliss(f0, f1, d, wave='sin'):
    t = tt(d); f = f0 * (f1 / f0) ** (t / d); ph = np.cumsum(f / SR) * 2 * np.pi
    return np.sin(ph) if wave == 'sin' else (2 * ((ph / (2 * np.pi)) % 1) - 1)
def nz(d): return rng.standard_normal(ns(d))
def woodblock(t, f=1100, v=.5, pan=0): place(F, t, tone(f, .12, .025, ((1, 1), (2.7, .4))), v, pan)
def slide_whistle(t, f0, f1, d, v=.25):
    x = gliss(f0, f1, d); x = x * np.minimum(1, tt(d) / .03) * np.minimum(1, (d - tt(d)) / .05) * (1 + .04 * np.sin(2 * np.pi * 6 * tt(d))); place(F, t, x, v)
def boing(t, v=.35):
    d = .5; t_ = tt(d); f = 180 + 60 * np.sin(2 * np.pi * 9 * t_) * np.exp(-t_ * 4); x = np.sin(np.cumsum(f / SR) * 2 * np.pi) * dec(len(t_), .25); place(F, t, x, v)
def pop_(t, v=.3): x = np.sin(np.cumsum(np.linspace(900, 300, ns(.06)) / SR) * 2 * np.pi) * dec(ns(.06), .02); place(F, t, x, v)
def poof_(t, v=.5): place(F, t, lp(nz(.55), 2200) * dec(ns(.55), .14), v); place(F, t, np.sin(np.cumsum(np.linspace(160, 50, ns(.4)) / SR) * 2 * np.pi) * dec(ns(.4), .12), v * .8)
def whoosh_(t, d=.4, v=.35):
    x = bp(nz(d), 500, 3500) * np.sin(np.linspace(0, np.pi, ns(d))) ** 2; place(F, t, x, v, -.3); place(F, t + .03, x, v * .7, .3)
def metal(t, f=420, v=.4, tau=.25): place(F, t, tone(f, .8, tau, ((1, 1), (2.76, .6), (5.4, .4), (8.9, .2))), v)
def ding_(t, v=.3, f=1760): place(F, t, tone(f, 1.2, .35, ((1, 1), (2.0, .3), (3.0, .15))), v)
def thud(t, v=.6, f=90): place(F, t, np.sin(np.cumsum(np.linspace(f * 1.6, f * .7, ns(.3)) / SR) * 2 * np.pi) * dec(ns(.3), .08), v); place(F, t, lp(nz(.12), 1200) * dec(ns(.12), .03), v * .6)
def crash_(t, v=.5): x = S.hit('crash', None, .8); place(F, t, x, v * 1.2, .1)
def bell_ring(t, v=.25): place(F, t, tone(2200, .12, .06, ((1, 1), (1.5, .5), (2.4, .3))), v, -.2)
def scribble(t, d=.22, v=.16):
    x = bp(nz(d), 2500, 6000) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 11 * tt(d)))); place(F, t, x, v)
def stinger(t, v=.5):
    for inst, p, g in (('trumpet_stac', 'C6', .5), ('trumpet_stac', 'A5', .5), ('trombone_stac', 'F3', .6)): place(F, t, S.note(inst, p, .3, .85), v * g)
def snare_roll(t, d, v=.5):
    x = S.hit('snare', 'roll', .8); n = ns(d); reps = int(np.ceil(n / len(x))) + 1
    seg_ = np.tile(x, reps)[:n].copy(); seg_ *= np.linspace(.15, 1, n) ** 1.5; place(F, t, seg_, v)

for e in EV:
    t, k, v = e['t'], e['type'], e.get('v', 1.0)
    if k == 'tick': woodblock(t, 1200, .4)
    elif k == 'pop': pop_(t)
    elif k == 'poof': poof_(t)
    elif k == 'whoosh': whoosh_(t)
    elif k == 'boing': boing(t)
    elif k == 'slideUp': slide_whistle(t, 450, 1500, .4, .22)
    elif k == 'irisOpen': slide_whistle(t, 500, 1300, .45, .12)
    elif k == 'irisClose': slide_whistle(t, 1300, 450, .45, .13)
    elif k == 'scribble2': scribble(t)
    elif k == 'bookThud': thud(t, .45 * v, 120); woodblock(t, 380, .3 * v)
    elif k == 'gameBlip': place(F, t, np.sign(np.sin(2 * np.pi * [660, 880, 990, 523][int(t * 7) % 4] * tt(.07))) * dec(ns(.07), .05), .06, -.5)
    elif k == 'page': place(F, t, bp(nz(.12), 1500, 6000) * np.sin(np.linspace(0, np.pi, ns(.12))), .2)
    elif k == 'mark': place(F, t, bp(nz(.05), 1800, 5000) * dec(ns(.05), .02), .3); woodblock(t, 1500, .12)
    elif k == 'slide': place(F, t, bp(nz(.35), 800, 4000) * np.sin(np.linspace(0, np.pi, ns(.35))), .2)
    elif k == 'drumroll': snare_roll(t, e.get('d', 2), .55)
    elif k == 'paper': place(F, t, bp(nz(.5), 1500, 6000) * np.sin(np.linspace(0, np.pi, ns(.5))), .14)
    elif k == 'zip': slide_whistle(t, 600, 1400, .18, .12); place(F, t, bp(nz(.18), 2000, 7000) * dec(ns(.18), .08), .25)
    elif k == 'snap': place(F, t, hp(nz(.03), 2500) * dec(ns(.03), .006), .6)
    elif k == 'stamp': thud(t, .9, 70); woodblock(t, 300, .7); place(F, t, lp(nz(.2), 3000) * dec(ns(.2), .04), .5)
    elif k == 'gasp': slide_whistle(t, 700, 1700, .22, .2)
    elif k == 'cymbal': crash_(t)
    elif k == 'fanfare': pass  # a fanfarra já está na música
    elif k == 'confetti':
        for i in range(14): pop_(t + i * .06 + rng.uniform(0, .04), .12)
    elif k == 'cloth': place(F, t, bp(nz(.25), 600, 3000) * np.sin(np.linspace(0, np.pi, ns(.25))), .25); slide_whistle(t, 800, 1300, .2, .08)
    elif k == 'thud': thud(t, .5 * v, 110)
    elif k == 'latch': metal(t, 1600, .25, .05); woodblock(t + .08, 900, .3)
    elif k == 'march': thud(t, .18, 150); woodblock(t, 650, .12, .2)
    elif k == 'step': woodblock(t, 520, .22 * v, -.2); place(F, t, lp(nz(.04), 1500) * dec(ns(.04), .01), .15 * v)
    elif k == 'dreamUp':
        for i, f in enumerate([523, 659, 784, 1047]): place(F, t + i * .08, tone(f, .8, .3, ((1, 1), (3, .2))), .18)
    elif k == 'whistleBlow':
        d = .9; x = np.sin(2 * np.pi * 2900 * tt(d) + 3 * np.sin(2 * np.pi * 38 * tt(d))) * np.minimum(1, tt(d) / .02) * np.minimum(1, (d - tt(d)) / .08)
        x = x + .3 * bp(nz(d), 2500, 5000); place(F, t, x, .32)
    elif k == 'alarm':
        for i in range(int(e.get('d', 1) / .06)): bell_ring(t + i * .06, .3); metal(t + i * .06, 2600, .05, .03)
    elif k == 'salute': place(F, t, hp(nz(.04), 1500) * dec(ns(.04), .01), .5); thud(t, .25, 160)
    elif k == 'screech': slide_whistle(t, 1800, 900, .3, .18)
    elif k == 'pant': place(F, t, bp(nz(.18), 700, 2500) * np.sin(np.linspace(0, np.pi, ns(.18))), .22); place(F, t + .25, bp(nz(.15), 900, 2800) * np.sin(np.linspace(0, np.pi, ns(.15))), .18)
    elif k == 'sigh': slide_whistle(t, 900, 450, .7, .14)
    elif k == 'laugh':
        for i in range(6): place(F, t + i * .16, S.note('trumpet_mute', ['C5', 'A4', 'C5', 'A4', 'C5', 'F5'][i], .12, .7), .3)
    elif k == 'grunt': place(F, t, S.note('trombone_stac', 'F2', .15, .7), .35)
    elif k == 'drag': place(F, t, bp(nz(.3), 200, 1200) * np.sin(np.linspace(0, np.pi, ns(.3))), .25)
    elif k == 'snore':
        d = .9; x = bp(gliss(70, 90, d, 'saw'), 100, 900) * np.sin(np.linspace(0, np.pi, ns(d))); place(F, t, x, .3); slide_whistle(t + 1.0, 1400, 1700, .3, .08)
    elif k == 'twitch': woodblock(t, 1800, .2); boing(t, .1)
    elif k == 'stinger': stinger(t, .45)
    elif k == 'sparkle':
        for i in range(6): ding_(t + i * .07, .07, [2093, 2637, 3136, 4186][i % 4])
    elif k == 'ding': ding_(t, .25)
    elif k == 'logoHit': thud(t, .6, 70); crash_(t, .35)
    elif k == 'boomFar': thud(t, .35 * v, 55); place(F, t, lp(nz(.9), 700) * dec(ns(.9), .3), .25)
    elif k == 'boom': thud(t, .9, 50); place(F, t, lp(nz(1.4), 1500) * dec(ns(1.4), .35), .6); crash_(t, .2)
    elif k == 'snakeUp': slide_whistle(t, 300, 900, .5, .2)
    elif k == 'seaNight':
        d = e.get('d', 4); x = lp(nz(d), 500) * (0.6 + 0.4 * np.sin(2 * np.pi * .4 * tt(d))); place(F, t, x * np.minimum(1, tt(d) / .4) * np.minimum(1, (d - tt(d)) / .4), .25)
    elif k == 'bubble':
        for i in range(8): place(F, t + i * .07, np.sin(np.cumsum(np.linspace(300 + i * 40, 900 + i * 60, ns(.05)) / SR) * 2 * np.pi) * dec(ns(.05), .02), .15)
    elif k == 'torpedo': place(F, t, bp(nz(.55), 300, 2000) * np.linspace(.3, 1, ns(.55)), .3); slide_whistle(t, 900, 700, .5, .06)
    elif k == 'creak': place(F, t, bp(gliss(120, 80, .9, 'saw'), 150, 1500) * np.sin(np.linspace(0, np.pi, ns(.9))), .25)
    elif k == 'sinkGlug':
        for i in range(6): place(F, t + i * .18, np.sin(np.cumsum(np.linspace(500, 180, ns(.12)) / SR) * 2 * np.pi) * dec(ns(.12), .05), .25)
        slide_whistle(t, 900, 200, 1.0, .1)
    elif k == 'spin':
        for i in range(8): whoosh_(t + i * .09, .12, .18)
    elif k == 'shipHorn': place(F, t, (np.sin(2 * np.pi * 110 * tt(1.3)) + .5 * np.sin(2 * np.pi * 220 * tt(1.3)) + .3 * np.sin(2 * np.pi * 165 * tt(1.3))) * np.minimum(1, tt(1.3) / .1) * np.minimum(1, (1.3 - tt(1.3)) / .2), .2)
    elif k == 'wind':
        d = e.get('d', 3); x = bp(nz(d), 300, 1600) * (0.5 + 0.5 * np.sin(2 * np.pi * .7 * tt(d)) ** 2); place(F, t, x * np.minimum(1, tt(d) / .5) * np.minimum(1, (d - tt(d)) / .5), .22)
    elif k == 'slideDown': slide_whistle(t, 1300, 350, .5, .18)
    elif k == 'chatter': woodblock(t, 1900, .06)
    elif k == 'mg':
        for i in range(4): place(F, t + i * .05, hp(nz(.03), 400) * dec(ns(.03), .008), .14, .4)
    elif k == 'buzz': place(F, t, np.sign(np.sin(2 * np.pi * 110 * tt(.5))) * .5 * np.minimum(1, (.5 - tt(.5)) / .05), .12)
    elif k == 'flies':
        d = e.get('d', 2); x = np.sin(np.cumsum((220 + 30 * np.sin(2 * np.pi * 7 * tt(d))) / SR) * 2 * np.pi) * (0.5 + 0.5 * np.sin(2 * np.pi * 1.3 * tt(d))); place(F, t, bp(x, 150, 2000), .06)
    elif k == 'yuck': place(F, t, S.note('trombone', 'F2', .5, .7), .4); slide_whistle(t + .1, 600, 250, .35, .1)
    elif k == 'charge':
        for i in range(10): woodblock(t + i * .1, 500 + (i % 2) * 80, .2)
    elif k == 'bells':
        for i in range(int(e.get('d', 3) / .6)): place(F, t + i * .6, tone([660, 550][i % 2], 1.5, .6, ((1, 1), (2.4, .4), (4.1, .2))), .16, .4)
    elif k == 'cricket':
        for i in range(6): place(F, t + i * .12, np.sin(2 * np.pi * 4200 * tt(.06)) * np.sin(np.linspace(0, np.pi, ns(.06))), .05)

# ———————————— passe de trilha ótica (música + foley) ————————————
def optical(B):
    t = np.arange(N) / SR
    w = 1 + .0016 * np.sin(2 * np.pi * .6 * t) + .0006 * np.sin(2 * np.pi * 7 * t)
    idx = np.clip(np.cumsum(w) - w[0], 0, N - 1); i0 = idx.astype(int); fr = idx - i0; i1 = np.minimum(i0 + 1, N - 1)
    B = B[:, i0] * (1 - fr) + B[:, i1] * fr
    B = bp(B, 110, 6200)
    return np.tanh(B * 1.4) / 1.4
MUS = optical(MUS); F = optical(F)
BED = buf(); h = hp(rng.standard_normal(N), 2000) * .006; BED += np.stack([h, np.roll(h, 77)])
for i in range(int(DUR * 7)):
    tc = rng.uniform(0, DUR); place(BED, tc, hp(rng.standard_normal(ns(.004)), 1500) * dec(ns(.004), .001), rng.uniform(.02, .07), rng.uniform(-.6, .6))
clat = np.zeros(N); step = SR // 24
for i in range(0, N - 200, step): clat[i:i + 200] += lp(rng.standard_normal(200), 3000) * dec(200, .0015)
BED += np.stack([clat, clat]) * .012

# ———————————— VOZ ————————————
wav = os.path.join(HERE, 'out', 'voz48.wav'); os.makedirs(os.path.dirname(wav), exist_ok=True)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', os.path.join(HERE, 'narracao.mp3'), '-ac', '2', '-ar', str(SR), wav], check=True)
v, _ = sf.read(wav, dtype='float32'); V = np.zeros((2, N), np.float32); L = min(N, len(v)); V[:, :L] = v[:L].T
V = hp(V, 70)
amp = np.abs(V.mean(0)); win = ns(.05)
envv = np.convolve(amp, np.ones(win) / win, mode='same'); thr = np.percentile(envv[envv > 1e-4], 30)
on = (envv > thr).astype(float)
g = np.zeros(N); a_up, a_dn = np.exp(-1 / (SR * .03)), np.exp(-1 / (SR * .35)); y = 0.0
for i in range(0, N, 32):
    c = (a_up if on[i] > y else a_dn) ** 32; y = c * y + (1 - c) * on[i]; g[i:i + 32] = y
duck = 10 ** (-9 * g / 20)
vr = rms_db(V[:, np.abs(V.mean(0)) > 1e-4])
mr = rms_db(MUS[:, np.abs(MUS.mean(0)) > 1e-5]); fr_ = rms_db(F[:, np.abs(F.mean(0)) > 1e-5])
MUS *= 10 ** ((vr - 5 - mr) / 20); F *= 10 ** ((vr - 9 - fr_) / 20)
MIX = V + MUS * duck + F * (10 ** (-3 * g / 20)) + BED * 10 ** ((vr - 30 - rms_db(BED)) / 20)
pk = np.max(np.abs(MIX)); MIX = MIX / max(1.0, pk / .95)
sf.write(os.path.join(HERE, 'out', 'mix.wav'), MIX.T, SR, subtype='PCM_24')
print('ok mix.wav  voz', round(vr, 1), 'dB  musica', round(rms_db(MUS * duck), 1), 'foley', round(rms_db(F), 1), 'pico', round(float(pk), 2))
