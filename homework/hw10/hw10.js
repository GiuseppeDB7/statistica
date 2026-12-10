/* Homework 10: processo di Poisson (Es. 1) e regressione parabolica con R² (Es. 2). Motore + interfaccia. */

/* ---------- Es. 1: processo di Poisson ---------- */
function mulberry32(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// m realizzazioni; per ognuna i primi K istanti di arrivo S_1 < ... < S_K, ottenuti sommando tempi di attesa esponenziali -ln(U)/lambda
function simulate(lambda, m, K, seed) {
  const rnd = mulberry32(seed), S = new Float64Array(m * K);
  for (let j = 0; j < m; j++) { let t = 0; for (let k = 0; k < K; k++) { t += -Math.log(1 - rnd()) / lambda; S[j * K + k] = t; } }
  return { S, m, K, lambda };
}
const arrivalCol = (sim, k) => Array.from({ length: sim.m }, (_, j) => sim.S[j * sim.K + k - 1]);            // S_k di ogni realizzazione
const interarrivals = (sim) => { const out = []; for (let j = 0; j < sim.m; j++) for (let k = 0; k < sim.K; k++) out.push(sim.S[j * sim.K + k] - (k ? sim.S[j * sim.K + k - 1] : 0)); return out; };
function countAt(sim, t) { const out = []; for (let j = 0; j < sim.m; j++) { let c = 0; while (c < sim.K && sim.S[j * sim.K + c] <= t) c++; out.push(c); } return out; }
const expCdf = (t, l) => (t <= 0 ? 0 : 1 - Math.exp(-l * t));
function erlangCdf(t, k, l) {                            // P(S_k <= t) = P(N(t) >= k) = 1 - sum_{j<k} e^{-lt} (lt)^j / j!
  if (t <= 0) return 0; let term = Math.exp(-l * t), s = term;
  for (let j = 1; j < k; j++) { term *= (l * t) / j; s += term; }
  return Math.max(0, 1 - s);
}
const erlangPdf = (t, k, l) => (t <= 0 ? 0 : Math.exp(k * Math.log(l) + (k - 1) * Math.log(t) - l * t - lgamma(k)));
function lgamma(z) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = z, t = z + 5.5; t -= (z + 0.5) * Math.log(t); let s = 1.000000000190015;
  for (const q of c) s += q / ++y;
  return -t + Math.log(2.5066282746310005 * s / z);
}
const poissonPmf = (n, mu) => Math.exp(n * Math.log(mu) - mu - lgamma(n + 1));
function ks(sample, cdf) {                               // distanza di Kolmogorov-Smirnov tra campione e ripartizione teorica
  const v = [...sample].sort((a, b) => a - b), n = v.length; let d = 0;
  for (let i = 0; i < n; i++) { const F = cdf(v[i]); d = Math.max(d, F - i / n, (i + 1) / n - F); }
  return d;
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const variance = (a) => { const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1); };

/* ---------- Es. 2: regressione parabolica ---------- */
function solve3(A, b) {                                  // eliminazione di Gauss con pivot parziale
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = i + 1; r < n; r++) { const f = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]; }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let c = i + 1; c < n; c++) s -= M[i][c] * x[c]; x[i] = s / M[i][i]; }
  return x;
}
function fits(xs, ys) {
  const n = xs.length, mx = mean(xs), my = mean(ys), cx = xs.map((x) => x - mx);        // si centra x per la stabilità numerica
  const sums = (p) => cx.reduce((s, x) => s + x ** p, 0), sy = (p) => cx.reduce((s, x, i) => s + x ** p * ys[i], 0);
  const A = [[n, sums(1), sums(2)], [sums(1), sums(2), sums(3)], [sums(2), sums(3), sums(4)]];
  const [c0, c1, c2] = solve3(A, [sy(0), sy(1), sy(2)]);                                  // y = c0 + c1 (x-mx) + c2 (x-mx)^2
  const c = c2, b = c1 - 2 * c2 * mx, a = c0 - c1 * mx + c2 * mx * mx;                     // ritorno alle coordinate originali: y = a + b x + c x^2
  let sxx = 0, syy = 0, sxy = 0; for (let i = 0; i < n; i++) { sxx += cx[i] ** 2; syy += (ys[i] - my) ** 2; sxy += cx[i] * (ys[i] - my); }
  const bl = sxy / sxx, al = my - bl * mx;
  const yhat = xs.map((x) => a + b * x + c * x * x), yl = xs.map((x) => al + bl * x);
  const sse = (h) => ys.reduce((s, y, i) => s + (y - h[i]) ** 2, 0), sseP = sse(yhat), sseL = sse(yl);
  const r = sxy / Math.sqrt(sxx * syy), corrYhat = (() => { const mh = mean(yhat); let u = 0, v = 0, w = 0; for (let i = 0; i < n; i++) { u += (yhat[i] - mh) * (ys[i] - my); v += (yhat[i] - mh) ** 2; w += (ys[i] - my) ** 2; } return u / Math.sqrt(v * w); })();
  const r2P = 1 - sseP / syy, r2L = 1 - sseL / syy;
  return { n, a, b, c, al, bl, r, r2L, r2P, dR2: r2P - r2L, adjL: 1 - (1 - r2L) * (n - 1) / (n - 2), adjP: 1 - (1 - r2P) * (n - 1) / (n - 3), corr2Yhat: corrYhat ** 2, sseP, sseL, syy };
}
const X123 = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5];
function genSeed(n, seed, fn) { const r = mulberry32(seed), x = [], y = []; const g = () => { let u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }; for (let i = 0; i < n; i++) { const [a, b] = fn(r, g); x.push(a); y.push(b); } return [x, y]; }
const DATASETS = {
  an2: { name: "Anscombe II", note: "Dati di Anscombe (1973): relazione a parabola. La retta dà R² = 0,667, la parabola quasi 1.", d: [X123, [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74]] },
  an1: { name: "Anscombe I", note: "Dati di Anscombe (1973): relazione lineare. La parabola aggiunge poco (ΔR² ≈ 0,02, c piccolo).", d: [X123, [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]] },
  load: { name: "Sintetico: carico e tempo di risposta", note: "Dati sintetici (seme fisso): tempo = 20 + 2·carico + 0,05·carico² + rumore (la latenza cresce più che linearmente).",
    d: genSeed(50, 3, (r, g) => { const x = 10 + 50 * r(); return [x, 20 + 2 * x + 0.05 * x * x + 8 * g()]; }) },
  sq: { name: "Sintetico: y = x² (r = 0, R² = 1)", note: "y è esattamente x² con x simmetrica: la retta non spiega nulla (r = 0), la parabola tutto.", d: (() => { const x = Array.from({ length: 41 }, (_, i) => -2 + i * 0.1); return [x, x.map((v) => v * v)]; })() },
  conc: { name: "Sintetico: concava (troppo carico)", note: "Dati sintetici: throughput che cresce poi satura e scende, c < 0.", d: genSeed(40, 8, (r, g) => { const x = 1 + 9 * r(); return [x, 5 + 12 * x - 1.0 * x * x + 2 * g()]; }) },
};
const parse = (t) => { const x = [], y = []; for (const l of t.split(/\r?\n/)) { const p = l.split(/[,;\t ]+/).map(Number); if (p.length >= 2 && isFinite(p[0]) && isFinite(p[1]) && l.trim()) { x.push(p[0]); y.push(p[1]); } } return [x, y]; };

/* ---------- Interfaccia ---------- */
if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id), C = Plots.COL, f = (v, d = 3) => (Math.abs(v) < 1e-12 ? 0 : v).toFixed(d).replace(".", ",");
  let sim = null;

  const run1 = () => {
    const l = +$("lam").value, m = +$("m").value, k = +$("k").value, seed = +$("seed").value || 1;
    $("lam-v").textContent = f(l, 1); $("m-v").textContent = m; $("k-v").textContent = k;
    sim = simulate(l, m, 30, seed);
    const T = interarrivals(sim), Sk = arrivalCol(sim, k);
    const N = T.length;
    Plots.hist($("h-ia"), { values: T, density: (t) => (t < 0 ? 0 : l * Math.exp(-l * t)), note: `interarrivi (${N}) vs Exp(${f(l, 1)})` });
    Plots.hist($("h-ar"), { values: Sk, density: (t) => erlangPdf(t, k, l), note: `S_${k} (${m}) vs Gamma(${k}; ${f(l, 1)})` });
    const t0 = 5, cnt = countAt(sim, t0), mu = l * t0;
    Plots.hist($("h-n"), { values: cnt, density: (x) => (x < 0 ? 0 : Math.exp(x * Math.log(mu) - mu - lgamma(x + 1))), note: `N(${t0}) vs Poisson(${f(mu, 1)})` });
    const grid = Array.from({ length: 200 }, (_, i) => (i * 12) / 199), s0 = Array.from(sim.S.subarray(0, 30));
    Plots.curves($("c-path"), { xs: grid, ymin: 0, ymax: Math.max(8, l * 12 * 1.3), xTitle: "tempo t (una realizzazione e media teorica λt)", series: [
      { name: "N(t) della prima realizzazione", ys: grid.map((t) => s0.filter((s) => s <= t).length), color: C.green, width: 1.8 }, { name: "media λt", ys: grid.map((t) => l * t), color: C.amber, dash: true }] });
    const dT = ks(T, (t) => expCdf(t, l)), dS = ks(Sk, (t) => erlangCdf(t, k, l)), noise = (n) => 1.358 / Math.sqrt(n);
    $("ia-out").innerHTML = `<table class="res-table"><thead><tr><th></th><th>media osservata</th><th>teorica</th><th>varianza osservata</th><th>teorica</th><th>distanza KS</th><th>soglia 5%</th></tr></thead><tbody>
      <tr><td>interarrivi ~ Exp(λ)</td><td>${f(mean(T), 4)}</td><td>${f(1 / l, 4)}</td><td>${f(variance(T), 4)}</td><td>${f(1 / (l * l), 4)}</td><td>${f(dT, 4)}</td><td>${f(noise(N), 4)}</td></tr>
      <tr><td>S_${k} ~ Gamma(${k}, λ)</td><td>${f(mean(Sk), 4)}</td><td>${f(k / l, 4)}</td><td>${f(variance(Sk), 4)}</td><td>${f(k / (l * l), 4)}</td><td>${f(dS, 4)}</td><td>${f(noise(m), 4)}</td></tr>
      <tr><td>N(${t0}) ~ Poisson(λ·${t0})</td><td>${f(mean(cnt), 4)}</td><td>${f(mu, 4)}</td><td>${f(variance(cnt), 4)}</td><td>${f(mu, 4)}</td><td>—</td><td>—</td></tr></tbody></table>
      <p class="legend-note">Distanza KS sotto la soglia: i dati sono compatibili con la distribuzione teorica. Per N(t) media e varianza coincidono (proprietà della Poisson).</p>`;
  };
  ["lam", "m", "k", "seed"].forEach((id) => $(id).addEventListener("input", () => { clearTimeout(run1.t); run1.t = setTimeout(run1, 150); }));

  /* Es. 2 */
  let cur = DATASETS.an2, data = cur.d;
  function draw(F, xs, ys) {
    const cv = $("cv"), dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr; const c = cv.getContext("2d"); c.scale(dpr, dpr);
    const st = getComputedStyle(document.documentElement), soft = st.getPropertyValue("--text-soft").trim() || "#8a9a8a", grid = st.getPropertyValue("--border").trim() || "#1c2a1c";
    const pad = (a, b) => { const d = (b - a) || 1; return [a - d * 0.08, b + d * 0.08]; };
    const [x0, x1] = pad(Math.min(...xs), Math.max(...xs)), [y0, y1] = pad(Math.min(...ys), Math.max(...ys));
    const L = 46, T = 10, W = w - L - 14, H = h - T - 30, X = (v) => L + ((v - x0) / (x1 - x0)) * W, Y = (v) => T + H - ((v - y0) / (y1 - y0)) * H;
    c.font = '11px "JetBrains Mono", monospace'; c.fillStyle = soft; c.strokeStyle = grid; c.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const xv = x0 + ((x1 - x0) * i) / 5, yv = y0 + ((y1 - y0) * i) / 5;
      c.beginPath(); c.moveTo(X(xv), T); c.lineTo(X(xv), T + H); c.moveTo(L, Y(yv)); c.lineTo(L + W, Y(yv)); c.stroke();
      c.textAlign = "center"; c.fillText(xv.toFixed(1), X(xv), h - 12); c.textAlign = "right"; c.fillText(yv.toFixed(1), L - 5, Y(yv) + 4);
    }
    c.save(); c.beginPath(); c.rect(L, T, W, H); c.clip();
    const curve = (fn, color, dash) => { c.strokeStyle = color; c.lineWidth = 2; c.setLineDash(dash ? [6, 4] : []); c.beginPath(); for (let i = 0; i <= 160; i++) { const x = x0 + ((x1 - x0) * i) / 160; i ? c.lineTo(X(x), Y(fn(x))) : c.moveTo(X(x), Y(fn(x))); } c.stroke(); c.setLineDash([]); };
    curve((x) => F.al + F.bl * x, "#ffcc66", true); curve((x) => F.a + F.b * x + F.c * x * x, "#00ff41");
    c.fillStyle = "#6ee7ff"; xs.forEach((v, i) => { c.beginPath(); c.arc(X(v), Y(ys[i]), 3.2, 0, 7); c.fill(); }); c.restore();
  }
  const run2 = () => {
    const [xs, ys] = data;
    if (xs.length < 4 || new Set(xs).size < 3) { $("out").innerHTML = "<p>Servono almeno 4 punti con almeno 3 valori di x distinti.</p>"; return; }
    const F = fits(xs, ys);
    draw(F, xs, ys);
    const sg = (v) => (v >= 0 ? "+" : "−") + " " + f(Math.abs(v), 4);
    $("out").innerHTML = `<p class="legend-note">${cur.note || ""}</p>
      <p><span style="color:#00ff41">━</span> <b>parabola:</b> y = ${f(F.a, 4)} ${sg(F.b)}·x ${sg(F.c)}·x² <br><span style="color:#ffcc66">╍</span> <b>retta:</b> y = ${f(F.al, 4)} ${sg(F.bl)}·x</p>
      <table class="res-table"><tbody>
        <tr><td>r (Pearson tra x e y)</td><td>${f(F.r, 5)}</td><td>r²</td><td>${f(F.r * F.r, 5)}</td></tr>
        <tr><td>R² della retta</td><td>${f(F.r2L, 5)}</td><td>R² della parabola</td><td><b>${f(F.r2P, 5)}</b></td></tr>
        <tr><td>incremento ΔR²</td><td>${f(F.dR2, 5)}</td><td>corr(y, ŷ)² (parabola)</td><td>${f(F.corr2Yhat, 5)}</td></tr>
        <tr><td>R² corretto, retta</td><td>${f(F.adjL, 5)}</td><td>R² corretto, parabola</td><td>${f(F.adjP, 5)}</td></tr></tbody></table>
      <div class="panel"><b>Controlli:</b> R² retta − r² = ${(F.r2L - F.r * F.r).toExponential(1)} (nel caso lineare coincidono sempre). R² parabola − corr(y,ŷ)² = ${(F.r2P - F.corr2Yhat).toExponential(1)} (coincidono sempre).<br>
      ${Math.abs(F.c) < 1e-3 * (Math.abs(F.b) + 1e-9) || F.dR2 < 1e-3 ? "Qui il termine quadratico spiega quasi nulla: R² della parabola ≈ r² (e c ≈ 0)." : `Qui R² parabola (${f(F.r2P, 4)}) ≠ r² (${f(F.r * F.r, 4)}): il termine quadratico spiega un ulteriore ${f(100 * F.dR2, 1)}% della varianza di y.`}</div>`;
  };
  const setDs = (k) => { cur = DATASETS[k]; data = cur.d; $("raw").value = data[0].slice(0, 40).map((x, i) => `${x.toFixed(3)},${data[1][i].toFixed(3)}`).join("\n"); run2(); };
  $("ds").addEventListener("input", () => setDs($("ds").value));
  $("use-raw").onclick = () => { data = parse($("raw").value); cur = { note: "Dati inseriti dall'utente." }; run2(); };
  window.addEventListener("resize", run2);
  window.addEventListener("load", () => { run1(); setDs("an2"); });
}
if (typeof module !== "undefined") module.exports = { simulate, arrivalCol, interarrivals, erlangCdf, erlangPdf, ks, expCdf, fits, DATASETS, countAt, poissonPmf, mean, variance };
