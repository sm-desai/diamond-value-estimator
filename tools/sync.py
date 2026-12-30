"""Update both versions from my-sales.csv, which sits outside this repository.

  - The private copy gets every valid sale.
  - src/public-sales.csv gets only rows marked "yes" in the "public" column.
"""
import csv, io, re, sys
from datetime import date, datetime

from build import FIELDS, MIN_REAL, ROOT, build, build_public

MASTER = ROOT.parent / 'my-sales.csv'
PRIVATE = ROOT.parent / 'diamond-local' / 'Diamond value estimator.html'
SHAPES = ['round', 'oval', 'princess', 'cushion', 'emerald', 'pear', 'marquise', 'radiant', 'heart', 'asscher', 'trillion', 'old european', 'old mine']
CLARITY = ['FL', 'IF', 'VVS1', 'VVS2', 'VVS', 'VS1', 'VS2', 'VS', 'SI1', 'SI2', 'SI3', 'SI', 'I1', 'I2', 'I3']
LABS = ['GIA', 'IGI', 'AGS', 'HRD', 'EGL', 'GCAL', 'OTHER']


def to_date(v):
    for f in ('%Y-%m-%d', '%m/%d/%Y', '%m/%d/%y'):  # spreadsheets often rewrite dates
        try:
            return datetime.strptime(v, f).date()
        except ValueError:
            pass


def number(v, top):
    v = re.sub(r'[$,\s]', '', v)
    return float(v) if re.fullmatch(r'\d+(\.\d+)?', v) and 0 < float(v) < top else None


def read_master():
    raw = MASTER.read_bytes()
    try:
        text = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = raw.decode('cp1252', 'replace')
    table = csv.DictReader(io.StringIO(text, newline=''))
    table.fieldnames = [(h or '').strip().lower().replace(' ', '_') for h in table.fieldnames or []]
    missing = [h for h in ['public'] + FIELDS if h not in table.fieldnames]
    if missing:
        raise SystemExit('STOP. my-sales.csv is missing these columns: ' + ', '.join(missing))
    good, skipped, seen = [], [], set()
    for n, r in enumerate(table, 2):
        r = {k: (v or '').strip() for k, v in r.items() if isinstance(k, str) and not isinstance(v, list)}
        if not any(v for k, v in r.items() if k != 'public'):
            continue
        day, price, carat = to_date(r['sale_date']), number(r['sold_price_usd'], 1e9), number(r['carat'], 1000)
        shape, color = r['shape'].lower(), r['color'].upper()
        clarity, lab = r['clarity'].upper().replace(' ', ''), r['lab'].upper()
        why = ('check the date' if not day or day > date.today() else 'check the price' if not price else 'check the carat' if not carat
               else 'check the shape' if shape not in SHAPES else 'check the color' if not re.fullmatch(r'[D-N](/[D-N])?', color)
               else 'check the clarity' if clarity not in CLARITY else '')
        row = dict(sale_date=day.isoformat() if day else '', sold_price_usd=f'{price:.2f}' if price else '', carat=f'{carat:.2f}' if carat else '', shape=shape, color=color,
                   clarity=clarity, lab=lab if lab in LABS else 'OTHER' if lab and lab != 'NONE' else '', report_number=r.get('report_number', ''), url=r.get('url', ''),
                   source=r.get('source', ''), public=r['public'].lower() == 'yes')
        key = row['url'] or tuple(row[f] for f in FIELDS + ['report_number'])
        if not why and key in seen:
            why = 'duplicate'
        if why:
            skipped.append(f'row {n}: {why}')
        else:
            seen.add(key)
            good.append(row)
    return good, skipped


def public_text(rows):
    """The public file, holding only the plain fields. Empty until there are enough sales to use."""
    chosen = [r for r in rows if r['public']]
    out = io.StringIO()
    w = csv.DictWriter(out, FIELDS, extrasaction='ignore', lineterminator='\n')
    w.writeheader()
    if len(chosen) >= MIN_REAL:
        w.writerows(chosen)
    return out.getvalue(), chosen


if __name__ == '__main__':
    if not MASTER.exists():
        raise SystemExit(f'STOP. Could not find {MASTER.name} next to the {ROOT.name} folder.')
    rows, skipped = read_master()
    if len(rows) < MIN_REAL:
        raise SystemExit(f'STOP. my-sales.csv needs at least {MIN_REAL} valid sales. It has {len(rows)}.' + ''.join('\n  ' + s for s in skipped))
    text, chosen = public_text(rows)
    with open(ROOT / 'src' / 'public-sales.csv', 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    print(f'Local version: {build(rows, False, PRIVATE)} sales.')
    print(build_public())
    if 0 < len(chosen) < MIN_REAL:
        print(f'{len(chosen)} marked "yes" and held back. The GitHub version needs at least {MIN_REAL}.')
    if skipped:
        print('Skipped ' + str(len(skipped)) + ':\n  ' + '\n  '.join(skipped))
    if chosen:
        by = {}
        for r in chosen:
            by[r['source'] or 'no source given'] = by.get(r['source'] or 'no source given', 0) + 1
        print('Marked public: ' + ', '.join(f'{n} from {s}' for s, n in by.items()))
