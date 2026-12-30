// Valuation engine: comparable sales, adjusted with a small regression.
const COLORS = 'DEFGHIJKLMN';
const CLARITY = {FL:0, IF:0.5, VVS1:1, VVS2:2, VVS:1.5, VS1:3, VS2:4, VS:3.5, SI1:5, SI2:6, SI:5.5, SI3:6.5, I1:7, I2:8, I3:9};
const FACTORS = ['carat', 'color', 'clarity', 'shape', 'report', 'date'];
const RIDGE = 0.5, REACH = 1.6;

const colorNum = c => { const p = c.split('/').map(x => COLORS.indexOf(x)); return p.reduce((a, b) => a + b, 0) / p.length; };
const yearNum = d => { const [y, m, dd] = d.split('-').map(Number); return y + (m - 1) / 12 + (dd - 1) / 365 - 2024; };

// Stone -> numbers the regression can use. First entry is the constant.
const features = s => [1, Math.log(s.carat), colorNum(s.color), CLARITY[s.clarity], s.shape === 'round' ? 1 : 0, s.lab === 'GIA' ? 1 : 0, yearNum(s.date)];

function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

// How different two stones are: 1 is roughly "one noticeable step apart".
function distance(a, b) {
  return Math.hypot((a[1] - b[1]) / 0.25, (a[2] - b[2]) / 2, (a[3] - b[3]) / 1.5, (a[4] - b[4]) * 0.6, (a[5] - b[5]) * 1, (a[6] - b[6]) / 4);
}

const quantile = (v, q) => { const s = [...v].sort((a, b) => a - b), i = (s.length - 1) * q, l = Math.floor(i); return s[l] + (s[Math.min(l + 1, s.length - 1)] - s[l]) * (i - l); };

function buildModel(sales) {
  const X = sales.map(features), y = sales.map(s => Math.log(s.price)), k = X[0].length;
  const A = X[0].map((_, a) => X[0].map((_, b) => X.reduce((s, r) => s + r[a] * r[b], a === b && a ? RIDGE : 0)));
  const v = X[0].map((_, a) => X.reduce((s, r, i) => s + r[a] * y[i], 0));
  const w = solve(A, v);
  const mean = X[0].map((_, a) => X.reduce((s, r) => s + r[a], 0) / X.length);
  const m = {sales, X, y, w, mean};
  // Accuracy: hide each sale, refit without it, predict it.
  m.errors = X.map((x, i) => {
    const wi = solve(A.map((r, a) => r.map((q, b) => q - x[a] * x[b])), v.map((q, a) => q - x[a] * y[i]));
    return predict(m, x, wi, i) - y[i];
  });
  const pct = m.errors.map(e => Math.abs(Math.exp(e) - 1));
  m.medianError = quantile(pct, 0.5);
  m.within25 = pct.filter(e => e <= 0.25).length / pct.length;
  m.maxCarat = Math.max(...sales.map(s => s.carat));
  m.minCarat = Math.min(...sales.map(s => s.carat));
  return m;
}

// Regression baseline, nudged by how nearby stones actually sold against it.
function predict(m, x, w, skip = -1) {
  let sw = 3, sr = 0;
  m.X.forEach((r, i) => {
    if (i === skip) return;
    const g = Math.exp(-0.5 * (distance(x, r) / REACH) ** 2);
    sw += g; sr += g * (m.y[i] - dot(w, r));
  });
  return dot(w, x) + sr / sw;
}

function valueStone(m, stone, today) {
  const s = {...stone, date: today}, x = features(s);
  if (stone.origin !== 'natural') return {ok: false, why: 'origin'};
  if (!(s.carat > 0)) return {ok: false, why: 'carat'};
  const comps = m.sales.map((c, i) => {
    const d = distance(x, m.X[i]);
    const adj = m.w.map((q, a) => q * (x[a] - m.X[i][a]));
    return {sale: c, d, adj, adjusted: c.price * Math.exp(adj.reduce((p, q) => p + q, 0))};
  }).sort((a, b) => a.d - b.d);
  const close = comps.filter(c => Math.abs(Math.log(c.sale.carat / s.carat)) < 0.3 && Math.abs(colorNum(c.sale.color) - x[2]) <= 2 && Math.abs(CLARITY[c.sale.clarity] - x[3]) <= 2);
  if (s.carat > m.maxCarat * 1.05 || s.carat < m.minCarat * 0.9) return {ok: false, why: 'size', comps: comps.slice(0, 8), close: close.length};
  if (close.length < 2) return {ok: false, why: 'few', comps: comps.slice(0, 8), close: close.length};
  const big = m.sales.filter(c => c.carat >= 1.5).length;
  const certified = close.filter(c => c.sale.lab === 'GIA').length;
  let level = close.length >= 20 && certified >= 8 && m.medianError < 0.12 ? 'High' : close.length >= 6 ? 'Medium' : 'Low';
  if (s.carat >= 1.5 && big < 8) level = 'Low';
  if (s.lab === 'GIA' && certified < 3) level = 'Low';
  const spread = quantile(m.errors.map(Math.abs), level === 'Low' ? 0.9 : 0.8);
  const mid = predict(m, x, m.w);
  const base = m.mean.map((q, a) => m.w[a] * (x[a] - q));
  return {ok: true, likely: Math.exp(mid), low: Math.exp(mid - spread), high: Math.exp(mid + spread), level, close: close.length, certified, comps: comps.slice(0, 8),
    effects: FACTORS.map((f, i) => ({f, pct: Math.exp(base[i + 1]) - 1})), nearby: Math.exp(mid - dot(m.w, x)) - 1, average: Math.exp(dot(m.w, m.mean))};
}
