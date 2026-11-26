"""Trilha + efeitos + mix: valsa de circo chiptune original (ré menor, 3/4, 150 BPM), batalha 4/4 168 BPM, foley sintetizado
nos tempos de events.json, narração narracao.mp3 por cima com a música abaixando sob a voz. Saída: out/mix.wav (48 kHz estéreo)."""
import json, os, subprocess, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__))
EVJ = json.load(open(os.path.join(HERE, 'events.json'), encoding='utf-8'))
SR = 48000; DUR = 60.0; N = int(DUR * SR)
rng = np.random.default_rng(7)

NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def midi(n):
    if isinstance(n, (int, float)): return n
    k = NAMES[n[0]]; i = 1
    while i < len(n) and n[i] in '#b': k += 1 if n[i] == '#' else -1; i += 1
    return k + 12 * (int(n[i:]) + 1)
def hz(n): return 440.0 * 2 ** ((midi(n) - 69) / 12)
def ns(d): return max(1, int(round(d * SR)))
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=-1)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=-1)
def phase(f0, n, vib=0.0, glide=None):
    t = np.arange(n) / SR; f = np.full(n, float(f0))
    if glide is not None: f = f0 * (glide / f0) ** (t / max(1e-6, n / SR))
    if vib: f = f * (1 + vib * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - .2) / .3, 0, 1))
    return np.cumsum(f / SR) % 1.0
def pulse(f, d, duty=.5, **kw): ph = phase(f, ns(d), **kw); return np.where(ph < duty, 1.0, -1.0) - (2 * duty - 1)
TRI32 = np.concatenate([np.arange(15, -1, -1), np.arange(0, 16)]) / 7.5 - 1
def tri(f, d, **kw): ph = phase(f, ns(d), **kw); return TRI32[(ph * 32).astype(int) % 32]
WAVE = np.array([8, 11, 13, 14, 15, 15, 14, 13, 11, 9, 8, 7, 6, 6, 7, 8, 8, 7, 5, 3, 2, 1, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8]) / 7.5 - 1
def wave(f, d, **kw): ph = phase(f, ns(d), **kw); return WAVE[(ph * 32).astype(int) % 32]
def _lfsr(short):
    reg, out = 1, np.empty(93 if short else 32767)
    for i in range(len(out)):
        b = (reg ^ (reg >> (6 if short else 1))) & 1; reg = (reg >> 1) | (b << 14); out[i] = reg & 1
    return out * 2 - 1
LF_L, LF_S = _lfsr(False), _lfsr(True)
def noise(d, rate=12000, short=False): tab = LF_S if short else LF_L; return tab[(np.arange(ns(d)) * rate / SR).astype(int) % len(tab)]
def env(n, a=.005, d=.08, s=.7, r=.06, steps=0):
    n = int(n); t = np.arange(n) / SR; dur = n / SR
    e = np.where(t < a, t / max(a, 1e-6), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-6))) * np.clip((dur - t) / max(r, 1e-6), 0, 1)
    return np.round(e * steps) / steps if steps else e
def dec(n, tau): return np.exp(-np.arange(int(n)) / SR / tau)
def fm(f, d, ratio, i0, i1, tau):
    t = np.arange(ns(d)) / SR; idx = i1 + (i0 - i1) * np.exp(-t / tau); return np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * ratio * t))
def buf(): return np.zeros((2, N))
def place(B, t, sig, vol=1.0, pan=0.0):
    i = int(round(t * SR)); sig = np.asarray(sig) * vol
    if i >= N or len(sig) == 0: return
    if i < 0: sig = sig[-i:]; i = 0
    j = min(N, i + len(sig)); s = sig[:j - i]
    B[0, i:j] += s * np.cos((pan + 1) * np.pi / 4) * 1.414; B[1, i:j] += s * np.sin((pan + 1) * np.pi / 4) * 1.414
def mask(B, t0, t1, fin=.01, fout=.01):
    t = np.arange(N) / SR; m = np.clip((t - t0) / max(fin, 1e-6), 0, 1) * np.clip((t1 - t) / max(fout, 1e-6), 0, 1); m[(t < t0) | (t >= t1)] = 0
    return B * m
def echo(B, taps=(.18, .27, .37), gains=(.45, .35, .28), fb=.38, lpf=3000, mix=.4):
    x = B.mean(0); L = len(x); out = np.zeros((2, L)); w = lp(x, lpf)
    for k, (tp, g) in enumerate(zip(taps, gains)):
        d = int(tp * SR); y = np.zeros(L); y[d:] = w[:L - d] * g
        y2 = np.zeros(L); d2 = d * 2; y2[d2:] = w[:L - d2] * g * fb
        out[k % 2] += y + y2
    return B + mix * out
def rms_db(x): return 20 * np.log10(np.sqrt(np.mean(x ** 2) + 1e-20))

def chord(root, kind):
    r = midi(root); return [r + k for k in {'maj': [0, 4, 7], 'min': [0, 3, 7], 'dom': [0, 4, 7, 10]}[kind]]

# ——— Valsa do circo (tema original) ———
BPM = 150; BT = 60 / BPM; BAR = 3 * BT
PROG_MIN = [('D3', 'min'), ('G3', 'min'), ('A3', 'dom'), ('D3', 'min'), ('D3', 'min'), ('A#2', 'maj'), ('A3', 'dom'), ('D3', 'min')]
MEL_MIN = [[('A4', 1), ('D5', 1), ('F5', 1)], [('G5', 2), ('F5', 1)], [('E5', 1), ('C#5', 1), ('E5', 1)], [('D5', 3)],
           [('A4', 1), ('D5', 1), ('F5', 1)], [('A#5', 2), ('A5', 1)], [('G5', 1), ('E5', 1), ('C#5', 1)], [('D5', 3)]]
PROG_MAJ = [('D3', 'maj'), ('G3', 'maj'), ('A3', 'dom'), ('D3', 'maj'), ('D3', 'maj'), ('B2', 'min'), ('A3', 'dom'), ('D3', 'maj')]
MEL_MAJ = [[('A4', 1), ('D5', 1), ('F#5', 1)], [('G5', 2), ('F#5', 1)], [('E5', 1), ('C#5', 1), ('E5', 1)], [('D5', 3)],
           [('A4', 1), ('D5', 1), ('F#5', 1)], [('B5', 2), ('A5', 1)], [('G5', 1), ('E5', 1), ('C#5', 1)], [('D5', 3)]]

def waltz(t0, t1, layers=('box', 'bass', 'lead', 'hat'), major=False, vol=1.0, lead='pulse', bar0=0):
    B = buf(); prog, mel = (PROG_MAJ, MEL_MAJ) if major else (PROG_MIN, MEL_MIN)
    k = 0; t = t0
    while t < t1 - 1e-6:
        bi = (k + bar0) % 8; r, kd = prog[bi]; tones = chord(r, kd)
        if 'box' in layers:     # caixinha de música: arpejo em colcheias (pulso 12,5 %)
            pat = [0, 1, 2, 1, 2, 1]
            for j in range(6):
                m = tones[pat[j] % len(tones)] + 12 + (12 if j == 2 else 0); d = BT / 2
                sig = (pulse(hz(m), .3, .125) * .35 + np.sin(2 * np.pi * hz(m + 12) * np.arange(ns(.3)) / SR) * .5) * dec(ns(.3), .1)
                place(B, t + j * d, sig, .09 * vol, pan=(-.35 if j % 2 else .35))
        if 'bass' in layers:    # oom-pah-pah: baixo triangular + acorde em pulso 25 %
            place(B, t, tri(hz(midi(r) - 12), BT * .9) * env(ns(BT * .9), .004, .15, .6, .04), .34 * vol)
            for j in (1, 2):
                for m in tones: place(B, t + j * BT, pulse(hz(m + 12), BT * .45, .25) * env(ns(BT * .45), .003, .05, .35, .03, steps=15), .035 * vol, pan=.15)
        if 'hat' in layers:
            for j in range(3): place(B, t + j * BT, hp(noise(.04, 22000, short=True), 5000) * dec(ns(.04), .012), .07 * vol, pan=.3)
            place(B, t, lp(noise(.09, 3000), 1500) * dec(ns(.09), .03), .16 * vol)
        if 'lead' in layers:
            bt = 0
            for n, beats in mel[bi]:
                d = beats * BT * .95
                sig = (wave(hz(n), d, vib=.006) if lead == 'wave' else pulse(hz(n), d, .25, vib=.006)) * env(ns(d), .006, .2, .7, .08)
                place(B, t + bt * BT, sig, .13 * vol, pan=-.05); bt += beats
        t += BAR; k += 1
    return mask(B, t0, t1, .01, .03)

def battle(t0, t1, vol=1.0):
    b = 60 / 168; e = b / 2; B = buf(); roots = ['D2', 'D2', 'A#1', 'C2', 'D2', 'D2', 'A#1', 'A1']
    t = t0; k = 0
    while t < t1:
        r = roots[(k // 8) % 8]; n = midi(r) + (12 if k % 2 else 0)
        place(B, t, fm(hz(n), e * .95, 1.0, 5.0, .4, .05) * dec(ns(e * .95), .12), .3 * vol, -.1)
        if k % 2 == 0:
            beat = (k // 2) % 4
            if beat in (0, 2): place(B, t, np.sin(2 * np.pi * np.cumsum(60 + 120 * np.exp(-np.arange(ns(.18)) / SR / .03)) / SR) * dec(ns(.18), .07), .5 * vol)
            else: place(B, t, (lp(noise(.16, 20000), 7000) * .8) * dec(ns(.16), .05), .3 * vol, .1)
        place(B, t, hp(noise(.03, 30000, short=True), 6000) * dec(ns(.03), .01), .08 * vol, .4)
        t += e; k += 1
    mel = ['D5', 'F5', 'A5', 'G5', 'F5', 'E5', 'F5', 'D5', 'A#4', 'D5', 'F5', 'E5', 'C#5', 'E5', 'A5', 'G5']
    t = t0; i = 0
    while t < t1:
        n = mel[i % 16]; d = b * .9
        for det, pan in [(0, -.25), (.004, .25)]: place(B, t, pulse(hz(n) * (1 + det), d, .25) * env(ns(d), .004, .1, .7, .03), .09 * vol, pan)
        t += b; i += 1
    return mask(echo(B, mix=.25), t0, t1, .005, .004)

M = buf()
M += waltz(0.0, 2.24, ('box',), vol=.8)
M += waltz(2.24, 5.6, ('box', 'bass', 'lead'), bar0=0)
M += waltz(5.6, 13.2, ('box', 'bass', 'lead', 'hat'), lead='wave', bar0=3)
M += lp(waltz(13.45, 23.0, ('box', 'bass'), major=True, vol=.75), 3500)                 # menu: mais leve, maior
M += waltz(23.68, 27.6, ('box', 'bass', 'hat'), vol=.9)                                   # loop; corta antes do encontro
M += battle(28.55, 33.72)                                                                 # batalha; corta no SELECT
M += waltz(35.9, 38.0, ('box', 'bass', 'lead'), major=True, vol=.8)                       # depois do level up
M += waltz(38.2, 42.14, ('box', 'bass', 'hat'), vol=.85, bar0=4)
M += waltz(43.5, 51.2, ('box', 'bass', 'lead', 'hat'), lead='wave', bar0=0)               # bastidores: tema cheio
M += waltz(51.24, 54.1, ('box',), major=True, vol=.9)
M += lp(waltz(54.3, 57.2, ('box', 'bass', 'lead'), vol=.8), 1400)                         # final abafado (mundo apagado)
M += waltz(57.62, 60.0, ('box', 'bass', 'lead', 'hat'), major=True, lead='wave', bar0=0)  # SIM: banda cheia em ré maior
# riser do status (40.5 → 42.14)
d = 42.14 - 40.5; n_ = ns(d); tt_ = np.arange(n_) / SR; f = 200 * (1600 / 200) ** (tt_ / d)
place(M, 40.5, np.where((np.cumsum(f / SR) % 1) < .25, 1., -1.) * (tt_ / d) ** 2, .07)
# troca de eras 9.38–10.62: fidelidade segue a paleta
def degrade(B, t0, t1, mode):
    i, j = int(t0 * SR), int(t1 * SR); seg = B[:, i:j].copy()
    if mode == 'gb':
        m = seg.mean(0); r = SR / 11025; idx = (np.floor(np.arange(len(m)) / r) * r).astype(int); m = np.round(m[idx] * 8) / 8; seg = np.stack([m, m])
    elif mode == 'nes': m = seg.mean(0); m = np.round(m * 24) / 24; seg = np.stack([m, m])
    elif mode == 'faded': seg = lp(seg, 900) * .8
    elif mode == 'c4': r = SR / 6000; idx = (np.floor(np.arange(seg.shape[1]) / r) * r).astype(int); seg = seg[:, idx]
    elif mode == 'duo': seg = seg * .25
    B[:, i:j] = seg
for a, b_, md in [(9.38, 9.64, 'gb'), (9.64, 9.84, 'nes'), (9.84, 10.08, 'faded'), (10.08, 10.32, 'c4'), (10.32, 10.62, 'duo')]: degrade(M, a, b_, md)
M = echo(M, mix=.3)

# ——— Foley sintetizado ———
S = buf()
def blip(t, n='C6', d=.05, v=.18, duty=.25): place(S, t, pulse(hz(n), d, duty) * env(ns(d), .001, .03, .5, .01), v)
def sfx(e):
    t, k = e['t'], e['type']
    if k == 'step': place(S, t, lp(noise(.05, 4000), 1200) * dec(ns(.05), .015), .22, pan=-.2); place(S, t + .18, lp(noise(.05, 4000), 900) * dec(ns(.05), .015), .05, .2)
    elif k == 'pop': blip(t, 'G6', .04, .12, .5); blip(t + .04, 'C7', .05, .1, .5)
    elif k == 'spot': place(S, t, lp(noise(.12, 8000), 2500) * dec(ns(.12), .03), .45); place(S, t, np.sin(2 * np.pi * 70 * np.arange(ns(.25)) / SR) * dec(ns(.25), .08), .4)
    elif k == 'chime':
        for i, n in enumerate(['A5', 'D6', 'F6', 'A6']): place(S, t + i * .06, (np.sin(2 * np.pi * hz(n) * np.arange(ns(.6)) / SR) + .3 * tri(hz(n) * 2, .6)) * dec(ns(.6), .2), .1, (-.4, -.1, .1, .4)[i])
    elif k == 'rub': place(S, t, hp(noise(.08, 9000), 2000) * env(ns(.08), .02, .03, .4, .03), .1, .1)
    elif k == 'poof': place(S, t, lp(noise(.5, 10000), 2500) * dec(ns(.5), .15), .5); place(S, t, np.sin(2 * np.pi * np.cumsum(np.linspace(140, 40, ns(.4))) / SR) * dec(ns(.4), .12), .5)
    elif k == 'rise':
        d = .7; f0 = np.linspace(200, 1400, ns(d)); place(S, t, np.where((np.cumsum(f0 / SR) % 1) < .125, 1., -1.) * env(ns(d), .02, .3, .7, .15), .07)
        for i, n in enumerate(['D5', 'F5', 'A5', 'D6', 'F6', 'A6']): place(S, t + i * .07, tri(hz(n), .15) * env(ns(.15), .002, .05, .5, .04), .12)
    elif k == 'blip': blip(t, 'E6')
    elif k == 'key': blip(t, 'A6', .02, .05, .5)
    elif k == 'select': blip(t, 'C6', .05, .2); blip(t + .05, 'G6', .08, .2)
    elif k == 'bitdrop':
        d = .18; f0 = np.linspace(900, 120, ns(d)); place(S, t, np.round(np.where((np.cumsum(f0 / SR) % 1) < .5, 1., -1.) * dec(ns(d), .08) * 4) / 4, .12)
    elif k == 'slide': place(S, t, hp(noise(.2, 16000), 1500) * env(ns(.2), .05, .1, .3, .08), .12)
    elif k == 'whoosh':
        d = .45; x = noise(d, 20000); x = lp(x, 3000) * np.sin(np.linspace(0, np.pi, ns(d))) ** 2; place(S, t, x, .3, -.3); place(S, t + .05, x, .2, .3)
    elif k == 'snap': place(S, t, hp(noise(.04, 30000), 2500) * dec(ns(.04), .008), .5)
    elif k == 'tick': blip(t, 'C7', .015, .07, .5)
    elif k == 'ding': place(S, t, (pulse(hz('A6'), .4, .25) * .4 + np.sin(2 * np.pi * hz('A6') * np.arange(ns(.4)) / SR)) * dec(ns(.4), .12), .14)
    elif k == 'jingle':
        for i, n in enumerate(['D6', 'F#6', 'A6', 'D7']): place(S, t + i * .07, pulse(hz(n), .12 if i < 3 else .4, .25) * env(ns(.12 if i < 3 else .4), .002, .1, .6, .08), .12)
    elif k == 'item':
        for i, (n, d) in enumerate([('A5', .08), ('C#6', .08), ('E6', .08), ('A6', .35)]): place(S, t + i * .08, pulse(hz(n), d, .5) * env(ns(d), .002, .1, .7, .05), .12, (i - 1.5) * .2)
    elif k == 'swirl':
        d = .55; tt = np.arange(ns(d)) / SR; f0 = 1800 * (60 / 1800) ** (tt / d)
        place(S, t, np.round(np.where((np.cumsum(f0 / SR) % 1) < .5, 1., -1.) * (1 - tt / d * .6) * 7) / 7, .22)
        for i in range(8): place(S, t + i * .065, pulse(hz(84 - i * 3), .06, .25) * env(ns(.06), .001, .03, .3, .01), .2, np.sin(i * 1.9) * .8)
    elif k == 'sting':
        for i, n in enumerate(['D4', 'D#4', 'D4', 'C#4']): place(S, t + i * .09, pulse(hz(n), .09 if i < 3 else .5, .5) * env(ns(.09 if i < 3 else .5), .002, .2, .7, .1), .14)
    elif k == 'buzz': place(S, t, pulse(70, .3, .5) * env(ns(.3), .003, .3, .8, .05, steps=8), .08)
    elif k == 'jump': d = .15; place(S, t, np.where((np.cumsum(np.linspace(300, 900, ns(d)) / SR) % 1) < .5, 1., -1.) * dec(ns(d), .07), .1)
    elif k == 'slash': place(S, t, hp(noise(.14, 24000), 3000) * env(ns(.14), .005, .05, .4, .05), .4, -.3)
    elif k == 'hit':
        place(S, t, lp(noise(.3, 14000), 5000) * dec(ns(.3), .06), .6); place(S, t, np.sin(2 * np.pi * np.cumsum(np.linspace(160, 40, ns(.35))) / SR) * dec(ns(.35), .1), .7)
    elif k == 'koblink': blip(t, 'C4', .04, .1, .5)
    elif k == 'vanish':
        d = .4; place(S, t, np.round(np.where((np.cumsum(np.linspace(1200, 80, ns(d)) / SR) % 1) < .5, 1., -1.) * dec(ns(d), .15) * 6) / 6, .14)
    elif k == 'levelup':
        seq = [('D5', .09), ('F#5', .09), ('A5', .09), ('D6', .09), ('C6', .09), ('D6', .5)]; tt = t
        for n, d in seq:
            for det, pn in [(0, -.3), (.005, .3)]: place(S, tt, pulse(hz(n) * (1 + det), d, .25) * env(ns(d), .002, .1, .7, .04), .1, pn)
            place(S, tt, tri(hz(midi(n) - 12), d) * env(ns(d), .002, .1, .8, .03), .16); tt += d
    elif k == 'fanfare':
        seq = [('A4', .12), ('A4', .06), ('A4', .06), ('D5', .12), ('F#5', .12), ('A5', .5)]; tt = t
        for n, d in seq:
            for det, pn in [(0, -.3), (.004, .3)]: place(S, tt, pulse(hz(n) * (1 + det), d * .9, .25) * env(ns(d * .9), .002, .1, .7, .04), .1, pn)
            place(S, tt, tri(hz(midi(n) - 12), d) * env(ns(d), .002, .1, .8, .03), .14); tt += d
    elif k == 'final':
        for n in ['D4', 'F#4', 'A4', 'D5']: place(S, t, (pulse(hz(n), 2.2, .25) * .5 + tri(hz(n), 2.2)) * env(ns(2.2), .01, .8, .5, .6), .06)
        place(S, t, lp(noise(.6, 9000), 4000) * dec(ns(.6), .2), .15)
for e in EVJ['ev']: sfx(e)
S = echo(S, mix=.25, lpf=4000)

# ——— Voz (narração dele) ———
wav = os.path.join(HERE, 'out', 'voz48.wav'); os.makedirs(os.path.dirname(wav), exist_ok=True)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', os.path.join(HERE, 'narracao.mp3'), '-ac', '2', '-ar', str(SR), wav], check=True)
v, _ = sf.read(wav); V = np.zeros((2, N)); L = min(N, len(v)); V[:, :L] = v[:L].T
# envelope da voz → ducking da música (~8 dB, ataque rápido, soltura lenta)
amp = np.abs(V.mean(0)); win = ns(.05)
envv = np.convolve(amp, np.ones(win) / win, mode='same'); thr = np.percentile(envv[envv > 1e-4], 30)
on = (envv > thr).astype(float)
g = np.zeros(N); a_up, a_dn = np.exp(-1 / (SR * .03)), np.exp(-1 / (SR * .35)); y = 0.0
step = 32
for i in range(0, N, step):
    x = on[i]; c = a_up if x > y else a_dn; c = c ** step; y = c * y + (1 - c) * x; g[i:i + step] = y
duck = 10 ** (-8 * g / 20)
# níveis: voz ~10 dB acima da música
vr = rms_db(V[:, V.mean(0) != 0]); mr = rms_db(M[:, np.abs(M.mean(0)) > 1e-5])
M *= 10 ** ((vr - 7 - mr) / 20); S *= 10 ** ((vr - 9 - rms_db(S[:, np.abs(S.mean(0)) > 1e-5])) / 20)
MIX = V + M * duck + S * (10 ** (-3 * g / 20))
pk = np.max(np.abs(MIX)); MIX = MIX / max(1.0, pk / .95)
sf.write(os.path.join(HERE, 'out', 'mix.wav'), MIX.T, SR, subtype='PCM_24')
sf.write(os.path.join(HERE, 'out', 'music.wav'), (M * duck).T * .5, SR, subtype='PCM_16')
print('ok mix.wav  voz', round(vr, 1), 'dB  pico', round(pk, 2))
