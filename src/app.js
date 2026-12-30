const $ = id => document.getElementById(id), KEY = 'diamond-imported-sales-v1', MIN_REAL = 15, MAX_ROWS = 2000, MAX_BYTES = 2e6;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const usd = n => '$' + Math.round(n).toLocaleString('en-US');
// Only plain https links are ever shown.
const safeUrl = v => { try { const u = new URL(String(v ?? '').slice(0, 300)); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
const tidy = n => { const s = n < 1000 ? 10 : n < 10000 ? 50 : 100; return usd(Math.round(n / s) * s); };
const pct = p => (p > 0.0049 ? '+' : p < -0.0049 ? '−' : '') + Math.abs(p * 100).toFixed(0) + '%';
const cap = s => s[0].toUpperCase() + s.slice(1);
const now = new Date(), today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
const when = d => { const [y, m] = d.split('-'); return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m - 1] + ' ' + y; };
const SHAPES = ['round','oval','princess','cushion','emerald','pear','marquise','radiant','heart','asscher','trillion','old european','old mine'];
const GRADES = ['FL','IF','VVS1','VVS2','VS1','VS2','SI1','SI2','I1','I2','I3'];
const fill = (id, a, v) => $(id).innerHTML = a.map(x => `<option value="${x}"${x === v ? ' selected' : ''}>${cap(x).replace('european', 'European')}</option>`).join('');
fill('shape', SHAPES, 'round'); fill('color', [...COLORS], 'G'); fill('clarity', GRADES, 'VS2');

let extra = [], model, last;
// The sample edition never mixes invented sales with real ones.
const sampleOnly = () => EDITION.sample && extra.length < MIN_REAL;
const active = () => EDITION.sample ? (sampleOnly() ? SALES : extra) : [...SALES, ...extra];
const rebuild = () => { model = buildModel(active()); $('clear').hidden = !extra.length; };
const read = () => ({carat: parseFloat($('carat').value), shape: $('shape').value, color: $('color').value, clarity: $('clarity').value, lab: $('lab').value, origin: $('origin').value});
const name = s => `${s.carat.toFixed(2)} ct ${s.shape}, ${s.color}, ${s.clarity}${s.lab && s.lab !== 'other' ? ', ' + s.lab : ''}`;

// Top view of the cut, drawn from an outline and a smaller copy of it.
function gem(shape) {
  const P = [], N = 16;
  const box = (w, h, c) => [[-w+c,-h],[0,-h],[w-c,-h],[w,-h+c],[w,0],[w,h-c],[w-c,h],[0,h],[-w+c,h],[-w,h-c],[-w,0],[-w,-h+c]];
  const flat = {princess: box(42,42,1), emerald: box(34,48,11), radiant: box(36,46,9), asscher: box(42,42,13), trillion: [[0,-46],[23,-10],[46,34],[16,40],[-16,40],[-46,34],[-23,-10]]}[shape];
  if (flat) P.push(...flat);
  else for (let i = 0; i < N; i++) {
    const t = i / N * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), q = v => Math.sign(v) * Math.sqrt(Math.abs(v));
    P.push(shape === 'oval' ? [34*s, -48*c] : shape === 'marquise' ? [25*s*Math.abs(s)**.4, -50*c] : shape === 'pear' ? [35*s*Math.sin(t/2)**.7, -46*c] :
      shape === 'heart' ? [46*s**3, -(38*c - 15*Math.cos(2*t) - 6*Math.cos(3*t) - 3*Math.cos(4*t))] : shape === 'cushion' || shape === 'old mine' ? [43*q(s)*.98, -43*q(c)*.98] : [48*s, -48*c]);
  }
  const I = P.map(([x, y]) => [x * .55, y * .55]), pts = a => a.map(p => p.map(v => v.toFixed(1)).join()).join(' ');
  const L = P.map((p, i) => { const n = I[(i + 1) % I.length], m = I[i]; return `M${p}L${m}M${p}L${n}`; }).join('');
  $('gem').innerHTML = `<g fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"><polygon points="${pts(P)}" stroke-width="2"/><polygon points="${pts(I)}" fill="currentColor" fill-opacity=".1"/><path d="${L}" opacity=".6"/></g>`;
}

function bars(id, rows) {
  const max = Math.max(.1, ...rows.map(r => Math.abs(r[1])));
  $(id).innerHTML = rows.map(([t, p]) => { const w = Math.abs(p) / max * 50; return `<div class="bar"><span>${esc(t)}</span><i data-w="${w}" data-n="${p < 0 ? 1 : 0}"></i><b>${pct(p)}</b></div>`; }).join('');
  for (const e of $(id).querySelectorAll('i')) {
    const w = +e.dataset.w, neg = e.dataset.n === '1';
    for (const [k, v] of [['--w', w + '%'], ['--l', (neg ? 50 - w : 50) + '%'], ['--c', neg ? 'var(--dot)' : 'var(--close)'], ['--r', neg ? '4px 0 0 4px' : '0 4px 4px 0']]) e.style.setProperty(k, v);
  }
}

function whatIfs(s) {
  const at = z => Math.exp(predict(model, features({...s, ...z, date: today}), model.w)), base = at({}), out = [];
  const c = COLORS.indexOf(s.color), k = GRADES.indexOf(s.clarity), add = (t, z) => out.push([t, at(z) / base - 1]);
  if (c > 0) add(`Color ${COLORS[c-1]}, one better`, {color: COLORS[c-1]});
  if (c < COLORS.length - 1) add(`Color ${COLORS[c+1]}, one lower`, {color: COLORS[c+1]});
  if (k > 0) add(`Clarity ${GRADES[k-1]}, one better`, {clarity: GRADES[k-1]});
  if (k < GRADES.length - 1) add(`Clarity ${GRADES[k+1]}, one lower`, {clarity: GRADES[k+1]});
  if (s.carat * 1.1 <= model.maxCarat) add(`${(s.carat * 1.1).toFixed(2)} ct, 10% heavier`, {carat: s.carat * 1.1});
  if (s.carat * .9 >= model.minCarat) add(`${(s.carat * .9).toFixed(2)} ct, 10% lighter`, {carat: s.carat * .9});
  s.lab === 'GIA' ? add('No GIA report', {lab: ''}) : add('With a GIA report', {lab: 'GIA'});
  return out;
}

const WHY = {
  origin: 'This tool only covers natural, untreated diamonds. Lab-grown and treated stones sell for very different prices and need their own sales data.',
  carat: 'Enter the carat weight to see an estimate.',
  size: () => `The sales data only covers about ${model.minCarat.toFixed(2)} to ${model.maxCarat.toFixed(2)} carats, so any figure here would be a guess. Import sales of similar stones to cover this one.`,
  few: 'Fewer than two similar diamonds are in the sales data, so any figure here would be a guess. Import sales of similar stones to cover this one.'
};
const LABEL = {carat: 'Carat', color: 'Color', clarity: 'Clarity', shape: 'Shape', report: 'GIA report', date: 'Sale date'};

function render() {
  const s = read(), r = last = valueStone(model, s, today); last.stone = s;
  gem(s.shape);
  $('lead').hidden = $('rng').hidden = $('per').hidden = $('copy').hidden = !r.ok; $('net').hidden = !r.ok || EDITION.sample;
  $('likely').className = r.ok ? 'big' : 'big no'; $('copied').textContent = '';
  $('drivers').hidden = !r.ok;
  if (r.ok) {
    $('likely').textContent = tidy(r.likely); $('per').textContent = tidy(r.likely / s.carat) + ' per carat';
    $('low').textContent = tidy(r.low); $('high').textContent = tidy(r.high); $('conf').textContent = r.level;
    $('why').textContent = `Based on ${r.close} similar sales, ${r.certified} of them with a GIA report.` + (r.level === 'Low' ? ' That’s thin evidence, so treat this as a rough guide.' : '');
    $('net').textContent = `The price includes the auction’s buyer’s fee. At a 23% fee, the winning bid would be about ${tidy(r.likely / 1.23)}, and a seller would get that less the auction’s commission.`;
    bars('effects', [...r.effects.filter(e => e.f !== 'date').map(e => [LABEL[e.f], e.pct]), ['Today’s market', r.effects.find(e => e.f === 'date').pct], ['How similar stones sold', r.nearby]]);
    bars('whatif', whatIfs(s));
  } else { $('likely').textContent = r.why === 'carat' ? 'Carat needed' : 'No estimate'; const w = WHY[r.why]; $('why').textContent = typeof w === 'function' ? w() : w; }
  const list = r.comps || [];
  $('comps').innerHTML = list.map(c => {
    const u = safeUrl(c.sale.url) ? `<a href="${esc(safeUrl(c.sale.url))}" target="_blank" rel="noopener noreferrer">${esc(name(c.sale))}</a>` : esc(name(c.sale));
    const a = FACTORS.map((f, i) => [f, Math.exp(c.adj[i + 1]) - 1]).filter(q => Math.abs(q[1]) >= .005).map(q => LABEL[q[0]] + ' ' + pct(q[1])).join(', ');
    return `<tr><td data-l="Diamond">${u}</td><td data-l="Sold">${when(c.sale.date)}</td><td data-l="Sold for">${usd(c.sale.price)}</td><td data-l="Adjustments">${a || 'None'}</td><td data-l="Adjusted"><b>${r.ok ? tidy(c.adjusted) : 'Too different'}</b></td></tr>`;
  }).join('') || '<tr><td colspan="5">Enter a natural, untreated diamond to see similar sales.</td></tr>';
  draw();
}

let marks = [];
function draw() {
  const W = $('chart').clientWidth, H = 360, L = 58, R = 14, T = 12, B = 28; if (!W) return;
  const r = last, s = r.stone, all = model.sales, near = new Set((r.comps || []).map(c => c.sale));
  const xm = Math.max(...all.map(q => q.carat), r.ok ? s.carat : 0) * 1.05, ps = all.map(q => q.price).concat(r.ok ? [r.low, r.high] : []);
  const lo = Math.log(Math.min(...ps) * .85), hi = Math.log(Math.max(...ps) * 1.15), x = v => L + v / xm * (W - L - R), y = v => H - B - (Math.log(v) - lo) / (hi - lo) * (H - B - T);
  let g = '';
  for (const t of [50,100,250,500,1000,2500,5000,10000,25000,50000,100000]) if (Math.log(t) > lo && Math.log(t) < hi) g += `<line x1="${L}" x2="${W-R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${L-8}" y="${y(t)+4}" text-anchor="end">${usd(t)}</text>`;
  const step = xm > 5 ? 1 : .5; for (let t = step; t < xm; t += step) g += `<text x="${x(t)}" y="${H-B+18}" text-anchor="middle">${t} ct</text>`;
  marks = all.map(q => ({q, x: x(q.carat), y: y(q.price), n: near.has(q)})).sort((a, b) => a.n - b.n);
  g += marks.map(m => `<circle cx="${m.x}" cy="${m.y}" r="${m.n ? 6 : 4.5}" fill="var(${m.n ? '--close' : '--dot'})" stroke="var(--bg)" stroke-width="1.5"/>`).join('');
  if (r.ok) g += `<line x1="${x(s.carat)}" x2="${x(s.carat)}" y1="${y(r.low)}" y2="${y(r.high)}" stroke="var(--hot)" stroke-width="3" stroke-linecap="round"/><circle cx="${x(s.carat)}" cy="${y(r.likely)}" r="9" fill="var(--hot)" stroke="var(--bg)" stroke-width="2"/>`;
  $('chart').innerHTML = g; $('tip').hidden = true;
}
$('chart').addEventListener('pointermove', e => {
  const b = $('chart').getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top; let m, d = 24;
  for (const k of marks) { const q = Math.hypot(k.x - px, k.y - py); if (q < d) { d = q; m = k; } }
  $('tip').hidden = !m; if (!m) return;
  $('tip').textContent = `${name(m.q)}. ${usd(m.q.price)}, ${when(m.q.date)}`;
  $('tip').style.left = Math.min(Math.max(0, m.x - 110), b.width - 230) + 'px'; $('tip').style.top = (m.y > 90 ? m.y - 74 : m.y + 14) + 'px';
});
$('chart').addEventListener('pointerleave', () => $('tip').hidden = true);

function trust() {
  const g = model.sales.filter(q => q.lab === 'GIA').length, b = model.sales.filter(q => q.carat >= 1.5).length;
  const from = sampleOnly() ? 'invented sample sales' : EDITION.sample ? 'sales you imported' : `sales${extra.length ? `, including ${extra.length} you imported` : ''}`;
  $('trust').textContent = `The tool hides each sale, predicts it from the others and compares. It was typically off by ${(model.medianError * 100).toFixed(0)}%, and ${(model.within25 * 100).toFixed(0)}% of predictions landed within 25% of the listed price. It uses ${model.sales.length} ${from}. ${g} have a GIA report, and ${b} weigh 1.5 carats or more.`;
  $('intro').textContent = sampleOnly() ? 'Copy the details from the grading report to see how the tool works, then import real sales for real estimates.' : 'Copy the details from the grading report. The estimate comes from similar diamonds that sold.';
  $('notice').hidden = !sampleOnly();
  $('noticetext').textContent = `Demo with invented sales. These prices aren’t real. Import at least ${MIN_REAL} real sales to replace them` + (extra.length ? ` (${extra.length} so far).` : '.');
}

// CSV import
function parse(t) {
  const out = []; let row = [], f = '', q = false; t = t.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i+1] === '"') { f += c; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i+1] === '\n') i++; row.push(f); f = ''; if (row.some(v => v.trim())) out.push(row); row = []; } else f += c; }
  row.push(f); if (row.some(v => v.trim())) out.push(row); return out;
}
const COLS = {date: ['sale_date','date','sold_date'], price: ['sold_price_usd','price_with_premium_usd','sold_price','price'], carat: ['carat','carats','weight'], shape: ['shape'], color: ['color','colour'], clarity: ['clarity'], lab: ['lab','report_lab'], report: ['report_number'], source: ['source'], url: ['url','link'], status: ['status','price_type'], origin: ['origin'], usable: ['usable_comparable']};
const text = v => String(v ?? '').slice(0, 300);
// Every sale goes through here, whether it comes from a file or from browser storage.
function clean(v) {
  const s = {date: toDate(text(v.date)), price: Number(text(v.price).replace(/[$,\s]/g, '') || NaN), carat: Number(text(v.carat) || NaN), shape: text(v.shape).toLowerCase().replace(/ (brilliant|cut)( .*)?$/, ''), color: text(v.color).toUpperCase(), clarity: text(v.clarity).toUpperCase().replace(/\s/g, ''), lab: text(v.lab).toUpperCase(), report: text(v.report), source: text(v.source), url: safeUrl(v.url)};
  if (!s.date || s.date > today) return 'missing or invalid sale date';
  if (!(s.price > 0 && s.price < 1e9) || !(s.carat > 0 && s.carat < 1000)) return 'missing or impossible price or carat';
  if (!SHAPES.includes(s.shape)) return 'unknown shape';
  if (!/^[D-N](\/[D-N])?$/.test(s.color) || !Object.hasOwn(CLARITY, s.clarity)) return 'color or clarity not recognized';
  return s;
}
const idOf = s => s.url || [s.report, s.date, s.price, s.carat, s.shape, s.color, s.clarity].join('|');
function toDate(v) {
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (!m) { const u = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (u) m = [0, u[3], u[1], u[2]]; }
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return ''; return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
}
function importCsv(text) {
  const rows = parse(text), head = (rows.shift() || []).map(h => h.trim().toLowerCase().replace(/\s+/g, '_')), at = {};
  for (const k in COLS) at[k] = head.findIndex(h => COLS[k].includes(h));
  const miss = ['date','price','carat','shape','color','clarity'].filter(k => at[k] < 0);
  if (miss.length) return `Nothing imported. The file needs these columns: ${miss.map(k => COLS[k][0]).join(', ')}.`;
  const seen = new Set([...(EDITION.sample ? [] : SALES), ...extra].map(idOf)), skip = {}, bad = k => skip[k] = (skip[k] || 0) + 1; let n = 0;
  for (const r of rows) {
    const v = k => at[k] < 0 ? '' : (r[at[k]] || '').trim();
    if (v('status') && v('status').toLowerCase() !== 'sold') { bad('not marked as sold'); continue; }
    if (/lab|treat|enhanc|synth/i.test(v('origin'))) { bad('lab-grown or treated'); continue; }
    if (/^false$/i.test(v('usable'))) { bad('marked unusable'); continue; }
    const s = clean({date: v('date'), price: v('price'), carat: v('carat'), shape: v('shape'), color: v('color'), clarity: v('clarity'), lab: v('lab'), report: v('report'), source: v('source'), url: v('url')});
    if (typeof s === 'string') bad(s);
    else if (seen.has(idOf(s))) bad('already in the data');
    else if (extra.length >= MAX_ROWS) bad(`over the ${MAX_ROWS.toLocaleString('en-US')}-sale limit`);
    else { seen.add(idOf(s)); extra.push(s); n++; }
  }
  let kept = true; try { localStorage.setItem(KEY, JSON.stringify(extra)); } catch { kept = false; }
  const why = Object.entries(skip).map(([k, c]) => `${c} ${k}`).join(', ');
  return `Imported ${n} ${n === 1 ? 'sale' : 'sales'}.` + (why ? ` Skipped: ${why}.` : '') + (n && !kept ? ' This browser won’t save them after you close the page.' : '');
}
const refresh = () => { rebuild(); trust(); render(); };
$('file').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; if (f.size > MAX_BYTES) { e.target.value = ''; $('imported').textContent = 'Nothing imported. The file is over 2 MB.'; return; } const msg = importCsv(await f.text()); e.target.value = ''; refresh(); $('imported').textContent = msg; });
$('clear').addEventListener('click', () => { extra = []; try { localStorage.removeItem(KEY); } catch {} refresh(); $('imported').textContent = 'Imported sales removed.'; });
const copy = async (t, id, ok) => { let done = false; try { await navigator.clipboard.writeText(t); done = true; } catch {
  const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); try { done = document.execCommand('copy'); } catch {} a.remove(); }
  $(id).textContent = done ? ok : 'Couldn’t copy. Your browser blocked it.'; };
$('heads').addEventListener('click', () => copy('sale_date,sold_price_usd,carat,shape,color,clarity,lab,report_number,source,url', 'imported', 'Column names copied. Paste them as the first row of your file.'));
$('copy').addEventListener('click', () => {
  const s = last.stone, more = [['cut','Cut'],['fluor','Fluorescence'],['polish','Polish'],['symm','Symmetry'],['mm','Measurements (mm)'],['repno','Report number']].filter(([i]) => $(i).value).map(([i, l]) => `${l}: ${$(i).value}`);
  copy([`Diamond: ${name(s)}, natural`, ...more, ...(sampleOnly() ? ['DEMO ONLY: based on invented sales, not real prices'] : []), `Likely price: ${tidy(last.likely)} (${tidy(last.low)} to ${tidy(last.high)})${EDITION.sample ? '' : ', including buyer’s fee'}`, `Confidence: ${last.level}, from ${last.close} similar sales`, `Estimated ${today}. Prototype estimate, not an appraisal.`].join('\n'), 'copied', 'Copied');
});
$('form').addEventListener('submit', e => e.preventDefault());
$('form').addEventListener('input', render);
try { const saved = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(saved)) extra = saved.slice(0, MAX_ROWS).map(s => clean(Object(s))).filter(s => typeof s === 'object'); } catch {}
const ro = new ResizeObserver(draw);
refresh(); ro.observe($('chart'));
