/* Interfaccia del laboratorio della tesina: cinque pannelli sopra il motore engine.js e i grafici di homework/hw4/plots.js. */
(() => {
  "use strict";
  const E = LabEngine, $ = (id) => document.getElementById(id);
  const KEYS = ["bern", "unif", "exp", "bim", "par"];
  const LOWER = { bern: 0, unif: 0, exp: 0, bim: 0, par: 1 };
  const PAL = [Plots.COL.green, Plots.COL.amber, Plots.COL.pink, Plots.COL.cyan, Plots.COL.violet];

  /* ---------- Parametri e formattazione ---------- */
  const seed = () => Math.max(0, Math.floor(+$("seed").value || 0));
  const params = () => ({ p: +$("p").value, alpha: +$("alpha").value });
  const dist = (k) => E.makeDist(k, params());
  function f(x, d = 4) {
    if (x === Infinity) return "∞"; if (x === -Infinity) return "−∞"; if (!Number.isFinite(x)) return "non esiste";
    const s = x.toFixed(d); return (s === "-0" || /^-0\.0*$/.test(s) ? s.slice(1) : s).replace("-", "−").replace(".", ",");
  }
  const pct = (x, d = 1) => (Number.isFinite(x) ? f(100 * x, d) + "%" : "—");
  const table = (head, rows) => `<table class="res-table"><thead><tr>${head.map((h, i) => `<th${i ? "" : ' class="l"'}>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td class="${i ? "num" : "l"}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const note = (t) => `<p class="legend-note">${t}</p>`;
  const latex = () => { if (window.renderMathInElement) renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }] }); };
  function fillSelect(sel, keys, extra = {}) {
    const cur = sel.value; sel.innerHTML = keys.map((k) => `<option value="${k}">${dist(k).name}</option>`).join("");
    if (keys.includes(cur)) sel.value = cur; else if (extra.def) sel.value = extra.def;
  }
  const debounce = (fn, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };
  const infoSd = "σ infinita: il CLT standard non si applica (vedi pannello 4)";

  /* ---------- Parametri comuni: tabella delle distribuzioni ---------- */
  function renderDists() {
    $("p-v").textContent = f(params().p, 2); $("alpha-v").textContent = f(params().alpha, 1);
    const rows = [...KEYS, "cau"].map((k) => { const d = dist(k); return [d.name, f(d.mean), f(d.sd), f(d.skew), f(d.rho), d.range ? `[${d.range[0]}, ${d.range[1]}]` : "illimitato"]; });
    $("dist-table").innerHTML = table(["distribuzione", "μ", "σ", "asimmetria", "ρ = E|X−μ|³", "supporto"], rows);
  }

  /* ---------- Pannello 1: traiettorie ---------- */
  function panel1() {
    const d = dist($("d1").value), nMax = +$("n1").value, m = +$("m1").value; $("m1-v").textContent = m;
    const grid = E.logGrid(1, nMax, 12), { lines, mean } = E.trajectories(d, nMax, m, seed(), grid);
    const finite = Number.isFinite(d.sd), lower = LOWER[d.key], upper = d.range ? d.range[1] : Infinity;
    let lo, hi;
    if (finite) { lo = Math.max(lower, d.mean - 2.5 * d.sd); hi = Math.min(upper, d.mean + 2.5 * d.sd); }
    else { const all = lines.flatMap((l) => Array.from(l)).sort((a, b) => a - b); lo = lower; hi = Math.max(d.mean * 1.2, E.quantileSorted(Float64Array.from(all), 0.95)); }
    Plots.paths($("c1"), { xs: grid, lines, mean, expected: grid.map(() => d.mean), bands: { lo: grid.map((n) => d.mean - d.sd / Math.sqrt(n)), hi: grid.map((n) => d.mean + d.sd / Math.sqrt(n)) },
      noBand: !finite, bandName: "μ ± σ/√n", linesName: "traiettorie", meanName: "media delle traiettorie", yRange: [lo, hi], xTitle: "n (scala logaritmica)" });
    const last = grid.length - 1, u = d.sd / Math.sqrt(nMax), vals = lines.map((l) => l[last]);
    const inside = finite ? vals.filter((v) => Math.abs(v - d.mean) <= u).length / m : NaN;
    const maxDev = finite ? Math.max(...vals.map((v) => Math.abs(v - d.mean))) / u : NaN;
    $("o1").innerHTML = table(["$n$", "valore atteso μ", "media di tutte le traiettorie", "σ/√n", "traiettorie entro μ ± σ/√n", "massimo |X̄ₙ−μ| in unità di σ/√n"],
      [[nMax, f(d.mean), f(mean[last]), finite ? f(u) : "—", finite ? `${pct(inside)} (${vals.filter((v) => Math.abs(v - d.mean) <= u).length}/${m})` : "—", finite ? f(maxDev, 2) : "—"]])
      + note(finite ? "Per $n$ grande il CLT prevede circa il 68,3% delle traiettorie dentro ±σ/√n (con poche traiettorie la frazione osservata fluttua)." : "Con σ infinita la LLN vale ancora (se μ è finita) ma la fascia σ/√n non descrive la dispersione.");
  }

  /* ---------- Pannello 2: istogramma delle medie standardizzate ---------- */
  const N2 = [1, 2, 3, 5, 10, 20, 30, 50, 100, 200, 500, 1000];
  function panel2() {
    const d = dist($("d2").value), n = N2[+$("n2").value], reps = +$("r2").value; $("n2-v").textContent = n;
    if (!Number.isFinite(d.sd)) { $("o2").innerHTML = note(infoSd); return; }
    const Z = E.standardizedMeans(d, [n], reps, seed(), "z").Z[0], k = E.ks(Z, E.Phi);
    let s = 0, s2 = 0, s3 = 0; for (const z of Z) s += z; s /= reps; for (const z of Z) { s2 += (z - s) ** 2; s3 += (z - s) ** 3; }
    const sd = Math.sqrt(s2 / reps), sk = s3 / reps / sd ** 3, be = Number.isFinite(d.rho) ? E.berryEsseen(d, n) : NaN;
    Plots.hist($("c2"), { values: Z, density: E.phi, note: `${d.name} · n=${n} · KS=${f(k, 4)}` });
    $("o2").innerHTML = table(["$n$", "media di $Z_n$", "dev. standard di $Z_n$", "asimmetria di $Z_n$", "asimmetria teorica $\\gamma/\\sqrt n$", "distanza KS da Φ", "limite di Berry–Esseen"],
      [[n, f(s), f(sd), f(sk), f(d.skew / Math.sqrt(n)), f(k), Number.isFinite(be) ? f(be) : "—"]])
      + note(`Valori attesi: media 0, deviazione standard 1. Rumore di campionamento sulla distanza KS: circa ${f(0.87 / Math.sqrt(reps), 3)} (${reps} repliche).`);
  }

  /* ---------- Pannello 3: velocità di convergenza ---------- */
  function slope(grid, ks, floor) {
    const pts = grid.map((n, i) => [Math.log10(n), Math.log10(ks[i])]).filter((_, i) => grid[i] >= 10 && ks[i] > 2 * floor && ks[i] > 0);
    if (pts.length < 3) return NaN;
    const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    return pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  }
  function panel3() {
    const keys = KEYS.filter((k) => $("s3-" + k)?.checked), nMax = +$("n3").value, reps = +$("r3").value, grid = E.logGrid(1, nMax, 8), floor = 0.87 / Math.sqrt(reps);
    const series = [], rows = [], skipped = [];
    keys.forEach((k, i) => {
      const d = dist(k); if (!Number.isFinite(d.sd)) { skipped.push(d.name); return; }
      const { ks } = E.ksVsN(d, grid, reps, seed(), "z");
      series.push({ name: d.name, ys: ks, color: PAL[KEYS.indexOf(k)], markers: true });
      const sl = slope(grid, ks, floor);
      rows.push([d.name, f(d.skew, 3), f(ks[0]), f(ks[ks.length - 1]), (Number.isFinite(sl) ? f(sl, 2) : "—"), Number.isFinite(d.rho) ? f(E.berryEsseen(d, nMax)) : "—"]);
    });
    const be = dist($("be3").value);
    const hl = [{ y: floor, name: "rumore di campionamento", color: "#8a8a8a" }];
    if (Number.isFinite(be.rho)) series.push({ name: `Berry–Esseen, ${be.name}`, ys: grid.map((n) => E.berryEsseen(be, n)), color: "#e6e6e6", dash: true, width: 1.4 });
    $("st3").textContent = skipped.length ? `esclusa (σ infinita): ${skipped.join(", ")}` : "";
    if (!series.length) { $("o3").innerHTML = note("Selezionare almeno una distribuzione con varianza finita."); const c = $("c3"); c.getContext("2d").clearRect(0, 0, c.width, c.height); return; }
    Plots.curves($("c3"), { xs: grid, series, xLog: true, yLog: true, ymin: 1e-3, ymax: 1, xTitle: "n", hlines: hl });
    $("o3").innerHTML = table(["distribuzione", "asimmetria", "KS a $n=1$", `KS a $n=${nMax}$`, "pendenza log-log stimata", `limite Berry–Esseen a $n=${nMax}$`], rows)
      + note(`Pendenza stimata sui punti con $n\\ge10$ e KS oltre il doppio del pavimento di rumore (≈${f(floor, 4)}); «—» se i punti sono meno di 3. Per $n=1$ la distanza è tra la legge standardizzata di $X$ e Φ.`);
  }

  /* ---------- Pannello 4: «Rompi il CLT» ---------- */
  function panel4() {
    const heavy = $("d4").value === "cau" ? E.cauchy() : E.pareto(+$("a4").value); $("a4-v").textContent = f(+$("a4").value, 1);
    const nMax = +$("n4").value, reps = +$("r4").value;
    const grid = [...new Set([2, 3, 5, ...E.logGrid(10, nMax, 8)])].filter((n) => n <= nMax).sort((a, b) => a - b), floor = 0.87 / Math.sqrt(reps);
    const entries = [[heavy, Plots.COL.pink], [E.exponential(), Plots.COL.green], [E.uniform(), Plots.COL.cyan]], res = entries.map(([d]) => E.ksVsN(d, grid, reps, seed(), "t"));
    Plots.curves($("c4"), { xs: grid, series: entries.map(([d, c], i) => ({ name: d.name, ys: res[i].ks, color: c, markers: true })), xLog: true, yLog: true, ymin: 1e-3, ymax: 1, xTitle: "n (statistica studentizzata)",
      hlines: [{ y: floor, name: "rumore di campionamento", color: "#8a8a8a" }] });
    const rows = [10, 100, 1000, 10000].filter((n) => grid.includes(n)).map((n) => { const g = grid.indexOf(n), a = res[0].iqr[g], b = res[1].iqr[g]; return [n, f(res[0].ks[g]), f(a), f(a * Math.sqrt(n), 3), f(res[1].ks[g]), f(b), f(b * Math.sqrt(n), 3)]; });
    $("o4").innerHTML = table(["$n$", `KS ${heavy.name}`, `IQR(X̄ₙ) ${heavy.name}`, "IQR·√n", "KS Esponenziale", "IQR(X̄ₙ) Esponenziale", "IQR·√n"], rows)
      + note(`Rumore di campionamento sulla distanza KS: circa ${f(floor, 4)}. Per la Cauchy $\\bar X_n$ ha la stessa legge di $X_1$ per ogni $n$ (IQR teorico 2): la media non migliora aumentando i dati.`);
  }

  /* ---------- Pannello 5: copertura ---------- */
  const N5 = [5, 10, 20, 30, 50, 100, 200, 500];
  function panel5() {
    const d = dist($("d5").value), level = +$("l5").value, reps = +$("r5").value;
    if (!Number.isFinite(d.sd)) { $("o5").innerHTML = note(infoSd); return; }
    const res = N5.map((n) => E.coverage(d, n, reps, level, seed())), names = { normal: "normale", chebyshev: "Chebyshev", hoeffding: "Hoeffding" };
    const ks = ["normal", "chebyshev", ...(d.range ? ["hoeffding"] : [])], cols = { normal: Plots.COL.green, chebyshev: Plots.COL.amber, hoeffding: Plots.COL.cyan };
    const all = ks.flatMap((k) => res.map((r) => r[k].coverage)), ymin = Math.max(0, Math.floor((Math.min(...all, level) - 0.02) * 20) / 20);
    Plots.curves($("c5"), { xs: N5, series: ks.map((k) => ({ name: names[k], ys: res.map((r) => r[k].coverage), color: cols[k], markers: true })), xLog: true, ymin, ymax: 1.01, xTitle: "n",
      hlines: [{ y: level, name: `livello nominale ${f(100 * level, 0)}%`, color: "#e6e6e6" }] });
    $("o5").innerHTML = table(["$n$", ...ks.flatMap((k) => [`${names[k]}: copertura`, "semi-ampiezza"])], N5.map((n, i) => [n, ...ks.flatMap((k) => [pct(res[i][k].coverage), f(res[i][k].halfWidth)])]))
      + note(`Errore standard della copertura stimata: al massimo ${f(0.5 / Math.sqrt(reps), 4)} (${reps} ripetizioni). ${d.range ? "" : "Hoeffding non si applica: supporto illimitato."} Intervalli a σ nota.`);
  }

  /* ---------- Avvio e collegamento dei controlli ---------- */
  function build() {
    for (const id of ["d1", "d2", "d5"]) fillSelect($(id), id === "d1" ? KEYS : KEYS, { def: id === "d1" ? "exp" : "exp" });
    $("be3").innerHTML = KEYS.map((k) => `<option value="${k}">${dist(k).name}</option>`).join(""); $("be3").value = "exp";
    $("s3").innerHTML = `<span class="lbl" style="color:var(--text-soft)">distribuzioni</span>` + KEYS.map((k) => `<label><input type="checkbox" id="s3-${k}" checked> <span id="s3l-${k}"></span></label>`).join("");
  }
  function labels() {
    for (const id of ["d1", "d2", "d5", "be3"]) for (const o of $(id).options) o.textContent = dist(o.value).name;
    for (const k of KEYS) $("s3l-" + k).textContent = dist(k).name;
  }
  const run = { p1: panel1, p2: panel2, p3: panel3, p4: panel4, p5: panel5 };
  let busy = false;
  function runLater(names, status) {                       // esecuzione a passi, perché il browser possa ridisegnare tra un pannello e l'altro
    const queue = [...names];
    const step = () => {
      const n = queue.shift(); if (!n) { busy = false; for (const id of ["st3", "st4", "st5"]) if ($(id) && $(id).textContent === "calcolo…") $(id).textContent = ""; latex(); return; }
      busy = true; const st = $("st" + n.slice(1)); if (st && n > "p2") st.textContent = "calcolo…";
      setTimeout(() => { try { run[n](); } catch (e) { console.error(n, e); if (st) st.textContent = "errore: " + e.message; } step(); }, 0);
    };
    step();
  }
  function init() {
    build(); renderDists(); labels();
    const all = () => { renderDists(); labels(); runLater(["p1", "p2", "p3", "p4", "p5"]); };
    for (const id of ["seed", "p", "alpha"]) $(id).addEventListener("input", debounce(all, 250));
    const wire = (ids, name, ms) => ids.forEach((id) => $(id).addEventListener("input", debounce(() => runLater([name]), ms)));
    wire(["d1", "n1", "m1"], "p1", 60); wire(["d2", "n2", "r2"], "p2", 60);
    wire(["n3", "r3", "be3", ...KEYS.map((k) => "s3-" + k)], "p3", 200); wire(["d4", "a4", "n4", "r4"], "p4", 200); wire(["d5", "l5", "r5"], "p5", 200);
    for (const n of ["3", "4", "5"]) $("go" + n).addEventListener("click", () => runLater(["p" + n]));
    window.addEventListener("load", all);
    if (document.readyState === "complete") all();
  }
  init();
})();
