"""Trilha original (big band anos 30, 120 BPM = 12 quadros por tempo) + foley sintetizado nos tempos de events.json
+ narração do Narrador (narracao.mp3) por cima, música abaixando ~8 dB sob a voz + passe de "trilha ótica" na música e no foley.
Instrumentos: VSCO 2 CE (CC0) via core/audio/sampler.py — amostras baixadas em samples/ (sh samples/dl.sh).
Saída: out/mix.wav (48 kHz estéreo)."""
import json, os, sys, subprocess
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.environ.get('LIB', os.environ.get('SHARINGAN_LEMO', ''))
sys.path.insert(0, LIB)
from core.audio import sampler as S  # noqa: E402
INST = os.path.join(HERE, 'samples', 'core', 'audio', 'instruments')
S.ROOT = INST; S.INDEX = os.path.join(INST, 'index.json'); S.seed(1930)

SR = 48000; DUR = 60.0; N = int(DUR * SR)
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
THEME = [  # tema original sincopado, 8 compassos (início em tempos, nota, duração em tempos)
    [(0, 'C5', .5), (.5, 'A4', .5), (1, 'C5', .5), (1.5, 'F5', 1.5), (3, 'E5', .5), (3.5, 'F5', .5)],
    [(0, 'F#5', .75), (1, 'A5', .5), (1.5, 'F#5', .5), (2, 'D5', 1.5), (3.5, 'C5', .5)],
    [(0, 'B4', .5), (.5, 'D5', .5), (1, 'G5', .5), (1.5, 'F5', .5), (2, 'D5', .5), (2.5, 'B4', .5), (3, 'G4', 1)],
    [(0, 'C5', .5), (.5, 'E5', .5), (1, 'G5', .5), (1.5, 'Bb5', 1.5), (3, 'A5', .5), (3.5, 'G5', .5)],
    [(0, 'A5', 1.5), (1.5, 'F5', .5), (2, 'C5', 1), (3, 'A4', .5), (3.5, 'C5', .5)],
    [(0, 'D5', .5), (.5, 'F5', .5), (1, 'Bb5', 1), (2, 'A5', .5), (2.5, 'F5', .5), (3, 'D5', 1)],
    [(0, 'E5', .5), (.5, 'G5', .5), (1, 'C6', .5), (1.5, 'Bb5', .5), (2, 'G5', .5), (2.5, 'E5', .5), (3, 'C5', 1)],
    [(0, 'F5', 1), (1, 'C5', .5), (1.5, 'A4', .5), (2, 'F4', 1.5)],
]
def bt(bar, beat): return bar * BAR + beat * BEAT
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
        if lead: theme(bar, tb0 + i, lead, vel, k, lgain)

# 0–2 s: piano stride sozinho
stride(0, 'F', .5)
# 2–14: banda (tuba, piano, vassourinha, clarinete com o tema)
band(1, 5, 0, 'clarinet', vel=.62)
band(5, 7, 4, 'trumpet', vel=.6, lgain=.8)
# 14–20: moldes — mais leve, trompete com surdina, claves nas colcheias (máquina de escrever)
band(7, 10, 6, 'trumpet_mute', vel=.55, layers=('piano', 'tuba'))
for bar in range(7, 10):
    for e in range(8): hit('drums', 'claves', None, bar * BAR + e * BEAT / 2, .35 if e % 2 else .5, .35, .3)
# 20–24: escada — modulação para Sol, arpejos subindo
band(10, 12, 4, 'trumpet', k=2, vel=.66, layers=('piano', 'tuba', 'brush'), lgain=.8)
for i, p in enumerate(['C4', 'E4', 'G4', 'Bb4', 'C5', 'E5', 'G5', 'Bb5']):
    nt('brass', 'trombone_stac', p, bt(10, i * .5) + .0, BEAT * .4, .55, .5, -.3, 2)
for i, p in enumerate(['F4', 'A4', 'C5', 'F5', 'A5', 'C6']): nt('brass', 'trumpet_stac', p, 22.7 + i * .04, .5, .7, .5, .25, 2)   # CINEMATOGRÁFICA
# 24–31: roda — tema na surdina (wah-wah)
band(12, 16, 0, 'trumpet_mute', vel=.6)
# parada seca em 31,0 (até 32,0): zera tudo depois
STOP0, STOP1 = 31.0, 32.0
# 32–36: clarinete triste (ré menor)
SAD = [[(0, 'A4', 1), (1, 'F4', 1), (2, 'E4', 1.5), (3.5, 'D4', .5)], [(0, 'C#4', 2), (2, 'E4', 1), (3, 'A4', 1)]]
for i, bar in enumerate((16, 17)):
    for b0, p, d in SAD[i]: nt('lead', 'clarinet', p, bt(bar, b0), d * BEAT * .95, .5, 1.0, -.05)
    ch = ['Dm', 'A7'][i]
    for b in (0, 2): nt('bass', 'tuba_stac', tr(CH[ch][0], 12) if b == 0 else tr(CH[ch][1], 12), bt(bar, b), .3, .4, 1.1)
    for p in CH[ch][2]: nt('piano', 'upright', p, bt(bar, 1), 1.2, .35, .5, .1, 12)
# 36–38: subida otimista
for i, p in enumerate(['C4', 'E4', 'G4', 'Bb4', 'C5', 'E5', 'G5', 'Bb5']): nt('brass', 'trumpet_stac', p, bt(18, i * .5), .25, .5 + i * .03, .55, .2)
for b in (0, 2): nt('bass', 'tuba_stac', 'C3' if b == 0 else 'G2', bt(18, b), .3, .55, 1.2)
# 38–50: banda cheia, trompete no tema, contratempo
band(19, 25, 0, 'trumpet', vel=.68, layers=('piano', 'tuba', 'back'), lgain=.85)
for bar in range(19, 25): theme(bar, bar - 19, 'clarinet_stac', .45, 12, .35, 'brass', -.3, stac=True)
# 50–52: modo automático — piano staccato + claves
for bar in (25,):
    stride(bar, 'F', .5); oompah(bar, 'F', .55)
    for e in range(8): hit('drums', 'claves', None, bar * BAR + e * BEAT / 2, .5, .35, -.2)
# 52–54: break de bateria (CTA)
for bar in (26,):
    for b in range(4): hit('drums', 'bass_drum', None, bt(bar, b), .6, .7); hit('drums', 'cowbell', None, bt(bar, b + .5), .45, .3, .3)
    for b in (1, 3): hit('drums', 'snare', 'on', bt(bar, b), .65, .5)
    for b, p in enumerate(['F2', 'A2', 'C3', 'D3']): nt('bass', 'tuba_stac', p, bt(bar, b), .35, .6, 1.2)
# 54–56,5: dúvida — clarinete perguntando, piano em pizz
for i, (b0, p, d) in enumerate([(0, 'C5', .5), (.5, 'D5', .5), (1, 'E5', 1), (3, 'G5', 1.5)]): nt('lead', 'clarinet', p, bt(27, b0), d * BEAT, .5, .9)
for b in range(0, 4, 2): nt('piano', 'upright', 'C4', bt(27, b), .3, .35, .5, 0, 0); nt('piano', 'upright', 'G3', bt(27, b + 1), .3, .3, .5)
nt('lead', 'clarinet', 'A5', bt(28, 0), .5 * BEAT * 2, .45, .9)
# 56,5–57: rufo de caixa crescendo
x = S.hit('snare', 'roll', .8)
seg_ = np.tile(x, 3)[:ns(.52)].copy(); seg_ *= np.linspace(.2, 1, len(seg_)); place(M['drums'], 56.5, seg_, .6)
# 57–57,62: tutti dançando (tema rápido)
band(28, 29, 6, 'trumpet', vel=.75, layers=('piano', 'tuba', 'back'))
# "SIM" 57,62: acorde de banda + segura até a íris
for inst, ps, g in (('trumpet', ['F5', 'A5', 'C6'], .6), ('trombone', ['F3', 'C4', 'A4'], .6), ('clarinet', ['F5', 'C6'], .5), ('tuba_stac', ['F2'], 1.3)):
    for p in ps: nt('brass', inst, p, 57.62, 1.6 if inst != 'tuba_stac' else .5, .78, g)
for p in ['F2', 'C3', 'F3', 'A3', 'C4', 'F4']: nt('piano', 'upright', p, 57.62, 1.5, .7, .7)
# FIM: "ta-dá" de dois toques
for i, (p, d) in enumerate([('C5', .18), ('F5', .5)]):
    for inst, k, g in (('trumpet', 0, .6), ('trombone', -12, .5), ('clarinet', 12, .4)): nt('brass', inst, p, 59.38 + i * .2, d, .8, g, 0, k)
    nt('bass', 'tuba_stac', 'F2' if i else 'C2', 59.38 + i * .2, .3, .7, 1.3)

MUS = sum(M.values())
# parada seca: silêncio total (inclusive caudas) de 31,0 a 32,0; fim da banda antes da íris fechar
def cut(B, t0, t1, fo=.015):
    i0, i1 = int(t0 * SR), int(t1 * SR); f = ns(fo)
    B[:, i0:i0 + f] *= np.linspace(1, 0, f); B[:, i0 + f:i1] = 0
cut(MUS, STOP0, STOP1)
i_end = int(59.3 * SR); MUS[:, i_end:int(59.36 * SR)] = 0
MUS[:, int(56.5 * SR) - ns(.02):int(56.5 * SR)] *= np.linspace(1, .4, ns(.02))

# ———————————— FOLEY ————————————
F = buf()
def tone(f, d, tau, partials=((1, 1),), vib=0):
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
def pop_(t, v=.35): x = np.sin(np.cumsum(np.linspace(900, 300, ns(.06)) / SR) * 2 * np.pi) * dec(ns(.06), .02); place(F, t, x, v)
def poof_(t, v=.5): place(F, t, lp(nz(.55), 2200) * dec(ns(.55), .14), v); place(F, t, np.sin(np.cumsum(np.linspace(160, 50, ns(.4)) / SR) * 2 * np.pi) * dec(ns(.4), .12), v * .8)
def whoosh_(t, d=.4, v=.35):
    x = bp(nz(d), 500, 3500) * np.sin(np.linspace(0, np.pi, ns(d))) ** 2; place(F, t, x, v, -.3); place(F, t + .03, x, v * .7, .3)
def metal(t, f=420, v=.4, tau=.25): place(F, t, tone(f, .8, tau, ((1, 1), (2.76, .6), (5.4, .4), (8.9, .2))), v)
def ding_(t, v=.3, f=1760): place(F, t, tone(f, 1.2, .35, ((1, 1), (2.0, .3), (3.0, .15))), v)
def snip_(t, v=.45): place(F, t, hp(nz(.05), 3000) * dec(ns(.05), .01), v); place(F, t + .01, tone(3200, .08, .02), v * .3)
def ratchet(t, v=.3):
    for i in range(4): place(F, t + i * .03, hp(nz(.015), 2000) * dec(ns(.015), .004), v * (1 - i * .15))
def thud(t, v=.6, f=90): place(F, t, np.sin(np.cumsum(np.linspace(f * 1.6, f * .7, ns(.3)) / SR) * 2 * np.pi) * dec(ns(.3), .08), v); place(F, t, lp(nz(.12), 1200) * dec(ns(.12), .03), v * .6)
def crash_(t, v=.5): x = S.hit('crash', None, .8); place(F, t, x, v * 1.2, .1)
def bell_ring(t, v=.25): place(F, t, tone(2200, .12, .06, ((1, 1), (1.5, .5), (2.4, .3))), v, -.2)
def creak_(t, v=.25):
    d = .35; x = gliss(120, 90, d, 'saw'); x = bp(x, 400, 1600) * np.sin(np.linspace(0, np.pi, ns(d))); place(F, t, x, v)
def scribble(t, d=.45, v=.25):
    x = bp(nz(d), 2500, 6000) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 9 * tt(d)))); place(F, t, x, v)
def stinger(t, v=.5):
    for inst, p, g in (('trumpet_stac', 'C6', .5), ('trumpet_stac', 'A5', .5), ('trombone_stac', 'F3', .6)): place(F, t, S.note(inst, p, .3, .85), v * g)
def xylo(t, f, v=.4): place(F, t, tone(f, .5, .14, ((1, 1), (3.93, .3), (9.5, .08))), v)

for e in EV:
    t, k = e['t'], e['type']
    if k == 'tick': woodblock(t, 1200, .45)
    elif k == 'lid': woodblock(t, 700, .35); metal(t + .02, 900, .12, .08)
    elif k == 'blink': woodblock(t, 1600, .2)
    elif k == 'puff': place(F, t, lp(nz(.3), 1500) * dec(ns(.3), .1), .3); slide_whistle(t, 500, 1100, .35, .18)
    elif k == 'pop': pop_(t)
    elif k == 'rattle':
        for i in range(10): metal(t + i * .045, 600 + 80 * (i % 3), .12, .03)
    elif k == 'poof': poof_(t)
    elif k == 'slideUp': slide_whistle(t, 450, 1500, .4, .22)
    elif k == 'slideDown': slide_whistle(t, 1500, 380, .22, .25)
    elif k == 'stretch' or k == 'stretchLong':
        d = .35 if k == 'stretch' else .4; x = bp(gliss(110, 170, d, 'saw'), 300, 1400) * np.sin(np.linspace(0, np.pi, ns(d))); place(F, t, x, .25)
    elif k == 'snapStrip': place(F, t, hp(nz(.04), 1500) * dec(ns(.04), .01), .5); boing(t, .15)
    elif k == 'crank': ratchet(t)
    elif k == 'snip': snip_(t)
    elif k == 'hatpop': pop_(t, .3); woodblock(t + .02, 1500, .2)
    elif k == 'ding': ding_(t)
    elif k == 'grab': place(F, t, lp(nz(.06), 2000) * dec(ns(.06), .015), .3)
    elif k == 'boing': boing(t)
    elif k == 'stinger': stinger(t)
    elif k == 'drawer': woodblock(t, 380, .5); place(F, t, lp(nz(.2), 900) * dec(ns(.2), .06), .4)
    elif k == 'paper': place(F, t, bp(nz(.5), 1500, 6000) * np.sin(np.linspace(0, np.pi, ns(.5))), .12)
    elif k == 'zip': slide_whistle(t, 600, 1400, .18, .12); place(F, t, bp(nz(.18), 2000, 7000) * dec(ns(.18), .08), .25)
    elif k == 'key': place(F, t, tone(2600, .05, .006, ((1, 1), (1.7, .5))) + .4 * hp(nz(.05), 3000) * dec(ns(.05), .005), .28, rng.uniform(-.3, .3))
    elif k == 'bell': ding_(t, .25, 2350)
    elif k == 'creak': creak_(t)
    elif k == 'land': thud(t, .45, 110); woodblock(t, 500, .3)
    elif k == 'xylo':
        for i, f in enumerate([523, 659, 784] if e.get('n') == 0 else [587, 740, 880, 1175]): xylo(t + i * .07, f, .35)
    elif k == 'clap': place(F, t, hp(nz(.05), 800) * dec(ns(.05), .012), .9); woodblock(t, 900, .5)
    elif k == 'cymbal': crash_(t)
    elif k == 'gear': metal(t, 260, .18, .06); place(F, t, hp(nz(.03), 1500) * dec(ns(.03), .008), .2)
    elif k == 'whoosh': whoosh_(t)
    elif k == 'catch': place(F, t, lp(nz(.05), 3000) * dec(ns(.05), .012), .4)
    elif k == 'fanfareSmall':
        for i, p in enumerate(['C5', 'F5', 'A5']): place(F, t + i * .09, S.note('trumpet_stac', p, .2, .7), .35)
    elif k == 'unspool':
        for i in range(14): place(F, t + i * .04, hp(nz(.02), 2500) * dec(ns(.02), .006), .25)
        slide_whistle(t, 900, 300, .55, .18)
    elif k == 'whistleFall': slide_whistle(t, 1700, 600, .6, .2)
    elif k == 'plaft': thud(t, .9, 80); woodblock(t, 300, .8); metal(t, 340, .35, .2); place(F, t, lp(nz(.25), 4000) * dec(ns(.25), .05), .6)
    elif k == 'stars':
        for i in range(6): ding_(t + i * .12, .08, [2093, 2637, 3136][i % 3])
    elif k == 'erase': place(F, t, bp(nz(.5), 600, 2500) * (.6 + .4 * np.sin(2 * np.pi * 14 * tt(.5))), .3)
    elif k == 'spinSwish': whoosh_(t, .18, .3)
    elif k == 'scribble': scribble(t)
    elif k == 'snap': place(F, t, hp(nz(.03), 2500) * dec(ns(.03), .006), .7)
    elif k == 'bulb': ding_(t, .3, 2093); ding_(t + .06, .2, 3136)
    elif k == 'catchTing': metal(t, 1400, .3, .3)
    elif k == 'spinLoop':
        for i in range(4): whoosh_(t + i * .14, .12, .1)
    elif k == 'inflate': slide_whistle(t, 300, 900, .3, .22); pop_(t + .3, .3)
    elif k == 'book': woodblock(t, 520, .25, -.4); woodblock(t + .5, 480, .2, .4)
    elif k == 'shove': creak_(t, .3); whoosh_(t + .1, .4, .3)
    elif k == 'crashFar': thud(t, .3, 140); metal(t + .05, 500, .15, .3)
    elif k == 'cardOut': pop_(t, .25); slide_whistle(t, 700, 1300, .15, .1)
    elif k == 'toss': whoosh_(t, .5, .35)
    elif k == 'ring': bell_ring(t)
    elif k == 'pickup': place(F, t, lp(nz(.08), 2000) * dec(ns(.08), .02), .5); metal(t + .02, 1800, .12, .05)
    elif k == 'shade': place(F, t, bp(nz(.45), 800, 3000) * np.sin(np.linspace(0, np.pi, ns(.45))) ** .5, .2); slide_whistle(t, 1200, 500, .45, .12)
    elif k == 'thud': thud(t, .45, 120)
    elif k == 'irisClose': slide_whistle(t, 1400, 500, .6, .15)
    elif k == 'irisSnap': place(F, t, hp(nz(.04), 1000) * dec(ns(.04), .01), .6); woodblock(t, 800, .4)

# ———————————— passe de trilha ótica (música + foley) ————————————
def optical(B):
    t = np.arange(N) / SR
    w = 1 + .0016 * np.sin(2 * np.pi * .6 * t) + .0006 * np.sin(2 * np.pi * 7 * t)
    idx = np.clip(np.cumsum(w) - w[0], 0, N - 1); i0 = idx.astype(int); fr = idx - i0; i1 = np.minimum(i0 + 1, N - 1)
    B = B[:, i0] * (1 - fr) + B[:, i1] * fr
    B = bp(B, 110, 6200)
    return np.tanh(B * 1.4) / 1.4
MUS = optical(MUS); F = optical(F)
# chiado + estalos + matraca do projetor (24 Hz) — o único som dentro do silêncio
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
duck = 10 ** (-8 * g / 20)
vr = rms_db(V[:, np.abs(V.mean(0)) > 1e-4])
mr = rms_db(MUS[:, np.abs(MUS.mean(0)) > 1e-5]); fr_ = rms_db(F[:, np.abs(F.mean(0)) > 1e-5])
MUS *= 10 ** ((vr - 4 - mr) / 20); F *= 10 ** ((vr - 8 - fr_) / 20)
MIX = V + MUS * duck + F * (10 ** (-3 * g / 20)) + BED * 10 ** ((vr - 30 - rms_db(BED)) / 20)
pk = np.max(np.abs(MIX)); MIX = MIX / max(1.0, pk / .95)
sf.write(os.path.join(HERE, 'out', 'mix.wav'), MIX.T, SR, subtype='PCM_24')
print('ok mix.wav  voz', round(vr, 1), 'dB  musica', round(rms_db(MUS * duck), 1), 'foley', round(rms_db(F), 1), 'pico', round(float(pk), 2))
