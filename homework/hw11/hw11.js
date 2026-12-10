/* Homework 11: GBM e Ornstein-Uhlenbeck (Es. 1), limite di Poisson della multinomiale (Es. 2), disuguaglianze di Markov e Chebyshev (Es. 3). */
function mulberry32(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function normal(rnd) { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const variance = (a) => { const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1); };
function lgamma(z) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = z, t = z + 5.5; t -= (z + 0.5) * Math.log(t); let s = 1.000000000190015;
  for (const q of c) s += q / ++y;
  return -t + Math.log(2.5066282746310005 * s / z);
}

/* ---------- Es. 1: GBM e OU con gli stessi incrementi browniani ---------- */
// GBM:  dS = mu S dt + sigma S dW      ->  S_{t+dt} = S_t exp((mu - sigma²/2) dt + sigma sqrt(dt) Z)        (soluzione esatta)
// OU:   dX = theta (m - X) dt + sigma dW ->  X_{t+dt} = m + (X_t - m) e^{-theta dt} + sigma sqrt((1-e^{-2 theta dt})/(2 theta)) Z   (esatta)
function simulateSde(p, nPaths, steps, T, seed) {
  const rnd = mulberry32(seed), dt = T / steps, g = [], o = [];
  const ea = Math.exp(-p.theta * dt), sd = p.sOU * Math.sqrt((1 - ea * ea) / (2 * p.theta));
  for (let j = 0; j < nPaths; j++) {
    let s = p.S0, x = p.X0; const gp = [s], op = [x];
    for (let i = 0; i < steps; i++) {
      const z = normal(rnd);
      s *= Math.exp((p.mu - p.sG * p.sG / 2) * dt + p.sG * Math.sqrt(dt) * z);
      x = p.m + (x - p.m) * ea + sd * z;                // stesso Z: confronto a parità di rumore
      gp.push(s); op.push(x);
    }
    g.push(gp); o.push(op);
  }
  return { g, o, ts: Array.from({ length: steps + 1 }, (_, i) => i * dt) };
}
const gbmMean = (p, t) => p.S0 * Math.exp(p.mu * t), gbmVar = (p, t) => p.S0 ** 2 * Math.exp(2 * p.mu * t) * (Math.exp(p.sG ** 2 * t) - 1);
const ouMean = (p, t) => p.m + (p.X0 - p.m) * Math.exp(-p.theta * t), ouVar = (p, t) => (p.sOU ** 2 / (2 * p.theta)) * (1 - Math.exp(-2 * p.theta * t));

/* ---------- Es. 2: multinomiale -> Poisson ---------- */
const binPmf = (k, n, p) => (k < 0 || k > n ? 0 : p >= 1 ? (k === n ? 1 : 0) : Math.exp(lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) + (p > 0 ? k * Math.log(p) : (k ? -Infinity : 0)) + (n - k) * Math.log1p(-p)));
const poisPmf = (k, l) => Math.exp(k * Math.log(l) - l - lgamma(k + 1));
function tvBinPois(n, l) { let s = 0; const K = Math.max(60, Math.ceil(l + 12 * Math.sqrt(l + 1))); for (let k = 0; k <= Math.max(n, K); k++) s += Math.abs(binPmf(k, n, l / n) - poisPmf(k, l)); return s / 2; }
// n estrazioni indipendenti in 3 celle di probabilità l_i/n (più la cella "resto"): conteggi (N1, N2, N3)
function multinomial(n, ls, m, seed) {
  const rnd = mulberry32(seed), cum = []; ls.reduce((a, l, i) => (cum[i] = a + l / n), 0);
  const out = ls.map(() => new Int32Array(m));
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const u = rnd(); for (let c = 0; c < cum.length; c++) if (u < cum[c]) { out[c][j]++; break; } }
  return out;
}

/* ---------- Es. 3: Markov e Chebyshev su distribuzioni note ---------- */
const erfc = (x) => { const t = 1 / (1 + 0.5 * Math.abs(x)); const r = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? r : 2 - r; };
const DIST = {
  exp: { name: "Esponenziale(1)", mu: 1, sd: 1, nonneg: true, tailGE: (a) => Math.exp(-a), absDev: (k) => Math.exp(-(1 + k)) + (k < 1 ? 1 - Math.exp(-(1 - k)) : 0) },
  unif: { name: "Uniforme[0,1]", mu: 0.5, sd: Math.sqrt(1 / 12), nonneg: true, tailGE: (a) => Math.max(0, Math.min(1, 1 - a)), absDev: (k) => Math.max(0, 1 - 2 * k * Math.sqrt(1 / 12)) },
  pois: { name: "Poisson(3)", mu: 3, sd: Math.sqrt(3), nonneg: true, tailGE: (a) => { let s = 0; for (let j = 0; j < Math.ceil(a); j++) s += poisPmf(j, 3); return 1 - s; },
    absDev: (k) => { const lo = 3 - k * Math.sqrt(3), hi = 3 + k * Math.sqrt(3); let s = 0; for (let j = 0; j < 80; j++) if (j <= lo || j >= hi) s += poisPmf(j, 3); return s; } },
  norm: { name: "Normale(0,1)", mu: 0, sd: 1, nonneg: false, absDev: (k) => erfc(k / Math.SQRT2) },
};

if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id), C = Plots.COL, f = (v, d = 3) => v.toFixed(d).replace(".", ",");

  /* Es. 1 */
  const run1 = () => {
    const p = { mu: +$("mu").value, sG: +$("sg").value, S0: 1, theta: +$("th").value, m: 1, sOU: +$("so").value, X0: 1 };
    $("mu-v").textContent = f(p.mu, 2); $("sg-v").textContent = f(p.sG, 2); $("th-v").textContent = f(p.theta, 1); $("so-v").textContent = f(p.sOU, 2);
    const T = 5, steps = 250, N = 1500, R = simulateSde(p, N, steps, T, +$("seed").value || 1), ts = R.ts, col = (arr, i) => arr.map((a) => a[i]);
    const lines = (arr) => arr.slice(0, 25);
    const band = (m, v) => ({ lo: ts.map((t) => m(p, t) - 2 * Math.sqrt(v(p, t))), hi: ts.map((t) => m(p, t) + 2 * Math.sqrt(v(p, t))) });
    const bg = band(gbmMean, gbmVar), bo = band(ouMean, ouVar);
    const yG = [Math.min(...R.g.slice(0, 25).flat(), 0), Math.min(Math.max(...R.g.slice(0, 25).flat()), 3 * Math.max(...bg.hi.slice(0, 120)))];
    Plots.paths($("c-gbm"), { xs: ts, lines: lines(R.g), bands: bg, mean: ts.map((_, i) => mean(col(R.g, i))), expected: ts.map((t) => gbmMean(p, t)), xTitle: "tempo (GBM)", yRange: yG, xLog: false });
    Plots.paths($("c-ou"), { xs: ts, lines: lines(R.o), bands: bo, mean: ts.map((_, i) => mean(col(R.o, i))), expected: ts.map((t) => ouMean(p, t)), xTitle: "tempo (Ornstein–Uhlenbeck)", yRange: [Math.min(...bo.lo), Math.max(...bo.hi)], xLog: false });
    const rows = [1, 2.5, 5].map((t) => { const i = ts.findIndex((x) => x >= t - 1e-9), g = col(R.g, i), o = col(R.o, i);
      return `<tr><td>t = ${t}</td><td>${f(mean(g))} / ${f(gbmMean(p, t))}</td><td>${f(variance(g))} / ${f(gbmVar(p, t))}</td><td>${f(mean(o))} / ${f(ouMean(p, t))}</td><td>${f(variance(o))} / ${f(ouVar(p, t))}</td></tr>`; }).join("");
    $("sde-out").innerHTML = `<table class="res-table"><thead><tr><th></th><th>GBM media (oss. / teor.)</th><th>GBM varianza</th><th>OU media</th><th>OU varianza</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="legend-note">1500 traiettorie, 250 passi, stesso rumore per i due processi. GBM: la varianza cresce senza limite e i valori restano positivi. OU: la media tende a m = 1 e la varianza si stabilizza a σ²/(2θ) = ${f(p.sOU ** 2 / (2 * p.theta), 3)}.</p>`;
  };
  ["mu", "sg", "th", "so", "seed"].forEach((id) => $(id).addEventListener("input", () => { clearTimeout(run1.t); run1.t = setTimeout(run1, 150); }));

  /* Es. 2 */
  const run2 = () => {
    const n = +$("n").value, ls = [2, 1.5, 1], m = 4000; $("n-v").textContent = n;
    const r = multinomial(n, ls, m, 5), N1 = Array.from(r[0]);
    Plots.hist($("h-mn"), { values: N1, density: (x) => (x < 0 ? 0 : poisPmf(x, 2)), note: `N₁ da multinomiale(n=${n}) vs Poisson(2)` });
    const mm = (a) => mean(Array.from(a)), c12 = (() => { const a = Array.from(r[0]), b = Array.from(r[1]), ma = mm(a), mb = mm(b); return a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0) / (m - 1); })();
    $("mn-out").innerHTML = `Media di N₁ ${f(mean(N1))} (λ₁ = 2), varianza ${f(variance(N1))} (Poisson: 2; binomiale: ${f(2 * (1 - 2 / n))}). Covarianza tra N₁ e N₂ ${f(c12)} (teoria: −λ₁λ₂/n = ${f(-3 / n)}, tende a 0: conteggi asintoticamente indipendenti). Distanza in variazione totale esatta tra Binomiale(n, 2/n) e Poisson(2): <b>${f(tvBinPois(n, 2), 4)}</b> (limite di Le Cam λ²/n = ${f(Math.min(1, 4 / n), 4)}).`;
    const ns = [3, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
    Plots.curves($("c-tv"), { xs: ns, xLog: true, yLog: true, ymin: 1e-4, ymax: 1, xTitle: "n", series: [
      { name: "TV(Bin(n, 2/n), Poisson(2))", ys: ns.map((x) => tvBinPois(x, 2)), color: C.green, markers: true }, { name: "limite λ²/n", ys: ns.map((x) => Math.min(1, 4 / x)), color: C.amber, dash: true }] });
  };
  $("n").addEventListener("input", () => { clearTimeout(run2.t); run2.t = setTimeout(run2, 150); });

  /* Es. 3 */
  const run3 = () => {
    const d = DIST[$("dist").value], a = +$("a").value;
    const mk = (k) => { const ex = d.absDev(k), b = 1 / (k * k); return `<tr><td>${k}</td><td>${f(ex, 4)}</td><td>${f(Math.min(1, b), 4)}</td><td>${f(ex / Math.min(1, b), 2)}</td></tr>`; };
    $("cheb").innerHTML = `<table class="res-table"><thead><tr><th>k</th><th>P(|X−μ| ≥ kσ) esatta</th><th>limite 1/k²</th><th>esatta / limite</th></tr></thead><tbody>${[1, 1.5, 2, 3, 4, 5].map(mk).join("")}</tbody></table>`;
    if (d.nonneg) { const ex = d.tailGE(a), b = Math.min(1, d.mu / a); $("mark").innerHTML = `<p>Markov per X ≥ 0 con a = ${f(a, 1)}: P(X ≥ a) = <b>${f(ex, 4)}</b> ≤ E[X]/a = <b>${f(b, 4)}</b>.</p>`; }
    else $("mark").innerHTML = "<p>La normale non è non negativa: Markov non si applica direttamente a X (si usa su |X| o su X²: da qui Chebyshev).</p>";
    $("a-v").textContent = f(a, 1);
  };
  ["dist", "a"].forEach((id) => $(id).addEventListener("input", run3));
  window.addEventListener("load", () => { run1(); run2(); run3(); });
}
if (typeof module !== "undefined") module.exports = { simulateSde, gbmMean, gbmVar, ouMean, ouVar, tvBinPois, multinomial, DIST, mean, variance, binPmf, poisPmf };
