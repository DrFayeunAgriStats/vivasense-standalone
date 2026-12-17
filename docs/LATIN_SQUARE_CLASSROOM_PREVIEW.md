# Latin Square classroom preview
This authenticated, direct-route teaching lab is separate from the governed
ANOVA, persistence and research-report workflow. It accepts plain CSV/TSV only,
one response, complete 4–10 order Latin squares; Tukey HSD and alpha 1/5/10%.
All computation is local to the browser; no uploads, persistence or reports.
Uses an independently benchmarked TypeScript port of the balanced additive
ANOVA and positive normal-range/chi-square quadrature from backend PR #105.
The node 24 local benchmark compared 7 generated fixtures with NumPy OLS and
SciPy F and studentized range reference values; maximum absolute Tukey error
2.46e-12. It is a classroom preview, not an audited research implementation.
No production backend changes. Do not treat this preview as research release.
