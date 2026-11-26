# Trilha emocional feita em codigo (molde Caderno de Lendas 3D). Sem direitos, 0 credito.
# uso: python musica.py <trilha.json> <saida.wav>
# trilha.json = {"dur": 76.2, "secoes": [[t0, t1, "vibe"], ...], "impactos": [t, ...]}
# vibes: misterio | revelacao | cidade | tensao | correria | maravilha | militar | conspiracao | emocao | final
import sys, json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

CFG = json.load(open(sys.argv[1], encoding='utf-8')); OUT = sys.argv[2]
SR = 44100; DUR = CFG['dur']; rs = np.random.default_rng(7)
L = np.zeros(int(SR * (DUR + 4))); Rr = np.zeros_like(L)   # estereo

def t_(d): return np.arange(int(SR * d)) / SR
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f): return sosfilt(butter(2, f, 'low', fs=SR, output='sos'), x)
def hp(x, f): return sosfilt(butter(2, f, 'high', fs=SR, output='sos'), x)
def nf(n): return 440 * 2 ** ((n - 69) / 12)
def saw(f, t): return 2 * ((t * f) % 1) - 1
def add(t, s, g=1.0, pan=0.0):
    p = int(t * SR)
    if p < 0 or p >= len(L): return
    n = min(len(s), len(L) - p)
    L[p:p + n] += s[:n] * g * (1 - max(0, pan)); Rr[p:p + n] += s[:n] * g * (1 + min(0, pan))

# ---------- instrumentos ----------
def kick():
    t = t_(.4); f = 45 + 100 * np.exp(-t * 30); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
def snare(g=1):
    t = t_(.25); return (bp(rs.standard_normal(len(t)), 1500, 7000) * np.exp(-t * 20) * .6 + np.sin(2 * np.pi * 180 * t) * np.exp(-t * 25) * .4) * g
def taiko():
    t = t_(1.2); f = 60 + 40 * np.exp(-t * 12)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.5) + lp(rs.standard_normal(len(t)), 600) * np.exp(-t * 15) * .4)
def crash():
    t = t_(2.5); return hp(rs.standard_normal(len(t)), 4500) * np.exp(-t * 1.8) * .3
def tick():
    t = t_(.03); return hp(rs.standard_normal(len(t)), 3500) * np.exp(-t * 220) * .45
def celesta(n, d=1.6):   # caixinha de musica
    t = t_(d); f = nf(n)
    x = np.sin(2 * np.pi * f * t) + .4 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 4) + .15 * np.sin(2 * np.pi * 4.2 * f * t) * np.exp(-t * 9)
    return x * np.exp(-t * 2.4) * np.minimum(1, t / .002) * .3
def piano(n, d=2.5, g=1):
    t = t_(d); f = nf(n)
    x = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * (1.6 + k)) for k, a in ((1, 1), (2, .45), (3, .2), (4, .1)))
    return x * np.minimum(1, t / .003) * .32 * g
def cordas(notas, d, g=1, brilho=1800):   # naipe de cordas (saw desafinada + vibrato)
    t = t_(d); x = 0
    for n in notas:
        for k in (.997, 1, 1.004):
            f = nf(n) * k * (1 + .004 * np.sin(2 * np.pi * 5.2 * t + n)); x = x + saw(1, np.cumsum(f) / SR)
    env = np.minimum(1, t / .6) * np.minimum(1, (d - t) / .5).clip(0)
    return lp(x / (3 * len(notas)), brilho) * env * .3 * g
def tremolo(notas, d, g=1):   # cordas em tremolo (tensao)
    t = t_(d); return cordas(notas, d, g, 2600) * (.6 + .4 * np.sign(np.sin(2 * np.pi * 13 * t)))
def baixo(n, d, g=1):
    t = t_(d); f = nf(n); return lp(saw(f, t) * .5 + np.sin(2 * np.pi * f * t), 400) * np.minimum(1, t / .01) * np.exp(-t * 1.2) * .5 * g
def metais(notas, d, g=1):
    t = t_(d + .1); x = sum(saw(nf(n) * k, t) for n in notas for k in (1, 1.003))
    env = np.minimum(1, t / .05) * np.where(t < d, 1, np.exp(-(t - d) * 15)); return lp(x / (2 * len(notas)), 1500) * env * .35 * g
def theremin(n0, d, g=1):
    t = t_(d); f = nf(n0) * 2 ** (np.sin(2 * np.pi * .25 * t) * 3 / 12) * (1 + .012 * np.sin(2 * np.pi * 6 * t))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / .3) * np.minimum(1, (d - t) / .4).clip(0) * .2 * g
def drone(n, d, g=1):
    t = t_(d); x = sum(np.sin(2 * np.pi * nf(n) * k * t + k) for k in (1, 1.003, 2.0, 1.5))
    return lp(x, 500) * np.minimum(1, t / 1.0) * np.minimum(1, (d - t) / 1.0).clip(0) * .18 * g
def riser(d):
    t = t_(d); x = rs.standard_normal(len(t)); out = np.zeros(len(t))
    for i in range(0, len(t), 1024):
        fc = 300 + 7000 * (i / len(t)) ** 2; out[i:i + 1024] = bp(x[i:i + 1024], fc * .7, fc * 1.3)
    return out * (t / d) ** 2 * .3
def coracao(t0, t1, bpm=70, g=1):
    for t in np.arange(t0, t1, 60 / bpm):
        for dt, gg in ((0, 1), (.16, .65)):
            x = t_(.25); add(t + dt, np.sin(2 * np.pi * 48 * x) * np.exp(-x * 20) * gg, .7 * g)

# Lá menor: Am F C G / Am Dm E
AM, F_, C_, G_, DM, E_ = [57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [50, 53, 57], [52, 56, 59]

def misterio(a, b):    # caixinha de musica triste + drone
    add(a, drone(33, b - a + .5)); add(a, cordas([45, 52], b - a + .5, .5, 900))
    mel = [69, 72, 76, 74, 72, 71, 72, 69, 68, 69, 71, 64]
    for i, t in enumerate(np.arange(a, b, .42)): add(t, celesta(mel[i % len(mel)] + 12), .8, (-.3, .3)[i % 2])
def revelacao(a, b):  # golpe + metais heroicos-sombrios
    add(a, taiko(), 1.1); add(a, crash(), .8); add(a, metais([45, 52, 57], min(1.8, b - a)), .9)
    add(a, cordas(AM + [69], b - a, .9, 2500))
    if b - a > 2: add(a + 1.6, metais([41, 48, 53], b - a - 1.6), .7)
def cidade(a, b):     # pizzicato curioso + celesta (Varginha pacata, mas estranha)
    seq = [57, 64, 60, 64, 57, 65, 60, 65, 55, 62, 59, 62, 56, 64, 59, 64]
    for i, t in enumerate(np.arange(a, b, .3)):
        x = t_(.25); f = nf(seq[i % 16]); add(t, (np.sin(2 * np.pi * f * x) + .4 * np.sin(4 * np.pi * f * x)) * np.exp(-x * 18) * .3, 2.2, (-.4, .4)[i % 2])
    for i, t in enumerate(np.arange(a, b, 2.4)): add(t, cordas([AM, F_, C_, E_][i % 4], 2.5, 1.2, 1400))
def tensao(a, b):     # tremolo subindo meio tom + coracao acelerando
    d = b - a; k = 0
    for t in np.arange(a, b, 1.6):
        add(t, tremolo([45 + k, 52 + k, 57 + k], min(1.7, b - t), .7)); k += 1
    coracao(a, b, 80, .9); add(b - 1.4, riser(1.4), .7)
def correria(a, b):   # ostinato rapido + tambores
    for i, t in enumerate(np.arange(a, b, .15)):
        add(t, cordas([[57, 60, 64, 60][i % 4] + 12], .14, .9, 3000))
    for i, t in enumerate(np.arange(a, b, .3)): add(t, kick() if i % 2 == 0 else snare(.7), .8)
    add(a, taiko(), .9)
def maravilha(a, b):  # theremin + pad brilhante (OVNI)
    add(a, cordas([57, 61, 64, 68], b - a + .5, .7, 3500), 1, -.2); add(a, theremin(69, b - a), 2.2, .2)
    for i, t in enumerate(np.arange(a, b, .2)): add(t, celesta([81, 85, 88, 92][i % 4], .9), .25, (-.6, .6)[i % 2])
def militar(a, b):    # caixa marcial + metais graves em ostinato
    for i, t in enumerate(np.arange(a, b, .125)):
        if i % 8 in (0, 3, 4, 6, 7): add(t, snare(.55 if i % 8 else .9))
    for i, t in enumerate(np.arange(a, b, .5)): add(t, baixo([33, 33, 36, 35][i % 4], .5), 1.0)
    for i, t in enumerate(np.arange(a, b, 2)): add(t, metais([[45, 52], [41, 48], [43, 50], [40, 47]][i % 4], 1.8), .8); add(t, taiko(), .6)
def conspiracao(a, b):  # piano grave + relogio
    for i, t in enumerate(np.arange(a, b, .5)): add(t, tick(), .7, (-.5, .5)[i % 2])
    notas = [45, 48, 52, 51, 50, 48]
    for i, t in enumerate(np.arange(a, b, 1.0)): add(t, piano(notas[i % 6], 2.5), 1)
    add(a, drone(33, b - a), 1.2)
def emocao(a, b):     # piano + cordas cheias (reflexivo, arrepio)
    prog = [F_, C_, G_, AM]
    for i, t in enumerate(np.arange(a, b, 1.6)):
        ch = prog[i % 4]; add(t, cordas([n - 12 for n in ch] + [ch[0] + 12], 1.75, 1.5, 2400))
        for j, n in enumerate(ch + [ch[0] + 12, ch[1] + 12]): add(t + j * .2, piano(n + 12, 2.2, .8), 1, (-.3, .3)[j % 2])
        add(t, baixo(ch[0] - 24, 1.6), .9)
def final(a, b):      # golpe + acorde suspenso + caixinha sozinha no fim
    add(a, taiko(), 1.2); add(a, crash(), .7); add(a, cordas([45, 52, 57, 59, 64], b - a + 1.5, 1.0, 2000))
    for i, (n, dt) in enumerate(((76, .6), (74, 1.1), (72, 1.6), (71, 2.3), (69, 3.0))):
        if a + dt < b + 1: add(a + dt, celesta(n + 12, 2.5), 1.0, (-.3, .3)[i % 2])

VIBES = dict(misterio=misterio, revelacao=revelacao, cidade=cidade, tensao=tensao, correria=correria,
             maravilha=maravilha, militar=militar, conspiracao=conspiracao, emocao=emocao, final=final)
for a, b, v in CFG['secoes']: VIBES[v](a, b)
for t in CFG.get('impactos', []): add(t, taiko(), .5)

# reverb (sala grande) + master
ir = rs.standard_normal(int(SR * 2.2)) * np.exp(-np.linspace(0, 7, int(SR * 2.2))); ir = lp(ir, 5000); ir /= np.abs(ir).sum() ** .5 * 6
L2 = L + fftconvolve(L, ir)[:len(L)] * .5; R2 = Rr + fftconvolve(Rr, ir[::-1].copy())[:len(Rr)] * .5
st = np.stack([L2, R2], 1)[:int(SR * DUR)]
fade = int(SR * 1.2); st[-fade:] *= np.linspace(1, 0, fade)[:, None]
st = np.tanh(st / np.abs(st).max() * 1.3) * .89
wavfile.write(OUT, SR, (st * 32767).astype(np.int16)); print('trilha ok', DUR)
