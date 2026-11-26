"""Narração (transcricao.json do faster-whisper) → subs.js (linhas da faixa LOG com tempo por palavra) + sharingan-ascii-crt.srt"""
import json, os
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
segs = json.load(open(os.path.join(HERE, 'transcricao.json'), encoding='utf-8'))
words = []
for s in segs:
    for w in s['words']:
        t = w['w'].strip()
        if t == '%' and words: words[-1]['w'] += '%'; words[-1]['e'] = w['e']; continue
        words.append({'w': t, 's': round(w['s'], 2), 'e': round(w['e'], 2)})

MAXC = 64          # 2 linhas de ~36 caracteres na faixa LOG
L = lambda ws: len(' '.join(x['w'] for x in ws))
sents, cur = [], []
for w in words:
    cur.append(w)
    if w['w'][-1] in '.?!': sents.append(cur); cur = []
if cur: sents.append(cur)
NOBREAK_AFTER = {'a', 'o', 'um', 'uma', 'da', 'do', 'na', 'no', 'de', 'que', 'se', 'e', 'pra', 'minha', 'mais', 'com', 'em', 'youtube', 'até', 'é', 'só', 'me', 'você'}
def split(ws):
    if L(ws) <= MAXC: return [ws]
    best, bs = None, 1e9
    for i in range(2, len(ws) - 1):
        a, b = ws[:i], ws[i:]
        sc = abs(L(a) - L(b))
        if ws[i - 1]['w'][-1] == ',': sc -= 18
        if ws[i - 1]['w'].lower() in NOBREAK_AFTER: sc += 40
        if sc < bs: bs, best = sc, i
    return split(ws[:best]) + split(ws[best:])
boxes = [p for s in sents for p in split(s)]
# linha curta demais (< 1,8 s até a próxima): junta com a seguinte (cabe em 3 linhas da faixa)
k = 0
while k < len(boxes) - 1:
    if boxes[k + 1][0]['s'] - boxes[k][0]['s'] < 1.8 and L(boxes[k] + boxes[k + 1]) <= 76:
        boxes[k] = boxes[k] + boxes[k + 1]; del boxes[k + 1]
    else: k += 1

out = []
for k, b in enumerate(boxes):
    t0 = b[0]['s']; t1 = boxes[k + 1][0]['s'] if k + 1 < len(boxes) else 60.0
    out.append({'t0': t0, 't1': round(t1, 2), 'text': ' '.join(x['w'] for x in b), 'words': b})
open(os.path.join(HERE, 'subs.js'), 'w', encoding='utf-8').write(
    'export const SUBS = ' + json.dumps(out, ensure_ascii=False) + ';\nexport const WORDS = ' + json.dumps(words, ensure_ascii=False) + ';\n')
def ts(t):
    ms = int(round(t * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f'{h:02}:{m:02}:{s:02},{ms:03}'
with open(os.path.join(HERE, 'sharingan-ascii-crt.srt'), 'w', encoding='utf-8') as f:
    for k, c in enumerate(out, 1):
        f.write(f"{k}\n{ts(c['t0'])} --> {ts(c['t1'] if k < len(out) else 60.0)}\n{c['text']}\n\n")
for c in out: print(f"{c['t0']:6.2f}-{c['t1']:6.2f} ({c['t1']-c['t0']:.2f}s) [{len(c['text'])}] {c['text']}")
