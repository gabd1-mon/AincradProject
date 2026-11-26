# Efeitos sonoros sintetizados (sem arquivo de terceiros): lê out/cues.json [[tempo, nome], ...] e grava out/sfx.wav.
# uso: python sfx.py <duração_s>
import json, numpy as np, subprocess, pathlib
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
import sys
D = pathlib.Path(__file__).resolve().parent / "out"
SR = 48000; DUR = float(sys.argv[1]) + 0.2 if len(sys.argv) > 1 else 60.0
rs = np.random.default_rng(7)
def t_(d): return np.arange(int(SR*d))/SR
def bp(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f): return sosfilt(butter(2, f, 'low', fs=SR, output='sos'), x)
def hp(x, f): return sosfilt(butter(2, f, 'high', fs=SR, output='sos'), x)
def env(n, a, r):  # ataque/decay exponencial
    e = np.ones(n); na = max(1, int(a*SR)); e[:na] = np.linspace(0, 1, na)
    e[na:] = np.exp(-np.arange(n-na)/(r*SR)); return e
def whoosh():
    d=.38; n=int(SR*d); x=rs.standard_normal(n); lo=bp(x,250,1200); hi=bp(x,1200,5000)
    k=np.sin(np.linspace(0,np.pi,n)); return (lo*(1-k)+hi*k)*k**2*.45
def pop():
    t=t_(.09); f=900*np.exp(-t*30)+300; return np.sin(2*np.pi*np.cumsum(f)/SR)*env(len(t),.002,.03)*.45
def popsoft(): return pop()*.45
def rattle():
    t=t_(.9); x=hp(rs.standard_normal(len(t)),3000); am=(np.sin(2*np.pi*48*t)>.2).astype(float)
    return x*am*env(len(t),.03,.35)*.32
def stamp():
    t=t_(.5); return (np.sin(2*np.pi*55*t)*env(len(t),.002,.15)*.9 + lp(rs.standard_normal(len(t)),900)*env(len(t),.001,.03)*.6)
def boom():
    t=t_(1.8); f=70*np.exp(-t*1.2)+35; return (np.sin(2*np.pi*np.cumsum(f)/SR)*env(len(t),.005,.6)*.9 + lp(rs.standard_normal(len(t)),300)*env(len(t),.005,.25)*.4)
def grow():
    t=t_(.6); f=180+600*(t/.6)**2; return np.sin(2*np.pi*np.cumsum(f)/SR)*np.sin(np.pi*t/.6)*.28 + np.sin(2*np.pi*np.cumsum(f*1.5)/SR)*np.sin(np.pi*t/.6)*.1
def shrink():
    t=t_(.55); f=700-500*(t/.55); return np.sin(2*np.pi*np.cumsum(f)/SR)*np.sin(np.pi*t/.55)*.28
def tick():
    out=np.zeros(int(SR*1.3)); 
    for k in range(18):
        p=int(SR*1.25*(k/18)**1.4); c=hp(rs.standard_normal(600),2500)*env(600,.0005,.004)*.5; out[p:p+600]+=c
    return out
def scratch():
    t=t_(1.1); x=bp(rs.standard_normal(len(t)),1500,6000); am=.5+.5*np.sin(2*np.pi*9*t+rs.random()); return x*am*env(len(t),.02,.6)*.22
def page():
    t=t_(.5); return bp(rs.standard_normal(len(t)),800,5000)*np.sin(np.pi*t/.5)**3*.35
def riser():
    t=t_(3.0); x=rs.standard_normal(len(t)); out=np.zeros(len(t))
    for i in range(0,len(t),1024):
        f=300+5000*(i/len(t))**2; out[i:i+1024]=bp(x[i:i+1024],f*.7,f*1.3)
    return out*(t/3.0)**2*.35 + np.sin(2*np.pi*55*t)*(t/3)*.25
FX = dict(whoosh=whoosh, pop=pop, popsoft=popsoft, rattle=rattle, stamp=stamp, boom=boom, grow=grow, shrink=shrink, tick=tick, scratch=scratch, page=page, riser=riser)
cues = json.loads((D/"cues.json").read_text())
mix = np.zeros(int(SR*DUR)+SR*3)
for t, n in cues:
    s = FX[n](); p = int(t*SR) - (int(.12*SR) if n=='whoosh' else 0); p=max(0,p)
    mix[p:p+len(s)] += s[:len(mix)-p]
mix = np.clip(mix[:int(SR*DUR)], -1, 1)
wavfile.write(D/"sfx.wav", SR, (mix*32767*.8).astype(np.int16))
print("sfx ok", len(cues), "cues")
