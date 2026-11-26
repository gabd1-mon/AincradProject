"""transcricao.json (faster-whisper, tempo por palavra) → subs_data.js (legendas CEA-608: blocos de até 2 linhas × 30 colunas)
+ sharingan-backrooms.srt. Rodar com qualquer Python 3."""
import json, os
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
segs = json.load(open(os.path.join(HERE, 'transcricao.json'), encoding='utf-8'))
words = []
for s in segs:
    for w in s['words']:
        t = w['w'].strip()
        if t == '%' and words: words[-1]['w'] += '%'; words[-1]['e'] = w['e']; continue
        words.append({'w': t, 's': round(w['s'], 2), 'e': round(w['e'], 2)})
words[0]['s'] = 0.05
COLS = 30
def wrap(ws):
    s = ' '.join(ws)
    if len(s) <= COLS: return [s]
    best, bs = None, 1e9
    for i in range(1, len(ws)):
        a, b = ' '.join(ws[:i]), ' '.join(ws[i:])
        if len(a) > COLS or len(b) > COLS: continue
        sc = abs(len(a) - len(b)) + (25 if ws[i - 1].lower() in ('a', 'o', 'um', 'uma', 'da', 'do', 'na', 'no', 'de', 'que', 'se', 'e', 'pra', 'ou', 'até', 'é', 'só', 'me', 'minha', 'mais') else 0) - (12 if ws[i - 1][-1] == ',' else 0)
        if sc < bs: bs, best = sc, [a, b]
    if best: return best
    rows, cur = [], ''
    for w in ws:
        t = (cur + ' ' + w).strip()
        if len(t) > COLS and cur: rows.append(cur); cur = w
        else: cur = t
    if cur: rows.append(cur)
    return rows
# frases: fim em .?! ou vírgula seguida de maiúscula ("ou seja, Se você…")
for k in range(len(words) - 1):
    if words[k]['w'].endswith(',') and words[k + 1]['w'][0].isupper() and words[k + 1]['w'] not in ('YouTube', 'SHARINGAN', 'DM', 'Instagram'):
        words[k + 1]['w'] = words[k + 1]['w'][0].lower() + words[k + 1]['w'][1:]; words[k]['brk'] = True
sents, cur = [], []
for w in words:
    cur.append(w)
    if w['w'][-1] in '.?!' or w.get('brk'): sents.append(cur); cur = []
if cur: sents.append(cur)
NOBREAK = {'a', 'o', 'um', 'uma', 'da', 'do', 'na', 'no', 'de', 'que', 'se', 'e', 'pra', 'minha', 'mais', 'com', 'em', 'até', 'é', 'só', 'me', 'por', 'esse', 'ela'}
L = lambda ws: len(' '.join(x['w'] for x in ws))
def split(ws):
    if len(wrap([x['w'] for x in ws])) <= 2: return [ws]
    best, bs = None, 1e9
    for i in range(2, len(ws) - 1):
        a, b = ws[:i], ws[i:]
        sc = abs(L(a) - L(b))
        if ws[i - 1]['w'][-1] == ',': sc -= 22
        if ws[i - 1]['w'].lower() in NOBREAK: sc += 40
        if sc < bs: bs, best = sc, i
    return split(ws[:best]) + split(ws[best:])
out = [p for s in sents for p in split(s)]
# junta pedaços muito curtos (<1,0 s) ao vizinho seguinte quando cabem em 2 linhas
k = 0
while k < len(out) - 1:
    if out[k][-1]['e'] - out[k][0]['s'] < 1.0 and len(wrap([x['w'] for x in out[k] + out[k + 1]])) <= 2:
        out[k] = out[k] + out.pop(k + 1)
    else: k += 1
CAPS = []
for k, c in enumerate(out):
    t0 = c[0]['s']
    t1 = out[k + 1][0]['s'] if k + 1 < len(out) else 59.3
    t1 = min(t1, max(c[-1]['e'] + 0.9, t0 + 1.8)) if k + 1 < len(out) else t1
    CAPS.append({'t0': round(t0, 2), 't1': round(t1, 2), 'rows': wrap([x['w'] for x in c])})
# SDH (descrições de som, entre colchetes) numa linha própria acima da fala
SDH = [(0.0, 2.3, '[ZUMBIDO DE LUZ]'), (33.85, 34.32, '[SILÊNCIO]'), (34.32, 35.7, '[FITA RASGA]'), (40.4, 41.9, '[LUZES PISCAM]'),
       (54.6, 56.6, '[AS LUZES SE APAGAM]'), (57.62, 59.3, '[TUDO REACENDE]')]
open(os.path.join(HERE, 'subs_data.js'), 'w', encoding='utf-8').write(
    'export const CAPS = ' + json.dumps(CAPS, ensure_ascii=False) + ';\nexport const SDH = ' +
    json.dumps([{'t0': a, 't1': b, 'text': s} for a, b, s in SDH], ensure_ascii=False) +
    ';\nexport const WORDS = ' + json.dumps(words, ensure_ascii=False) + ';\n')
def ts(t):
    ms = int(round(t * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f'{h:02}:{m:02}:{s:02},{ms:03}'
with open(os.path.join(HERE, 'sharingan-backrooms.srt'), 'w', encoding='utf-8') as f:
    for k, c in enumerate(CAPS, 1):
        f.write(f"{k}\n{ts(c['t0'])} --> {ts(c['t1'])}\n" + '\n'.join(c['rows']) + '\n\n')
for c in CAPS: print(f"{c['t0']:6.2f}-{c['t1']:6.2f}  " + ' / '.join(c['rows']))
