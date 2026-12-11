// Test del motore contro scipy (test/ref.json, generato da test/make_ref.py). Esecuzione: node test/engine.test.js
const assert = require("assert");
const E = require("../engine.js");
const ref = require("./ref.json");
let n = 0;
const near = (a, b, tol, msg) => { n++; assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)) || (Math.abs(b) < 1e-300 && Math.abs(a) < 1e-300), `${msg}: ${a} vs ${b}`); };
const rel = (a, b, tol, msg) => { n++; assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${msg}: ${a} vs ${b}`); };

// Φ, erfc, quantili
for (const [x, v] of ref.phi) rel(E.Phi(x), v, 1e-12, `Phi(${x})`);
for (const [x, v] of ref.erfc) rel(E.erfc(x), v, 1e-12, `erfc(${x})`);
for (const [p, v] of ref.zq) near(E.zQuantile(p), v, 1e-10, `zQuantile(${p})`);

// ripartizioni
for (const [k, d] of Object.entries(ref.cdf)) {
  const dist = E.makeDist(k, d.opts);
  for (const [x, v] of d.pts) near(dist.cdf(x), v, 1e-12, `cdf ${k}(${x})`);
}
// momenti e E|X-μ|³
for (const [k, m] of Object.entries(ref.moments)) {
  const d = E.makeDist(k.replace(/[0-9.]+$/, ""), m.opts);
  near(d.mean, m.mean, 1e-12, `mean ${k}`); near(d.sd, m.sd, 1e-7, `sd ${k}`); near(d.skew, m.skew, 1e-7, `skew ${k}`);
  rel(d.rho, m.rho, 1e-6, `rho ${k}`);
}
// KS e quantili
for (const t of ref.ks) {
  const cdf = t.name === "bern_vs_unif" ? E.uniform().cdf : E.Phi;
  near(E.ks(t.sample, cdf), t.stat, 1e-12, `KS ${t.name}`);
}
for (const [q, v] of ref.quantile.q) near(E.quantileSorted(Float64Array.from(ref.quantile.sorted), q), v, 1e-12, `quantile ${q}`);

// generatori: stesso seme ⇒ stessa sequenza; campioni coerenti con la propria ripartizione (KS sotto la soglia 1,95/√N, α=0,001)
{
  const a = E.mulberry32(7), b = E.mulberry32(7); for (let i = 0; i < 100; i++) { n++; assert.strictEqual(a(), b()); }
  for (const [k, o] of [["bern", { p: 0.1 }], ["unif", {}], ["exp", {}], ["bim", {}], ["par", { alpha: 2.5 }], ["cau", {}]]) {
    const d = E.makeDist(k, o), r = E.mulberry32(99), N = 20000, v = new Float64Array(N);
    for (let i = 0; i < N; i++) v[i] = d.sample(r);
    if (d.discrete) { const f = v.reduce((a, x) => a + x, 0) / N; n++; assert.ok(Math.abs(f - d.mean) < 4 * d.sd / Math.sqrt(N), "bernoulli"); continue; }   // ks() presuppone una ripartizione continua
    n++; assert.ok(E.ks(v, d.cdf) < 1.95 / Math.sqrt(N), `sampler ${k}: KS ${E.ks(v, d.cdf)}`);
  }
  const z = new Float64Array(20000), r = E.mulberry32(5); for (let i = 0; i < z.length; i++) z[i] = E.boxMuller(r);
  n++; assert.ok(E.ks(z, E.Phi) < 1.95 / Math.sqrt(z.length), "boxMuller");
  // momenti campionari vs teorici (distribuzioni con varianza finita): media entro 4 errori standard
  for (const [k, o] of [["bern", { p: 0.1 }], ["unif", {}], ["exp", {}], ["bim", {}], ["par", { alpha: 8 }]]) {
    const d = E.makeDist(k, o), rr = E.mulberry32(3), N = 200000; let s = 0; for (let i = 0; i < N; i++) s += d.sample(rr);
    n++; assert.ok(Math.abs(s / N - d.mean) < 4 * d.sd / Math.sqrt(N), `media campionaria ${k}`);
  }
}

// griglia
{ const g = E.logGrid(1, 1000); n++; assert.strictEqual(g[0], 1); assert.strictEqual(g[g.length - 1], 1000); for (let i = 1; i < g.length; i++) assert.ok(g[i] > g[i - 1]); }

// traiettorie: ultima media di ogni linea vicina al valore atteso, riproducibilità
{
  const d = E.exponential(), grid = E.logGrid(1, 10000), t1 = E.trajectories(d, 10000, 20, 11, grid), t2 = E.trajectories(d, 10000, 20, 11, grid);
  n++; assert.deepStrictEqual(Array.from(t1.mean), Array.from(t2.mean));
  for (const l of t1.lines) { n++; assert.ok(Math.abs(l[grid.length - 1] - 1) < 5 / 100, "traiettoria lontana da 1"); }   // 5σ/√n
}

// KS delle medie standardizzate: decresce con n per Esp(1); n=1 vs Φ coincide con KS del campione standardizzato
{
  const d = E.exponential(), grid = [1, 10, 100, 1000], r = E.ksVsN(d, grid, 4000, 21, "z");
  n++; assert.ok(r.ks[0] > r.ks[1] && r.ks[1] > r.ks[2], `KS non decrescente: ${r.ks}`);
  n++; assert.ok(r.ks[3] < 0.04, "KS a n=1000 troppo alto");
  // a n=1 la media standardizzata è (X-1)/1: confronto con il KS calcolato a mano sullo stesso flusso
  const rnd = E.mulberry32(21), z = new Float64Array(4000); for (let i = 0; i < 4000; i++) z[i] = d.sample(rnd) - 1;
  const g1 = E.standardizedMeans(d, [1], 4000, 21, "z").Z[0];
  near(E.ks(g1, E.Phi), E.ks(z, E.Phi), 1e-12, "KS n=1");
}
// Cauchy: la media di n osservazioni è ancora Cauchy ⇒ IQR costante (=2) e KS contro Φ non scende
{
  const d = E.cauchy(), grid = [1, 100, 10000], r = E.ksVsN(d, grid, 3000, 31, "t");
  for (const q of r.iqr) { n++; assert.ok(Math.abs(q - 2) < 0.2, `IQR Cauchy ${q}`); }
  n++; assert.ok(r.ks[2] > 1.95 / Math.sqrt(3000), `KS Cauchy ${r.ks[2]}`);
}
// Berry–Esseen: la distanza KS simulata sta sotto il limite (a n=100 per Esp(1), con rumore di campionamento 1,5/√reps)
{
  const d = E.exponential(), grid = [100], r = E.ksVsN(d, grid, 20000, 41, "z");
  n++; assert.ok(r.ks[0] < E.berryEsseen(d, 100), `BE ${r.ks[0]} vs ${E.berryEsseen(d, 100)}`);
}

// copertura: simulazione vs valore esatto binomiale (scipy), entro 4 errori standard
{
  const reps = 4000;
  for (const c of ref.coverage) {
    const d = E.bernoulli(c.p), hw = E.halfWidths(d, c.n, c.level), sim = E.coverage(d, c.n, reps, c.level, 1000 + c.n);
    for (const k of ["normal", "chebyshev", "hoeffding"]) {
      near(hw[k], c.res[k].hw, 1e-10, `ampiezza ${k} p=${c.p} n=${c.n}`);
      const se = Math.sqrt(Math.max(c.res[k].cov * (1 - c.res[k].cov), 1e-4) / reps);
      n++; assert.ok(Math.abs(sim[k].coverage - c.res[k].cov) <= 4 * se, `copertura ${k} p=${c.p} n=${c.n} liv=${c.level}: sim ${sim[k].coverage} vs esatta ${c.res[k].cov}`);
    }
  }
  const cu = E.coverage(E.exponential(), 30, 100, 0.95, 1); n++; assert.ok(Number.isNaN(cu.hoeffding.coverage), "Hoeffding senza supporto limitato");
}
console.log(`OK: ${n} controlli`);
