# Pos-producao do molde 3D: legenda ASS (1 palavra por vez, estilo Nozzy) + efeitos sonoros em codigo.
# uso: python pos.py <pasta> <dur> <cortes "t,t,...">   (le impactos/zumbido do trilha.json da pasta)
import sys, os, json, wave
import numpy as np
P, DUR = sys.argv[1], float(sys.argv[2])
CORTES = [float(x) for x in sys.argv[3].split(',') if x]
_T = json.load(open(f'{P}/trilha.json', encoding='utf-8'))
IMPACTOS = _T.get('impactos', []); ZUMB = [tuple(z) for z in _T.get('zumbido', [])]
SR = 44100; N = int(DUR * SR); rng = np.random.default_rng(3)

# ---------- legenda ASS ----------
def ts(t): h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60; return f'{h}:{m:02d}:{s:05.2f}'
W = json.load(open(f'{P}/words.json', encoding='utf-8'))
L = ['[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1080', 'PlayResY: 1920', '',
     '[V4+ Styles]', 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
     'Style: P,Arial Black,92,&H00FFFFFF,&H00FFFFFF,&H00201818,&H64000000,1,0,0,0,100,100,0,0,1,7,4,2,40,40,560,1', '',
     '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']
for i, (a, b, w) in enumerate(W):
    if a >= DUR: break
    fim = min(W[i + 1][0] if i + 1 < len(W) else b + .4, b + .5, DUR)
    txt = w.upper().strip(',.!?')
    L.append(f'Dialogue: 0,{ts(a)},{ts(fim)},P,,0,0,0,,{{\\fscx80\\fscy80\\t(0,80,\\fscx100\\fscy100)}}{txt}')
open(f'{P}/legenda.ass', 'w', encoding='utf-8').write('\n'.join(L))

# ---------- sintese ----------
def env(n, a=.005, r=.3):
    e = np.ones(n); na = max(1, int(a * SR)); e[:na] = np.linspace(0, 1, na)
    e *= np.exp(-np.linspace(0, 1, n) / max(r, 1e-3) * 1.0) if r else 1; return e
def lp(x, k):  # passa-baixa simples (media movel em cascata)
    for _ in range(3): x = np.convolve(x, np.ones(k) / k, 'same')
    return x
def add(buf, t, sig, g=1.0):
    i = int(t * SR); j = min(N, i + len(sig))
    if 0 <= i < N: buf[i:j] += sig[:j - i] * g

sfx = np.zeros(N)
# whoosh em cada corte (ruido filtrado que sobe e desce)
for t in CORTES:
    n = int(.42 * SR); x = rng.normal(0, 1, n); x = x - lp(x, 9); x = lp(x, 3)
    e = np.sin(np.linspace(0, np.pi, n)) ** 2; add(sfx, t - .25, x * e, .22)
# impacto: boom grave + estalo
for t in IMPACTOS:
    n = int(1.2 * SR); tt = np.arange(n) / SR
    boom = np.sin(2 * np.pi * (55 * np.exp(-tt * 3) + 35) * tt) * np.exp(-tt * 3.5)
    clk = rng.normal(0, 1, n) * np.exp(-tt * 40)
    add(sfx, t, boom * .9 + clk * .25, .8)
# zumbido do OVNI (theremin + vibrato)
for a, b in ZUMB:
    n = int((b - a) * SR); tt = np.arange(n) / SR
    f = 420 + 120 * np.sin(2 * np.pi * .5 * tt) + 8 * np.sin(2 * np.pi * 6 * tt)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) + .4 * np.sin(2 * np.pi * np.cumsum(f * 2.01) / SR)
    s += .5 * np.sin(2 * np.pi * 70 * tt); e = np.minimum(1, np.minimum(tt / .5, (b - a - tt) / .5)).clip(0)
    add(sfx, a, s * e, .18)
def salvar(nome, x):
    x = x / max(1e-6, np.abs(x).max()) * .89; y = (x * 32767).astype('<i2')
    with wave.open(f'{P}/{nome}', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(y.tobytes())
salvar('sfx.wav', sfx)
print('ok legenda + sfx')
