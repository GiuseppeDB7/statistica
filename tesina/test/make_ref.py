"""Genera test/ref.json con valori di riferimento calcolati da scipy (eseguire: python3 test/make_ref.py)."""
import json, numpy as np
from scipy import stats, integrate, special

out = {"scipy": __import__("scipy").__version__}
xs = [-8, -5, -3, -1.96, -1, -0.5, 0, 0.3, 1, 1.645, 2, 3, 4.5, 6, 8]
out["phi"] = [[x, stats.norm.cdf(x)] for x in xs]
out["erfc"] = [[x, special.erfc(x)] for x in [0, 0.1, 0.5, 1, 2, 2.4, 2.6, 3, 5, 8]]
ps = [1e-8, 1e-4, 0.005, 0.025, 0.05, 0.3, 0.5, 0.9, 0.975, 0.995, 0.999999]
out["zq"] = [[p, stats.norm.ppf(p)] for p in ps]

def grid(lo, hi, k=25): return [lo + (hi - lo) * i / (k - 1) for i in range(k)]
cdfs = {
  "bern": ({"p": 0.1}, stats.bernoulli(0.1), [-1, 0, 0.5, 1, 2]),
  "unif": ({}, stats.uniform(0, 1), grid(-0.5, 1.5)),
  "exp": ({}, stats.expon(), grid(-1, 8)),
  "bim": ({}, None, None),
  "par": ({"alpha": 2.5}, stats.pareto(2.5), grid(0.5, 12)),
  "cau": ({}, stats.cauchy(), grid(-20, 20)),
}
out["cdf"] = {}
for k, (o, d, g) in cdfs.items():
    if d is None: continue
    out["cdf"][k] = {"opts": o, "pts": [[x, float(d.cdf(x))] for x in g]}
# bimodale: miscela 1/2 U[0,1] + 1/2 U[3,4]
bim = lambda x: 0.5 * stats.uniform(0, 1).cdf(x) + 0.5 * stats.uniform(3, 1).cdf(x)
out["cdf"]["bim"] = {"opts": {}, "pts": [[x, float(bim(x))] for x in grid(-0.5, 4.5)]}

# momenti e rho = E|X-mu|^3
mom = {}
def rho_num(pdf, mu, lo, hi, pts=()):
    f = lambda x: abs(x - mu) ** 3 * pdf(x)
    if np.isinf(hi) or pts == () or True:
        return integrate.quad(f, lo, mu, limit=400)[0] + integrate.quad(f, mu, hi, limit=400)[0] if mu > lo and mu < hi else integrate.quad(f, lo, hi, limit=400)[0]
mom["bern"] = {"opts": {"p": 0.1}, "mean": 0.1, "sd": float(stats.bernoulli(0.1).std()), "skew": float(stats.bernoulli(0.1).stats("s")),
               "rho": float(0.1 * abs(1 - 0.1) ** 3 + 0.9 * 0.1 ** 3)}
mom["unif"] = {"opts": {}, "mean": 0.5, "sd": float(stats.uniform().std()), "skew": 0.0, "rho": rho_num(stats.uniform().pdf, 0.5, 0, 1)}
mom["exp"] = {"opts": {}, "mean": 1.0, "sd": 1.0, "skew": float(stats.expon.stats(moments="s")), "rho": rho_num(stats.expon().pdf, 1, 0, np.inf)}
bpdf = lambda x: 0.5 * stats.uniform(0, 1).pdf(x) + 0.5 * stats.uniform(3, 1).pdf(x)
bsd = float(np.sqrt(integrate.quad(lambda x: (x - 2) ** 2 * bpdf(x), 0, 4, points=[1, 3])[0]))
mom["bim"] = {"opts": {}, "mean": 2.0, "sd": bsd, "skew": 0.0, "rho": rho_num(bpdf, 2, 0, 4, [1, 3])}
for a in (3.5, 5, 8):
    d = stats.pareto(a); m, v, s = d.stats(moments="mvs")
    mom[f"par{a}"] = {"opts": {"alpha": a}, "mean": float(m), "sd": float(np.sqrt(v)), "skew": float(s), "rho": rho_num(d.pdf, float(m), 1, np.inf, [float(m)])}
out["moments"] = mom

# KS: campioni (ottenuti da numpy, seme fisso) e statistica di scipy
rng = np.random.default_rng(12345)
out["ks"] = []
for name, x, cdf in [("norm", rng.normal(size=200), stats.norm.cdf), ("norm_shift", rng.normal(0.3, 1, size=150), stats.norm.cdf),
                     ("t3", rng.standard_t(3, size=300), stats.norm.cdf)]:
    out["ks"].append({"name": name, "sample": x.tolist(), "stat": float(stats.kstest(x, cdf).statistic)})
x = rng.binomial(1, 0.3, size=100).astype(float)
# con valori ripetuti il KS vero è sup|F_n - F| su valori distinti (scipy.kstest usa la formula per campioni senza legami): calcolo diretto
def ks_ties(x, cdf):
    u = np.unique(x); Fn = np.searchsorted(np.sort(x), u, side="right") / len(x); Fm = np.searchsorted(np.sort(x), u, side="left") / len(x)
    return float(max(np.abs(Fn - cdf(u)).max(), np.abs(Fm - cdf(u)).max()))
out["ks"].append({"name": "bern_vs_unif", "sample": x.tolist(), "stat": ks_ties(x, stats.uniform.cdf)})
v = np.sort(rng.exponential(size=101))
out["quantile"] = {"sorted": v.tolist(), "q": [[q, float(np.quantile(v, q))] for q in (0.1, 0.25, 0.5, 0.75, 0.9)]}

# copertura esatta per Bernoulli(p): n*ȳ ~ Binomiale(n,p); l'evento |ȳ-p| ≤ h è calcolabile con la CDF binomiale
cov = []
for p in (0.1, 0.5):
    for n in (10, 30, 100):
        for level in (0.90, 0.95):
            d = 1 - level; z = stats.norm.ppf(1 - d / 2); sd = np.sqrt(p * (1 - p))
            hw = {"normal": z * sd / np.sqrt(n), "chebyshev": sd / np.sqrt(n * d), "hoeffding": np.sqrt(np.log(2 / d) / (2 * n))}
            B = stats.binom(n, p)
            row = {}
            for k, h in hw.items():
                lo, hi = n * (p - h), n * (p + h)
                row[k] = {"hw": float(h), "cov": float(B.cdf(np.floor(hi + 1e-9)) - B.cdf(np.ceil(lo - 1e-9) - 1))}
            cov.append({"p": p, "n": n, "level": level, "res": row})
out["coverage"] = cov
json.dump(out, open("test/ref.json", "w"), indent=1)
print("ok", out["scipy"])
