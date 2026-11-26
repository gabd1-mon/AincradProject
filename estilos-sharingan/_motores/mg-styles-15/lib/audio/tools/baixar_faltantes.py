"""Baixa do VCSL (CC0) só os samples que o index.json cita e faltam no clone, e converte no mesmo formato (sem reescrever o index)."""
import os, re, sys, json, urllib.request
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_samples as B
ROOT = os.path.join(HERE, '..', 'samples')
RAW = os.path.join(os.environ.get('TMPDIR', os.environ.get('TEMP', '.')), 'vcsl_raw')

ix = json.load(open(os.path.join(ROOT, 'index.json')))
need = {}
for key, items in ix.items():
    for it in items:
        if not os.path.exists(os.path.join(ROOT, it['file'])):
            need[it['file']] = key
rows = [l.rstrip('\r\n').split('\t') for l in open(os.path.join(HERE, 'vcsl_list.tsv'), encoding='utf-8') if l.strip()]
jobs = []
for key, path, url in rows:
    fn = os.path.splitext(os.path.basename(path))[0]
    safe = re.sub(r'[^A-Za-z0-9_#\-]+', '_', fn)
    if f'{key}/{safe}.flac' in need:
        jobs.append((key, path, url))
print('faltando', len(need), 'achados na lista', len(jobs), flush=True)

def dl(j):
    key, path, url = j
    d = os.path.join(RAW, key); os.makedirs(d, exist_ok=True)
    out = os.path.join(d, os.path.basename(path))
    if not os.path.exists(out) or os.path.getsize(out) == 0:
        for _ in range(3):
            try:
                urllib.request.urlretrieve(url, out); break
            except Exception as e:
                err = e
        else:
            print('FALHOU', url, err); return None
    return (key, out)

if __name__ == '__main__':
    with ThreadPoolExecutor(12) as ex:
        got = [g for g in ex.map(dl, jobs) if g]
    print('baixados', len(got), flush=True)
    with ProcessPoolExecutor(2) as ex:
        list(ex.map(B.process, got, chunksize=4))
    miss = [f for f in need if not os.path.exists(os.path.join(ROOT, f))]
    print('ainda faltam', len(miss), miss[:5])
