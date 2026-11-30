"""Nightly: read cheaperzone.in public pages -> search/catalog.json (all products, branch stock, photos).
Step 1 collects product IDs from /category?maxPrice=P listings (both branches), step 2 opens each product
page (and its related products). Old products.json items not found are kept (no link/branch stock)."""
import re, json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'search', 'catalog.json')
K, Y = 'fd3abea8-d801-4841-bc1e-6c507a61938d', '73bc0424-8058-49cf-a516-273d76aaff08'
def get(u, cookie='', tries=3):
    for t in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0', 'Cookie': cookie}), timeout=30).read().decode()
        except Exception as e:
            if '404' in str(e): return None
            time.sleep(2 * (t + 1))
h = get('https://cheaperzone.in/')
B = json.loads(re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', h, re.S).group(1))['buildId']
ids = set(re.findall(r'"__typename":"Products","id":"([a-f0-9-]{36})"', h))
old = json.load(open(OUT)) if os.path.exists(OUT) else {'products': []}
ids |= {p[0] for p in old['products'] if p[0]}
for wh in (K, Y):                                   # step 1: price windows (maxPrice-99..maxPrice, 12 each)
    P = 6000
    while P >= 0:
        j = get(f'https://cheaperzone.in/_next/data/{B}/category.json?maxPrice={P}', 'warehouse=' + wh)
        rows = (json.loads(j).get('pageProps', {}).get('initialData', {}).get('WarehouseStock') if j else None) or []
        if not rows: P -= 100; continue
        pr = [r['Product'].get('displayPrice') or 0 for r in rows if r.get('Product')]
        ids |= {r['Product']['id'] for r in rows if r.get('Product')}
        lo = int(min(pr)); P = lo if (lo < P and len(set(pr)) > 1) else lo - 1
print('ids from listings', len(ids), file=sys.stderr)
imgs = lambda a: [m.group(0) for x in (a or []) if (x or {}).get('type', 'IMAGE') == 'IMAGE' for m in [re.search(r'[a-f0-9]{32}\.\w+', x.get('path') or '')] if m]
def fetch(pid):                                     # step 2: product pages
    j = get(f'https://cheaperzone.in/_next/data/{B}/product/{pid}.json?id={pid}')
    if not j: return None, []
    pp = json.loads(j).get('pageProps') or {}; p = pp.get('product')
    rel = [((r.get('Product') or r) or {}).get('id') for r in pp.get('relatedProducts') or []]
    if not p or not (p.get('name') or '').strip(): return None, [x for x in rel if x]
    st = {s.get('warehouseId'): s.get('totalQty') or 0 for s in p.get('warehouseStock') or []}
    k, y = st.get(K, 0), st.get(Y, 0)
    return [p['id'], p['name'].strip(), p.get('displayPrice'), p.get('cartonQty') or '', (p.get('productCategory') or {}).get('name') or '',
            imgs(p.get('attatchments'))[:5], k, y, 1 if (k > 0 or y > 0) else 0], [x for x in rel if x]
seen, queue, rows = set(ids), list(ids), {}
with ThreadPoolExecutor(6) as ex:
    while queue:
        batch, queue = queue[:60], queue[60:]
        for row, rel in ex.map(fetch, batch):
            if row: rows[row[0]] = row
            for r in rel:
                if r not in seen: seen.add(r); queue.append(r)
if len(rows) < 0.7 * sum(1 for p in old['products'] if p[0]):
    sys.exit(f'only {len(rows)} products read - website may have changed; keeping old catalog')
out = list(rows.values())
key = lambda s: re.sub(r'[^A-Z0-9]', '', s.upper())
names = {key(r[1]) for r in out}; hs = {x for r in out for x in r[5]}
try: legacy = json.load(open(os.path.join(ROOT, 'products.json')))['products']
except Exception: legacy = []
for p in legacy:                                    # keep products only in the old list
    if key(p[0]) in names or (p[3] and p[3] in hs): continue
    out.append(['', p[0].strip(), p[1], p[2], p[5], [p[3]] if p[3] else [], None, None, p[4]]); names.add(key(p[0]))
ist = time.gmtime(time.time() + 19800)
json.dump({'updated': time.strftime('%d-%m-%Y %H:%M', ist), 'products': out}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print(json.dumps({'products': len(out), 'with_link': len(rows)}))
