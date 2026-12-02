/* Homework 9: correlazione e rette di regressione. Motore + interfaccia. */

/* ---------- Motore ---------- */
function regress(xs, ys) {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const b = sxy / sxx, a = my - b * mx;                 // y = a + b x   (minimi quadrati di y su x)
  const bp = sxy / syy, ap = mx - bp * my;              // x = a' + b' y (minimi quadrati di x su y)
  const r = sxy / Math.sqrt(sxx * syy);
  return { n, mx, my, sxx, syy, sxy, cov: sxy / (n - 1), sx: Math.sqrt(sxx / (n - 1)), sy: Math.sqrt(syy / (n - 1)), a, b, ap, bp, r, r2: r * r,
    geo: Math.sign(b) * Math.sqrt(b * bp) };
}
function mulberry32(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (rnd) => { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
function gen(n, seed, fn) { const r = mulberry32(seed), x = [], y = []; for (let i = 0; i < n; i++) { const [a, b] = fn(r); x.push(a); y.push(b); } return [x, y]; }

const X123 = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5];
const DATASETS = {
  an1: { name: "Anscombe I: relazione lineare", X: "x", Y: "y", d: [X123, [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]], note: "Dati di Anscombe (1973)." },
  an2: { name: "Anscombe II: relazione curva", X: "x", Y: "y", d: [X123, [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74]], note: "Dati di Anscombe (1973): stessa r di I, ma la relazione è una parabola." },
  an3: { name: "Anscombe III: un valore anomalo", X: "x", Y: "y", d: [X123, [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73]], note: "Dati di Anscombe (1973): un solo punto sposta la retta." },
  an4: { name: "Anscombe IV: un punto determina tutto", X: "x", Y: "y", d: [[8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8], [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89]], note: "Dati di Anscombe (1973): senza il punto con x = 19 non c'è nessuna relazione." },
  sec: { name: "Sintetico: vulnerabilità e tempo di patch", X: "vulnerabilità note", Y: "giorni per la patch", note: "Dati sintetici (seme fisso): giorni = 2 + 0,6·vulnerabilità + rumore.",
    d: gen(60, 5, (r) => { const v = 5 + 25 * r(); return [Math.round(v), 2 + 0.6 * v + 3 * gauss(r)]; }) },
  ind: { name: "Sintetico: variabili indipendenti", X: "x", Y: "y", note: "Dati sintetici: x e y estratte separatamente, indipendenti per costruzione.", d: gen(80, 9, (r) => [gauss(r), gauss(r)]) },
  sq: { name: "Sintetico: y = x² (dipendenti ma incorrelate)", X: "x", Y: "y", note: "y è funzione esatta di x, ma con x simmetrica attorno a 0 la correlazione è nulla.", d: (() => { const x = Array.from({ length: 41 }, (_, i) => -2 + i * 0.1); return [x, x.map((v) => v * v)]; })() },
};
const parse = (t) => { const x = [], y = []; for (const l of t.split(/\r?\n/)) { const p = l.split(/[,;\t ]+/).map(Number); if (p.length >= 2 && isFinite(p[0]) && isFinite(p[1]) && l.trim()) { x.push(p[0]); y.push(p[1]); } } return [x, y]; };

/* ---------- Interfaccia ---------- */
if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id), f = (v, d = 4) => (Math.abs(v) < 1e-12 ? 0 : v).toFixed(d).replace(".", ",");
  let cur = DATASETS.an1, data = cur.d;

  function scatter(R, xs, ys) {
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
    const line = (yAt, color, dash) => { c.strokeStyle = color; c.lineWidth = 2; c.setLineDash(dash ? [6, 4] : []); c.beginPath(); c.moveTo(X(x0), Y(yAt(x0))); c.lineTo(X(x1), Y(yAt(x1))); c.stroke(); c.setLineDash([]); };
    c.save(); c.beginPath(); c.rect(L, T, W, H); c.clip();
    line((x) => R.a + R.b * x, "#00ff41");                                          // y su x
    if (Math.abs(R.bp) > 1e-9) line((x) => (x - R.ap) / R.bp, "#ffcc66", true);                // x su y, riscritta come y = (x - a') / b'
    c.fillStyle = "#6ee7ff"; xs.forEach((v, i) => { c.beginPath(); c.arc(X(v), Y(ys[i]), 3.2, 0, 7); c.fill(); });
    c.fillStyle = "#ff6b9d"; c.beginPath(); c.arc(X(R.mx), Y(R.my), 4.5, 0, 7); c.fill(); c.restore();
  }

  const render = () => {
    const [xs, ys] = data;
    if (xs.length < 3) { $("out").innerHTML = "<p>Servono almeno 3 coppie.</p>"; return; }
    const R = regress(xs, ys);
    if (!isFinite(R.r)) { $("out").innerHTML = "<p>Una delle due variabili è costante: la correlazione non è definita.</p>"; return; }
    scatter(R, xs, ys);
    const sign = (v) => (v >= 0 ? "+" : "−") + " " + f(Math.abs(v));
    $("out").innerHTML = `<p class="legend-note">${cur.note || ""}</p>
      <table class="res-table"><tbody>
        <tr><td>n</td><td>${R.n}</td><td>medie (x̄, ȳ)</td><td>${f(R.mx)}, ${f(R.my)}</td></tr>
        <tr><td>S<sub>xx</sub> = Σ(x−x̄)²</td><td>${f(R.sxx)}</td><td>S<sub>yy</sub> = Σ(y−ȳ)²</td><td>${f(R.syy)}</td></tr>
        <tr><td>S<sub>xy</sub> = Σ(x−x̄)(y−ȳ)</td><td>${f(R.sxy)}</td><td>covarianza campionaria</td><td>${f(R.cov)}</td></tr>
        <tr><td>r = S<sub>xy</sub> / √(S<sub>xx</sub> S<sub>yy</sub>)</td><td><b>${f(R.r)}</b></td><td>r²</td><td>${f(R.r2)}</td></tr></tbody></table>
      <p><span style="color:#00ff41">━</span> <b>y su x:</b> y = ${f(R.a)} ${sign(R.b)}·x &nbsp;(a = ${f(R.a)}, b = ${f(R.b)})<br>
         <span style="color:#ffcc66">╍</span> <b>x su y:</b> x = ${f(R.ap)} ${sign(R.bp)}·y &nbsp;(a′ = ${f(R.ap)}, b′ = ${f(R.bp)}) &nbsp;⇒ in forma y(x): pendenza ${Math.abs(R.bp) > 1e-9 ? f(1 / R.bp) : "∞ (verticale)"}<br>
         <span style="color:#ff6b9d">●</span> baricentro (x̄, ȳ): le due rette passano entrambe da qui.</p>
      <div class="panel"><b>Verifica:</b> b·b′ = ${f(R.b * R.bp, 6)} e r² = ${f(R.r2, 6)} (differenza ${(Math.abs(R.b * R.bp - R.r2)).toExponential(1)}).<br>
        Media geometrica con il segno di b: sgn(b)·√(b·b′) = <b>${f(R.geo, 6)}</b>, uguale a r = ${f(R.r, 6)}.<br>
        ${Math.abs(R.r) > 0.99 ? "Le due rette quasi coincidono (|r| vicino a 1)." : Math.abs(R.r) < 0.1 ? "Le due rette sono quasi perpendicolari tra loro: y su x è quasi orizzontale, x su y quasi verticale (|r| vicino a 0)." : "Le due rette si incontrano nel baricentro con un angolo tanto più aperto quanto più |r| è piccolo."}</div>`;
  };
  const setDs = (k) => { cur = DATASETS[k]; data = cur.d; $("raw").value = data[0].slice(0, 40).map((x, i) => `${x},${data[1][i].toFixed(3)}`).join("\n"); render(); };
  $("ds").addEventListener("input", () => setDs($("ds").value));
  $("use-raw").onclick = () => { data = parse($("raw").value); cur = { note: "Dati inseriti dall'utente." }; render(); };
  window.addEventListener("resize", () => render());
  window.addEventListener("load", () => setDs("an1"));
}
if (typeof module !== "undefined") module.exports = { regress, DATASETS };
