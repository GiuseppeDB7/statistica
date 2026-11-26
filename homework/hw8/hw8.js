/* Homework 8: modi di convergenza e ruolo di √n (parte 1); probabilità condizionata e inferenza bayesiana (parte 2). */
function mulberry32(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(rnd) { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }

/* ---------- Parte 1 ---------- */
// Sequenza "macchina da scrivere": X_n è l'indicatore di un intervallo di ampiezza 1/k che scorre su [0,1].
// P(X_n = 1) = 1/k -> 0 (convergenza in probabilità a 0), ma per ogni u fissato X_n(u) = 1 una volta per blocco: niente convergenza quasi certa.
function typewriter(u, N) {
  const out = []; let k = 1, j = 0;
  for (let n = 0; n < N; n++) { out.push(u >= j / k && u < (j + 1) / k ? 1 : 0); if (++j === k) { k++; j = 0; } }
  return out;
}
// Deviazione standard della media campionaria per tre schemi di dipendenza tra le X_i (varianza 1):
// indipendenti; AR(1) con correlazione rho; shock comune (X_i = Z + rumore, correlazione c tra tutte le coppie)
function meanSd(kind, n, m, rho, seed) {
  const rnd = mulberry32(seed), means = new Float64Array(m);
  for (let j = 0; j < m; j++) {
    let s = 0, x = gauss(rnd); const z = gauss(rnd);
    for (let i = 0; i < n; i++) {
      if (kind === "iid") x = gauss(rnd);
      else if (kind === "ar") { if (i) x = rho * x + Math.sqrt(1 - rho * rho) * gauss(rnd); }
      else x = Math.sqrt(rho) * z + Math.sqrt(1 - rho) * gauss(rnd);
      s += x;
    }
    means[j] = s / n;
  }
  let a = 0; for (const v of means) a += v * v;
  return Math.sqrt(a / m);
}
const theorySd = (kind, n, rho) => kind === "iid" ? 1 / Math.sqrt(n)
  : kind === "ar" ? Math.sqrt((1 + rho) / (1 - rho) / n - 2 * rho * (1 - rho ** n) / ((1 - rho) ** 2 * n * n))
  : Math.sqrt(rho + (1 - rho) / n);

/* ---------- Parte 2 ---------- */
function lbeta(a, b) { return lgamma(a) + lgamma(b) - lgamma(a + b); }
function lgamma(z) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = z, t = z + 5.5; t -= (z + 0.5) * Math.log(t); let s = 1.000000000190015;
  for (const k of c) s += k / ++y;
  return -t + Math.log(2.5066282746310005 * s / z);
}
const betaPdf = (x, a, b) => (x <= 0 || x >= 1 ? 0 : Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - lbeta(a, b)));
// intervallo di credibilità al 95% integrando la densità su una griglia fine
function betaInterval(a, b) {
  const G = 4000, cdf = [0]; let s = 0;
  for (let i = 1; i <= G; i++) { s += betaPdf((i - 0.5) / G, a, b) / G; cdf.push(s); }
  const q = (p) => { const i = cdf.findIndex((v) => v >= p * s); return i / G; };
  return [q(0.025), q(0.975)];
}
// teorema di Bayes con un allarme: P(attacco | allarme)
const bayesAlarm = (prev, sens, fpr) => (sens * prev) / (sens * prev + fpr * (1 - prev));

if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id), C = Plots.COL;
  const f = (x, d = 3) => x.toFixed(d).replace(".", ",");

  // macchina da scrivere
  const runTw = () => {
    const u = +$("tw-u").value, N = 120; $("tw-u-v").textContent = f(u, 2);
    const xs = Array.from({ length: N }, (_, i) => i + 1), path = typewriter(u, N);
    const pr = []; { let k = 1, j = 0; for (let n = 0; n < N; n++) { pr.push(1 / k); if (++j === k) { k++; j = 0; } } }
    Plots.curves($("c-tw"), { xs, ymin: -0.05, ymax: 1.1, xTitle: "n", series: [
      { name: "X_n(u) per un u fissato", ys: path, color: C.green, markers: true, width: 1 },
      { name: "P(X_n = 1)", ys: pr, color: C.amber, dash: true }] });
  };
  $("tw-u").addEventListener("input", runTw);

  // radice di n e dipendenza
  const NS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  const runSq = () => {
    const rho = +$("rho").value; $("rho-v").textContent = f(rho, 2);
    const series = [["iid", "indipendenti", C.green], ["ar", "AR(1), correlazione tra vicini ρ", C.amber], ["common", "shock comune, correlazione ρ tra tutte", C.pink]];
    const out = [];
    for (const [k, name, color] of series) {
      out.push({ name: name + " (simulata)", ys: NS.map((n) => meanSd(k, n, 1500, rho, 3)), color, markers: true });
      out.push({ name: "teoria", ys: NS.map((n) => theorySd(k, n, rho)), color, dash: true, width: 1 });
    }
    Plots.curves($("c-sq"), { xs: NS, xLog: true, yLog: true, ymin: 0.02, ymax: 1.5, xTitle: "n", series: out });
    $("sq-note").textContent = `Con n = 1000: indipendenti ${f(theorySd("iid", 1000, rho))} · AR(1) ${f(theorySd("ar", 1000, rho))} · shock comune ${f(theorySd("common", 1000, rho))} (non scende sotto √ρ = ${f(Math.sqrt(rho))}).`;
  };
  $("rho").addEventListener("input", runSq);

  // Bayes con allarme
  const runAl = () => {
    const prev = 10 ** +$("prev").value, sens = +$("sens").value, fpr = +$("fpr").value;
    const post = bayesAlarm(prev, sens, fpr);
    $("prev-v").textContent = (100 * prev).toPrecision(2).replace(".", ",") + "%"; $("sens-v").textContent = f(sens, 2); $("fpr-v").textContent = f(fpr, 3);
    const N = 100000, att = prev * N;
    $("al-out").innerHTML = `Su ${N.toLocaleString("it")} connessioni: ${Math.round(att).toLocaleString("it")} attacchi, di cui ${Math.round(att * sens).toLocaleString("it")} segnalati; ${Math.round((N - att) * fpr).toLocaleString("it")} falsi allarmi.<br><b>P(attacco | allarme) = ${f(100 * post, 1)}%</b> (prior ${f(100 * prev, 2)}%).`;
  };
  ["prev", "sens", "fpr"].forEach((id) => $(id).addEventListener("input", runAl));

  // Beta-binomiale
  const PRIORS = { unif: [1, 1, "uniforme Beta(1,1)"], info: [2, 18, "informativa Beta(2,18): media 10%"], wrong: [30, 10, "sbagliata e sicura Beta(30,10): media 75%"] };
  const runBb = () => {
    const [a, b] = PRIORS[$("prior").value], n = +$("bn").value, k = Math.round(n * +$("bk").value);
    $("bn-v").textContent = n; $("bk-v").textContent = `${k} su ${n}`;
    const G = 300, xs = Array.from({ length: G - 1 }, (_, i) => (i + 1) / G);
    const pa = a + k, pb = b + n - k, like = xs.map((x) => betaPdf(x, k + 1, n - k + 1));
    const prior = xs.map((x) => betaPdf(x, a, b)), post = xs.map((x) => betaPdf(x, pa, pb));
    const ymax = Math.min(60, Math.max(...prior, ...post, ...like) * 1.1);
    Plots.curves($("c-bb"), { xs, ymin: 0, ymax, xTitle: "θ = probabilità che un sistema sia compromesso", series: [
      { name: "prior", ys: prior, color: C.amber, dash: true }, { name: "verosimiglianza (normalizzata)", ys: like, color: C.cyan, width: 1.2 }, { name: "posterior", ys: post, color: C.green, width: 2.4 }] });
    const [lo, hi] = betaInterval(pa, pb), mle = n ? k / n : NaN, pm = pa / (pa + pb), w = (a + b) / (a + b + n);
    $("bb-out").innerHTML = `Posterior Beta(${pa}, ${pb}) · media <b>${f(pm)}</b> · intervallo di credibilità 95% [${f(lo)}; ${f(hi)}] · stima frequentista k/n = ${n ? f(mle) : "—"}.<br>La media a posteriori è una media pesata: ${f(1 - w, 2)} × dati + ${f(w, 2)} × prior (peso del prior = (a+b)/(a+b+n)).`;
  };
  ["prior", "bn", "bk"].forEach((id) => $(id).addEventListener("input", runBb));

  window.addEventListener("load", () => { runTw(); runSq(); runAl(); runBb(); });
}
if (typeof module !== "undefined") module.exports = { typewriter, meanSd, theorySd, betaPdf, betaInterval, bayesAlarm };
