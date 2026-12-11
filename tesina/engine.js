/*
 * Motore del laboratorio della tesina (LLN e CLT): generatori, distribuzioni, distanza KS, copertura degli intervalli.
 * Nessuna dipendenza e nessun accesso al DOM: gira nel browser e in Node (test in test/engine.test.js, valori di riferimento da scipy).
 */
(function (root) {
  "use strict";

  /* ---------- Generatori (stessi di homework 10 e 11) ---------- */
  function mulberry32(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function boxMuller(rnd) { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }

  /* ---------- Normale standard: erf (serie / frazione continua), Φ, quantile ---------- */
  function erfc(x) {
    if (x < 0) return 2 - erfc(-x);
    if (x < 2.5) {                                         // erf(x) = 2/√π · Σ (-1)^k x^(2k+1) / (k!(2k+1))
      let term = x, sum = x;
      for (let k = 1; k < 200; k++) { term *= -x * x / k; const d = term / (2 * k + 1); sum += d; if (Math.abs(d) < 1e-17 * Math.abs(sum)) break; }
      return 1 - (2 / Math.sqrt(Math.PI)) * sum;
    }
    let f = 0;                                             // frazione continua di Lentz: erfc(x) = e^{-x²}/√π · 1/(x+ (1/2)/(x+ 1/(x+ (3/2)/(x+ ...))))
    for (let k = 120; k >= 1; k--) f = (k / 2) / (x + f);
    return Math.exp(-x * x) / Math.sqrt(Math.PI) / (x + f);
  }
  const Phi = (x) => 0.5 * erfc(-x / Math.SQRT2);
  const phi = (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  function zQuantile(p) {                                  // inversa di Φ: bisezione + Newton
    if (!(p > 0 && p < 1)) return p === 0 ? -Infinity : p === 1 ? Infinity : NaN;
    let lo = -40, hi = 40, x = 0;
    for (let i = 0; i < 200; i++) { x = (lo + hi) / 2; if (Phi(x) < p) lo = x; else hi = x; if (hi - lo < 1e-3) break; }
    for (let i = 0; i < 50; i++) { const d = (Phi(x) - p) / phi(x); x -= d; if (Math.abs(d) < 1e-15) break; }
    return x;
  }

  /* ---------- Distribuzioni ---------- */
  // Ognuna: sample(rnd), cdf(x), mean, sd (Infinity se la varianza non esiste), skew, rho = E|X-μ|³, range = [a,b] se limitata
  function bernoulli(p) {
    const q = 1 - p;
    return { key: "bern", name: `Bernoulli(${p})`, sample: (r) => (r() < p ? 1 : 0), cdf: (x) => (x < 0 ? 0 : x < 1 ? q : 1),
      mean: p, sd: Math.sqrt(p * q), skew: (1 - 2 * p) / Math.sqrt(p * q), rho: p * q * (p * p + q * q), range: [0, 1], discrete: true };
  }
  function uniform() {
    return { key: "unif", name: "Uniforme[0,1]", sample: (r) => r(), cdf: (x) => (x < 0 ? 0 : x > 1 ? 1 : x),
      mean: 0.5, sd: Math.sqrt(1 / 12), skew: 0, rho: 1 / 32, range: [0, 1] };
  }
  function exponential() {
    return { key: "exp", name: "Esponenziale(1)", sample: (r) => -Math.log(1 - r()), cdf: (x) => (x <= 0 ? 0 : 1 - Math.exp(-x)),
      mean: 1, sd: 1, skew: 2, rho: 12 / Math.E - 2, range: null };
  }
  function bimodal() {                                     // metà U[0,1], metà U[3,4]
    return { key: "bim", name: "Bimodale (U[0,1] e U[3,4])", sample: (r) => (r() < 0.5 ? r() : 3 + r()),
      cdf: (x) => (x <= 0 ? 0 : x < 1 ? x / 2 : x < 3 ? 0.5 : x < 4 ? 0.5 + (x - 3) / 2 : 1),
      mean: 2, sd: Math.sqrt(7 / 3), skew: 0, rho: 15 / 4, range: [0, 4] };
  }
  function pareto(a) {                                     // x_m = 1: P(X>x) = x^{-α}, x ≥ 1
    const mean = a > 1 ? a / (a - 1) : Infinity;
    const sd = a > 2 ? Math.sqrt(a / ((a - 1) ** 2 * (a - 2))) : Infinity;
    return { key: "par", name: `Pareto(α=${a})`, sample: (r) => Math.pow(1 - r(), -1 / a), cdf: (x) => (x <= 1 ? 0 : 1 - Math.pow(x, -a)),
      mean, sd, skew: a > 3 ? (2 * (1 + a) / (a - 3)) * Math.sqrt((a - 2) / a) : Infinity, rho: a > 3 ? paretoRho(a, mean) : Infinity, range: null, alpha: a };
  }
  function paretoRho(a, mu) {                              // E|X-μ|³ in forma chiusa, α>3
    const F = (x) => a * (Math.pow(x, 3 - a) / (3 - a) - 3 * mu * Math.pow(x, 2 - a) / (2 - a) + 3 * mu * mu * Math.pow(x, 1 - a) / (1 - a) + mu ** 3 * Math.pow(x, -a) / a);
    return (0 - F(mu)) - (F(mu) - F(1));                   // ∫_μ^∞ (x-μ)³ f  −  ∫_1^μ (x-μ)³ f
  }
  function cauchy() {
    return { key: "cau", name: "Cauchy(0,1)", sample: (r) => Math.tan(Math.PI * (r() - 0.5)), cdf: (x) => 0.5 + Math.atan(x) / Math.PI,
      mean: NaN, sd: Infinity, skew: NaN, rho: Infinity, range: null, center: 0 };
  }
  // p = probabilità di Bernoulli, alpha = indice di Pareto
  function makeDist(key, o = {}) {
    switch (key) {
      case "bern": return bernoulli(o.p ?? 0.1);
      case "unif": return uniform();
      case "exp": return exponential();
      case "bim": return bimodal();
      case "par": return pareto(o.alpha ?? 3);
      case "cau": return cauchy();
    }
    throw new Error("distribuzione sconosciuta: " + key);
  }

  /* ---------- Statistiche ---------- */
  function ksSorted(v, cdf) {                              // v già ordinato, F continua; con valori ripetuti confronta F_n(x) e F_n(x−) con F(x) a ogni valore distinto
    const n = v.length; let d = 0, i = 0;
    while (i < n) {
      let j = i; while (j + 1 < n && v[j + 1] === v[i]) j++;
      const F = cdf(v[i]); d = Math.max(d, Math.abs(F - i / n), Math.abs((j + 1) / n - F)); i = j + 1;
    }
    return d;
  }
  function ks(sample, cdf) { return ksSorted(Float64Array.from(sample).sort(), cdf); }
  function quantileSorted(v, q) {                          // interpolazione lineare (come numpy.quantile, metodo "linear")
    const h = (v.length - 1) * q, i = Math.floor(h), f = h - i;
    return i + 1 < v.length ? v[i] * (1 - f) + v[i + 1] * f : v[i];
  }
  // griglia logaritmica di n interi distinti da lo a hi
  function logGrid(lo, hi, perDecade = 6) {
    const out = [], k = Math.max(1, Math.round(Math.log10(hi / lo) * perDecade));
    for (let i = 0; i <= k; i++) { const n = Math.round(lo * Math.pow(hi / lo, i / k)); if (!out.length || n > out[out.length - 1]) out.push(n); }
    return out;
  }

  /* ---------- Pannello 1: traiettorie della media campionaria ---------- */
  // Restituisce, per ogni traiettoria, la media dei primi n a ogni n della griglia, più la media di tutte.
  function trajectories(dist, nMax, m, seed, grid) {
    const rnd = mulberry32(seed), lines = [], all = new Float64Array(grid.length);
    for (let j = 0; j < m; j++) {
      const line = new Float64Array(grid.length); let s = 0, g = 0;
      for (let i = 1; i <= nMax && g < grid.length; i++) { s += dist.sample(rnd); if (i === grid[g]) { line[g] = s / i; all[g] += line[g] / m; g++; } }
      lines.push(line);
    }
    return { lines, mean: all };
  }

  /* ---------- Pannelli 2-4: medie standardizzate ---------- */
  // mode "z": √n (ȳ-μ)/σ con σ vero; mode "t": √n (ȳ-c)/s con s deviazione standard campionaria (c = μ, o il centro per Cauchy).
  // Per ogni replica si percorre una sola volta fino a nMax, leggendo le somme parziali nei punti della griglia.
  function standardizedMeans(dist, grid, reps, seed, mode = "z") {
    const rnd = mulberry32(seed), nMax = grid[grid.length - 1];
    const c = Number.isFinite(dist.mean) ? dist.mean : dist.center;
    const Z = grid.map(() => new Float64Array(reps)), M = grid.map(() => new Float64Array(reps));
    for (let r = 0; r < reps; r++) {
      let s = 0, s2 = 0, g = 0;
      for (let i = 1; i <= nMax; i++) {
        const x = dist.sample(rnd); s += x; s2 += x * x;
        if (i === grid[g]) {
          const mean = s / i;
          M[g][r] = mean;
          if (mode === "z") Z[g][r] = Math.sqrt(i) * (mean - c) / dist.sd;
          else { const sd = Math.sqrt(Math.max(0, (s2 - i * mean * mean) / (i - 1))); Z[g][r] = sd > 0 ? Math.sqrt(i) * (mean - c) / sd : (mean > c ? Infinity : mean < c ? -Infinity : 0); }
          g++;
        }
      }
    }
    return { Z, M };
  }
  function ksVsN(dist, grid, reps, seed, mode = "z") {
    const { Z, M } = standardizedMeans(dist, grid, reps, seed, mode);
    const ksv = Z.map((z) => ksSorted(z.sort(), Phi));
    return { ks: ksv, iqr: M.map((mm) => { const v = Float64Array.from(mm).sort(); return quantileSorted(v, 0.75) - quantileSorted(v, 0.25); }) };
  }
  function berryEsseen(dist, n) { return 0.4748 * dist.rho / (dist.sd ** 3 * Math.sqrt(n)); }  // C ≤ 0,4748 (Shevtsova, 2011)

  /* ---------- Pannello 5: copertura degli intervalli ---------- */
  // Intervalli per μ di livello 1-δ, a σ nota: normale ȳ ± z σ/√n; Chebyshev ȳ ± σ/√(nδ); Hoeffding ȳ ± (b-a)√(ln(2/δ)/(2n)).
  function halfWidths(dist, n, level) {
    const d = 1 - level, out = {};
    out.normal = zQuantile(1 - d / 2) * dist.sd / Math.sqrt(n);
    out.chebyshev = dist.sd / Math.sqrt(n * d);
    out.hoeffding = dist.range ? (dist.range[1] - dist.range[0]) * Math.sqrt(Math.log(2 / d) / (2 * n)) : NaN;
    return out;
  }
  function coverage(dist, n, reps, level, seed) {
    const rnd = mulberry32(seed), hw = halfWidths(dist, n, level), hit = { normal: 0, chebyshev: 0, hoeffding: 0 };
    for (let r = 0; r < reps; r++) {
      let s = 0; for (let i = 0; i < n; i++) s += dist.sample(rnd);
      const e = Math.abs(s / n - dist.mean);
      for (const k in hit) if (e <= hw[k]) hit[k]++;
    }
    const out = {};
    for (const k in hit) out[k] = { coverage: Number.isNaN(hw[k]) ? NaN : hit[k] / reps, halfWidth: hw[k] };
    return out;
  }

  const api = { mulberry32, boxMuller, erfc, Phi, phi, zQuantile, makeDist, bernoulli, uniform, exponential, bimodal, pareto, cauchy,
    ks, ksSorted, quantileSorted, logGrid, trajectories, standardizedMeans, ksVsN, berryEsseen, halfWidths, coverage };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LabEngine = api;
})(typeof self !== "undefined" ? self : this);
