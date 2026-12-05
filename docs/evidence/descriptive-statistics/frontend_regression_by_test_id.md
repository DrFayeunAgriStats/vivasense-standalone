# Frontend regression comparison by individual test identity (Phase II)

- Baseline: `master@cbcc4f0` (git worktree, same `node_modules`). Candidate: branch `ccr-8f48759e-uoxtty@9c07cdd`.
- Command in each tree: `npx vitest run --reporter=json --outputFile=<file>`.
- Test identity: `<file> :: <describe> > ... > <test title>`. Per-test outcomes:
  `frontend_baseline_cbcc4f0_per_test.tsv`, `frontend_candidate_per_test.tsv`.

| | Tests | Passed | Failed |
|---|---|---|---|
| Baseline | 561 | 557 | 4 |
| Candidate | 579 | 575 | 4 |

- Same identity, different outcome: **0**
- In baseline only (removed or renamed): **0**
- In candidate only (added): **18**, all passing (descriptive-statistics tests)
- **Regressions (passed in baseline, not in candidate): 0**

The 4 failures are identical, pre-existing and in unrelated modules (not investigated further, per the
"no unrelated baseline remediation" instruction):

1. `crop-protection/__tests__/navigation.test.tsx :: Crop Protection navigation > appears in the workspace sidebar`
2. `genetics-params/__tests__/anovaDesigns.test.ts :: structural preview — descriptive only > reports expected combinations as a complete-design count, not a verdict`
3. `genetics-params/__tests__/designRoleIdentity.test.ts :: W1-INT-02 — the resolved design context is representable before running > makes a role swap visible in the design summary before analysis runs`
4. `genetics-params/__tests__/governedOneFactor.test.ts :: exact-token failure handling > handles a Pro-mode refusal separately`

The set of failing suites is identical in both runs (the same 4 files), so no suite failed to load in the
candidate only.

Additional exact-formatting parity: `src/lib/__tests__/formatParity.test.ts` checks 9,702 cases of the frontend
`show()` against the backend `_round` output (`fixtures/format_parity.json`).
