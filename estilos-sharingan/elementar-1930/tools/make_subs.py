"""Narração (transcricao.json do faster-whisper) → subs.js (cartões-título de época, 2 linhas, palavra por palavra) + .srt"""
import json, os
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NARR_END = 82.6
segs = json.load(open(os.path.join(HERE, 'transcricao.json'), encoding='utf-8'))
words = []
for s in segs:
    for w in s['words']:
        t = w['w'].strip()
        if t == '%' and words: words[-1]['w'] += '%'; words[-1]['e'] = w['e']; continue
        words.append({'w': t, 's': round(w['s'], 2), 'e': round(w['e'], 2)})
words = [w for w in words if w['w'].strip(',').lower() != 'ah']
if words: words[0]['w'] = words[0]['w'][0].upper() + words[0]['w'][1:]

MAXC, LINEC = 50, 27
L = lambda ws: len(' '.join(x['w'] for x in ws))
sents, cur = [], []
for w in words:
    cur.append(w)
    if w['w'][-1] in '.?!': sents.append(cur); cur = []
if cur: sents.append(cur)
NOBREAK_AFTER = {'a', 'o', 'um', 'uma', 'da', 'do', 'na', 'no', 'de', 'que', 'se', 'e', 'pra', 'minha', 'mais', 'com', 'em', 'youtube', 'até', 'é', 'só', 'me', 'esse', 'por', 'ela', 'você'}
def best_split(ws, target=None):
    best, bs = None, 1e9
    for i in range(1, len(ws)):
        a, b = ws[:i], ws[i:]
        sc = abs(L(a) - L(b)) if target is None else max(0, L(a) - target) * 9 + max(0, L(b) - target) * 9 + abs(L(a) - L(b)) * .3
        if ws[i - 1]['w'][-1] == ',': sc -= 14
        if ws[i - 1]['w'].lower().strip(',') in NOBREAK_AFTER: sc += 30
        if sc < bs: bs, best = sc, i
    return best
def split(ws):
    if L(ws) <= MAXC: return [ws]
    i = best_split(ws)
    return split(ws[:i]) + split(ws[i:])
for si, s_ in enumerate(sents):
    for w in s_: w['sent'] = si
cards = [p for s in sents for p in split(s)]
# junta cartões curtos (< 1,8 s) com o vizinho enquanto couber em 2 linhas
def dur(i): return (cards[i + 1][0]['s'] if i + 1 < len(cards) else NARR_END) - cards[i][0]['s']
MERGEC = 72
same = lambda a, b: a[-1]['sent'] == b[0]['sent']
changed = True
while changed:
    changed = False
    for i in range(len(cards)):
        if dur(i) >= 1.8: continue
        opts = []
        if i > 0 and same(cards[i - 1], cards[i]) and L(cards[i - 1] + cards[i]) <= MERGEC: opts.append((L(cards[i - 1] + cards[i]), i - 1))
        if i + 1 < len(cards) and same(cards[i], cards[i + 1]) and L(cards[i] + cards[i + 1]) <= MERGEC: opts.append((L(cards[i] + cards[i + 1]), i))
        if not opts: continue
        _, j = min(opts); cards[j:j + 2] = [cards[j] + cards[j + 1]]; changed = True; break
LINEC = 36
out = []
for k, c in enumerate(cards):
    t0 = c[0]['s']; t1 = cards[k + 1][0]['s'] if k + 1 < len(cards) else NARR_END
    if L(c) <= LINEC: lines = [c]
    else: i = best_split(c, LINEC); lines = [c[:i], c[i:]]
    ws = []
    for li, ln in enumerate(lines):
        for x in ln: ws.append({'w': x['w'], 's': x['s'], 'e': x['e'], 'line': li})
    out.append({'t0': t0, 't1': round(t1, 2), 'lines': [' '.join(x['w'] for x in ln) for ln in lines], 'words': ws})
open(os.path.join(HERE, 'subs.js'), 'w', encoding='utf-8').write('export const SUBS = ' + json.dumps(out, ensure_ascii=False) + ';\nexport const WORDS = ' + json.dumps([{k: w[k] for k in ('w', 's', 'e')} for w in words], ensure_ascii=False) + ';\n')
def ts(t):
    ms = int(round(t * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f'{h:02}:{m:02}:{s:02},{ms:03}'
with open(os.path.join(HERE, 'elementar-02.srt'), 'w', encoding='utf-8') as f:
    for k, c in enumerate(out, 1):
        end = c['t1'] if k == len(out) else min(c['t1'], max(c['words'][-1]['e'] + .6, c['t0'] + 1.8))
        f.write(f"{k}\n{ts(c['t0'])} --> {ts(end)}\n{' '.join(c['lines'])}\n\n")
for c in out: print(f"{c['t0']:6.2f}-{c['t1']:6.2f} {round(c['t1']-c['t0'],2):5} | " + ' / '.join(c['lines']))
