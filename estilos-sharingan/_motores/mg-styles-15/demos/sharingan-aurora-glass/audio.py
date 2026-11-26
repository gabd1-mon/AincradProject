"""Trilha do sharingan-aurora-glass: cama ambiente 'glass' (receita do 12-aurora-glass: pad FM de vidro + pad de ar, celesta,
shimmer, sub swell) em Mi maior a 78 bpm, por baixo da narração dele. Efeitos de UI suaves travados nos mesmos tempos do
index.html (que vêm das palavras da narração). Nada rápido: whooshes de ar, bolhas, ticks em tom, bloom no herói (34,34 s).
Rodar da raiz do repo:  lemo/.venv python  demos/sharingan-aurora-glass/audio.py  -> demos/sharingan-aurora-glass/out/audio.wav"""
import sys, os, subprocess
D = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.environ.get('SHARINGAN_MG') or os.path.join(D, '..', '..'), 'lib', 'audio'))
import numpy as np
from mgaudio import recipes, sfx

DUR = 59.6
m = recipes.ambient(duration=DUR, bpm=78, key='E', mode='major', prog='Imaj9 vi9 IVmaj9 V6/9', drop=10.8, outro=57.62,
                    flavor='glass', chord_beats=4, final='Imaj9', music_level=-20.0, sfx_duck=2.0)
S = m.sfx
pan = lambda t: float(np.sin(t * 1.9) * 0.45)
E_NOTES = ['E6', 'G#6', 'B6', 'C#7', 'D#7', 'E7']

# cartões de vidro chegando (ar, macio)
for t in (2.12, 5.62, 10.72, 13.4, 18.85, 23.6, 27.95, 37.98, 43.25, 46.4, 47.85, 48.6, 51.18, 54.2):
    S(sfx.whoosh(dur=1.1, kind='air', direction=1 if int(t) % 2 else -1, peak=.55, seed=int(t * 10)), at=t + .1, gain=-19, pan=pan(t) * .5)
# bolhas de mensagem
for t in (0.82, 1.6, 28.6, 29.88, 31.4, 33.2, 34.6, 52.7, 53.55):
    S(sfx.pop('bubble'), at=t, gain=-16, pan=pan(t))
    S(sfx.blip(note='B6', kind='sine'), at=t + .04, gain=-24, pan=pan(t))
# chips / nós / itens (ticks em Mi maior)
ticks = [9.6 + k * .1 for k in range(6)] + [12.45 + i * .15 for i in range(4)] + [24.3, 24.55, 24.8, 25.05] + \
        [54.3 + i * .08 for i in range(8)] + [50.1, 50.3, 50.5]
for i, t in enumerate(ticks):
    S(sfx.blip(note=E_NOTES[i % len(E_NOTES)], kind='sine', dur=.06), at=t + .05, gain=-21, pan=pan(t))
# ações de interface
S(sfx.toggle(True), at=13.55, gain=-15)                      # pílula desliza até Moldes
S(sfx.typing(n_keys=44, rate=16.0, kind='keyboard', seed=2), at=15.75, gain=-24)
S(sfx.ui('confirm'), at=18.5, gain=-15)                       # salvar molde
S(sfx.click('soft'), at=10.08, gain=-15)                      # chip cinematográfico
S(sfx.magic(0.9, key='E', up=True), at=11.65, gain=-16)       # anel 0 -> 100
S(sfx.ding(note='E6', kind='celesta', dur=1.4), at=12.5, gain=-14)
S(sfx.morph(dur=3.4, up=True, note='E3'), at=19.35, gain=-24)  # slider simples -> cinematográfico
S(sfx.ding(note='B6', kind='celesta', dur=1.2), at=22.85, gain=-16)
S(sfx.whoosh(dur=1.6, kind='soft', direction=1, peak=.5, seed=7), at=25.0, gain=-22)  # luz no laço
S(sfx.ui('error'), at=31.45, gain=-19)
S(sfx.typing(n_keys=10, rate=18.0, kind='keyboard', seed=5), at=33.2, gain=-25)
# HERÓI: "pronto"
S(sfx.shimmer_hit(note='E5'), at=34.34, gain=-9)
S(sfx.sparkle(dur=1.8, key='E', mode='major_pentatonic', seed=3), at=34.4, gain=-15)
S(sfx.chime(notes=('E6', 'G#6', 'B6', 'E7'), step=.09), at=34.55, gain=-15)
S(sfx.blip(note='E7', kind='sine', dur=.08), at=35.25, gain=-18)   # v12 -> v13
S(sfx.click('soft'), at=36.9, gain=-14); S(sfx.ding(note='G#6', kind='celesta', dur=1.0), at=36.95, gain=-17)  # cadeado
# curva de inteligência
S(sfx.riser(dur=2.6, kind='hybrid', note='E3', intensity=.5, end='cut', seed=4), at=40.3, gain=-25)
S(sfx.ding(note='E7', kind='celesta', dur=1.2), at=42.95, gain=-15)
# gera do zero
S(sfx.sparkle(dur=.8, key='E', mode='major_pentatonic', seed=8), at=47.3, gain=-19)
S(sfx.typing(n_keys=14, rate=20.0, kind='keyboard', seed=9), at=48.04, gain=-26)
S(sfx.typing(n_keys=12, rate=20.0, kind='keyboard', seed=10), at=48.8, gain=-26)
S(sfx.toggle(True), at=49.75, gain=-12)
S(sfx.shimmer_hit(note='B5'), at=49.8, gain=-16)
# DM
S(sfx.ui('notify'), at=52.7, gain=-17)
S(sfx.whoosh(dur=1.0, kind='air', direction=1, peak=.5, seed=12), at=53.25, gain=-21)
# final "sim"
S(sfx.shimmer_hit(note='E5'), at=57.62, gain=-10)
S(sfx.sparkle(dur=2.0, key='E', mode='major_pentatonic', seed=13), at=57.7, gain=-17)
S(sfx.chime(notes=('B5', 'E6', 'G#6', 'B6', 'E7'), step=.11), at=58.3, gain=-14)

music = os.path.join(D, 'out', 'music.wav')
os.makedirs(os.path.dirname(music), exist_ok=True)
res = m.export(music, lufs=-20, tp=-3)
print({k: res[k] for k in ('duration', 'lufs', 'true_peak') if k in res}, res.get('warnings'))

# mix final: voz na frente, música/efeitos ~8-9 dB abaixo e abaixando quando ele fala (sidechain), master -14 LUFS
out = os.path.join(D, 'out', 'audio.wav')
fc = (f'[0:a]aresample=48000,apad=whole_dur={DUR},pan=stereo|c0=c0|c1=c0,highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,volume=2dB,asplit=2[v][k];'
      '[1:a]aresample=48000,volume=-8dB[mu];[mu][k]sidechaincompress=threshold=0.03:ratio=4:attack=20:release=350[md];'
      f'[v][md]amix=inputs=2:normalize=0,apad=whole_dur={DUR},atrim=0:{DUR},loudnorm=I=-14:TP=-1.5:LRA=11[o]')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(D, 'narracao.mp3'), '-i', music, '-filter_complex', fc, '-map', '[o]',
                '-ar', '48000', '-c:a', 'pcm_s24le', out], check=True)
print('ok', out)
