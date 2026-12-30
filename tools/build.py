"""Build one self-contained HTML page. Uses only Python's standard library.

  python3 tools/build.py                          -> docs/index.html, with sample sales
  python3 tools/build.py --sales FILE --out FILE  -> a private copy with your own sales
"""
import argparse, base64, csv, hashlib, json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
p = argparse.ArgumentParser()
p.add_argument('--sales', type=pathlib.Path)
p.add_argument('--out', type=pathlib.Path, default=ROOT / 'docs' / 'index.html')
a = p.parse_args()
if a.sales and ROOT in a.out.resolve().parents:
    raise SystemExit('Refusing: a page with your own sales must be saved outside this repository.')

rows = []
with open(a.sales or ROOT / 'src' / 'sample-sales.csv', newline='', encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        if r.get('usable_comparable', 'True') != 'True' or r.get('status', 'sold') != 'sold':
            continue
        rows.append(dict(date=r['sale_date'], price=float(r.get('sold_price_usd') or r['price_with_premium_usd']),
                         carat=float(r['carat']), shape=r['shape'], color=r['color'], clarity=r['clarity'],
                         lab=r.get('lab', ''), report=r.get('report_number', ''), url=r.get('url', '')))

read = lambda n: (ROOT / 'src' / n).read_text(encoding='utf-8')
# "<" is escaped so that no value in the data can close the script tag.
data = json.dumps(rows, ensure_ascii=True).replace('<', '\\u003c')
script = ("\n'use strict';\nconst EDITION = " + json.dumps({'sample': a.sales is None}) + ';\nconst SALES = ' + data + ';\n'
          + read('engine.js') + '{\n' + read('app.js') + '}\n')
style = '\n' + read('style.css')
assert '</script' not in script.lower() and '</style' not in style.lower()
sha = lambda s: "'sha256-" + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() + "'"
# Only this exact script and style may run. Everything else, including all network requests, is blocked.
csp = f"default-src 'none'; script-src {sha(script)}; style-src {sha(style)}; base-uri 'none'; form-action 'none'"
page = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{csp}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Diamond value estimator</title>
<style>{style}</style>
</head>
<body>
{read('body.html')}<script>{script}</script>
</body>
</html>
'''
a.out.parent.mkdir(parents=True, exist_ok=True)
open(a.out, 'w', encoding='utf-8', newline='\n').write(page)
print(f'Built {a.out.name} with {len(rows)} sales')
