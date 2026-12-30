"""Build the page as one self-contained HTML file. Uses only Python's standard library.

  python3 tools/build.py   -> docs/index.html, the public page

The public page uses src/public-sales.csv when it holds enough sales. Otherwise
it uses the invented sample. tools/sync.py calls build() for the private copy.
"""
import base64, csv, hashlib, json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
MIN_REAL = 15
FIELDS = ['sale_date', 'sold_price_usd', 'carat', 'shape', 'color', 'clarity', 'lab']
read = lambda n: (ROOT / 'src' / n).read_text(encoding='utf-8')


def load(path):
    with open(path, newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def build(sales, sample, out):
    rows = [dict(date=r['sale_date'], price=float(r['sold_price_usd']), carat=float(r['carat']), shape=r['shape'], color=r['color'],
                 clarity=r['clarity'], lab=r.get('lab', ''), report=r.get('report_number', ''), url=r.get('url', '')) for r in sales]
    # "<" is escaped so that no value in the data can close the script tag.
    data = json.dumps(rows, ensure_ascii=True).replace('<', '\\u003c')
    script = ("\n'use strict';\nconst EDITION = " + json.dumps({'sample': sample}) + ';\nconst SALES = ' + data + ';\n'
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
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        f.write(page)
    return len(rows)


def build_public():
    real = load(ROOT / 'src' / 'public-sales.csv')
    sample = len(real) < MIN_REAL
    n = build(load(ROOT / 'src' / 'sample-sales.csv') if sample else real, sample, ROOT / 'docs' / 'index.html')
    return f"GitHub version: {n} {'invented sample' if sample else 'public'} sales."


if __name__ == '__main__':
    print(build_public())
