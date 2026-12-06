// Phase IV (Manus audit) targeted browser test of the REAL app against the REAL backend (see descriptive_release.mjs
// for the server set-up). Covers ING-01 (delimiter refusal + explicit choice), ING-02 (hidden worksheet confirmation),
// NUM-01 (subnormal SD/SE/CI displayed), UI-01 (row/column/overall %), UI-02 (grouped percentiles), UI-03 (outlier
// count), UI-05 (declared ordered levels, cumulative frequencies), ASK-01 ("What is alpha?") and the Word export.
// Usage: UI=http://localhost:5173 FIXTURES=<dir with hidden_first.xlsx> node e2e/descriptive_phase4.mjs
import { createRequire } from "node:module";
import fs from "node:fs"; import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const UI = process.env.UI ?? "http://localhost:5173", FIX = process.env.FIXTURES;
const OUT = path.resolve("e2e/out/descriptive_phase4"); fs.mkdirSync(OUT, { recursive: true });
const results = []; const check = (n, ok, d = "") => { results.push({ name: n, ok: !!ok, detail: String(d).slice(0, 300) }); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + String(d).slice(0, 300)}`); };
const KNOWN_PREEXISTING = /cannot be a descendant of <%s>|cannot contain a nested %s/;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? undefined });

async function open(ctxOpts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1800 }, ...ctxOpts, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource") && !KNOWN_PREEXISTING.test(m.text())) errors.push(m.text()); });
  await page.goto(`${UI}/workspace`);
  await page.waitForURL(/\/auth\?next=/);
  await page.locator('input[type="email"]').first().fill("e2e.researcher@example.org");
  await page.locator('input[type="password"]').first().fill("correct-horse-battery");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await page.waitForURL(/\/workspace/);
  // in-app navigation (a full page load would abort the auth client's in-flight requests)
  if (ctxOpts.isMobile) await page.getByRole("link", { name: /Open Descriptive Statistics/ }).click();
  else await page.getByTestId("nav-descriptive-statistics").first().click();
  await page.waitForURL(/\/basic-statistics\/descriptive/);
  await page.getByTestId("descriptive-workspace").waitFor();
  return { ctx, page, errors };
}
const upload = (page, name, body, mimeType = "text/csv") =>
  page.getByTestId("descriptive-file").setInputFiles({ name, mimeType, buffer: Buffer.isBuffer(body) ? body : Buffer.from(body) });

// 1. ING-01: ambiguous delimiter is refused, explicit choice resolves it
{
  const { page, errors, ctx } = await open();
  await upload(page, "ambiguous.csv", "a,b;c\n1,2;3\n4,5;6\n");
  const err = await page.getByTestId("descriptive-error").innerText();
  check("ING-01 ambiguous CSV refused with an explanation", /ambiguous/i.test(err), err);
  await page.getByTestId("descriptive-delimiter").selectOption("semicolon");
  await page.getByTestId("descriptive-preview-dims").waitFor();
  const dims = await page.getByTestId("descriptive-preview-dims").innerText();
  check("ING-01 explicit semicolon gives 2 rows × 2 columns", dims.includes("2 data rows × 2 columns") && dims.includes("semicolon"), dims);
  await page.screenshot({ path: `${OUT}/01_ing01_delimiter.png`, fullPage: true });
  await upload(page, "semi.csv", '"Yield, t/ha";Plot\n4,5;1\n3,9;2\n');
  await page.getByTestId("descriptive-preview-dims").waitFor();
  const d2 = await page.getByTestId("descriptive-preview-dims").innerText();
  check("ING-01 quoted comma in a semicolon header detected (Manus reproduction)", d2.includes("semicolon") && d2.includes("2 columns"), d2);
  check("no console errors (ING-01)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// 2. ING-02: hidden first worksheet
if (FIX) {
  const { page, errors, ctx } = await open();
  await upload(page, "hidden_first.xlsx", fs.readFileSync(path.join(FIX, "hidden_first.xlsx")), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  await page.getByTestId("descriptive-preview-dims").waitFor();
  const dims = await page.getByTestId("descriptive-preview-dims").innerText();
  check("ING-02 first visible sheet used by default (6 rows)", dims.includes("6 data rows"), dims);
  const opts = await page.getByTestId("descriptive-sheet").locator("option").allInnerTexts();
  check("ING-02 hidden sheet marked in the selector", opts.includes("Old draft (hidden)"), opts.join(","));
  await page.getByTestId("descriptive-sheet").selectOption("Old draft");
  check("ING-02 confirmation required before loading the hidden sheet", await page.getByTestId("descriptive-hidden-confirm").isVisible());
  await page.screenshot({ path: `${OUT}/02_ing02_hidden_confirm.png`, fullPage: true });
  await page.getByRole("button", { name: "Analyse the hidden worksheet" }).click();
  await page.getByTestId("descriptive-hidden-active").waitFor();
  const d2 = await page.getByTestId("descriptive-preview-dims").innerText();
  check("ING-02 confirmed hidden sheet loaded (3 rows)", d2.includes("3 data rows"), d2);
  check("no console errors (ING-02)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// 3. NUM-01: subnormal data
{
  const { page, errors, ctx } = await open();
  await upload(page, "tiny.csv", "v\n1e-320\n2e-320\n3e-320\n");
  await page.getByTestId("descriptive-preview-dims").waitFor();
  await page.getByLabel("Type of v").selectOption("numeric");
  await page.getByTestId("descriptive-independent").check();
  await page.getByTestId("descriptive-run").click();
  await page.getByTestId("descriptive-summary").waitFor({ timeout: 60000 });
  const row = await page.getByTestId("descriptive-summary").locator("tr", { hasText: "v" }).nth(1).innerText();
  check("NUM-01 SD 1.000e-320 shown for [1e-320, 2e-320, 3e-320]", row.includes("1.000e-320"), row);
  check("NUM-01 CI shown (not withheld)", / to /.test(row), row);
  await page.screenshot({ path: `${OUT}/03_num01_subnormal.png`, fullPage: true });
  check("no console errors (NUM-01)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// 4. Maize sample: UI-01, UI-02, UI-03, UI-05, ASK-01, Word export
for (const [label, opts] of [["desktop", {}], ["mobile", devices["iPhone 13"]]]) {
  const { page, errors, ctx } = await open(opts);
  await page.getByTestId("descriptive-sample").selectOption("maize");
  await page.getByTestId("descriptive-preview-dims").waitFor();
  await page.getByLabel("Type of Location").selectOption("categorical");
  const ed = page.getByTestId("level-order-StalkLodging");
  await ed.locator("summary").click();
  await ed.getByLabel("StalkLodging is an ordered scale").check();
  const items = await ed.locator("ol li").allInnerTexts();
  // declare Low < Medium < High whatever the order of appearance
  for (const want of ["Low", "Medium", "High"].reverse()) {
    for (let k = 0; k < 3; k++) { const up = ed.getByLabel(`Move ${want} up`); if (await up.isEnabled()) await up.click(); }
  }
  const declared = (await ed.locator("ol li").allInnerTexts()).map((t) => t.replace(/^\d+\.\s*/, "").trim().split("\n")[0]);
  check(`UI-05 declared order Low < Medium < High (${label})`, declared.join(",") === "Low,Medium,High", `${items} -> ${declared}`);
  await page.getByLabel("Cross-tab rows").selectOption("Location");
  await page.getByLabel("Cross-tab columns").selectOption("StalkLodging");
  await page.getByRole("button", { name: "Add" }).click();
  await page.getByPlaceholder("optional").fill("10, 90");
  await page.getByTestId("descriptive-independent").check();
  await page.getByTestId("descriptive-run").click();
  await page.getByTestId("descriptive-summary").waitFor({ timeout: 60000 });
  await page.getByTestId("descriptive-tab-crosstabs").click();
  const views = {};
  for (const v of ["row", "column", "overall"]) {
    await page.getByTestId("descriptive-crosstab-pct").selectOption(v);
    views[v] = await page.getByTestId(`crosstab-${v}`).innerText();
  }
  check(`UI-01 row, column and overall % each displayed with a denominator (${label})`,
    /each row total/.test(views.row) && /each column total/.test(views.column) && /all complete pairs/.test(views.overall)
    && views.row !== views.column && views.column !== views.overall, JSON.stringify(views).slice(0, 300));
  await page.screenshot({ path: `${OUT}/04_ui01_crosstab_overall_${label}.png`, fullPage: true });
  await page.getByTestId("descriptive-tab-grouped").click();
  const gp = await page.getByTestId("descriptive-grouped-percentiles").innerText();
  check(`UI-02 grouped percentiles P10 and P90 shown (${label})`, gp.includes("P10") && gp.includes("P90") && gp.includes("V1"), gp.slice(0, 200));
  await page.screenshot({ path: `${OUT}/05_ui02_grouped_percentiles_${label}.png`, fullPage: true });
  await page.getByTestId("descriptive-tab-frequencies").click();
  const fq = await page.getByTestId("descriptive-frequencies").innerText();
  check(`UI-05 cumulative frequencies in declared order (${label})`, fq.includes("Cumulative count") && /Low[\s\S]*Medium[\s\S]*High/.test(fq) && fq.includes("declared (ordered scale)"), fq.slice(0, 300));
  await page.getByTestId("descriptive-tab-quality").click();
  const q = await page.getByTestId("descriptive-quality").innerText();
  check(`UI-03 flagged count stated (${label})`, /PlantHeight_cm: 1 value\(s\) outside/.test(q), q.slice(0, 300));
  await page.getByTestId("descriptive-tab-graphs").click();
  const aria = await page.getByTestId("descriptive-graphs").locator('svg[aria-label^="Boxplot"]').first().getAttribute("aria-label");
  check(`UI-03 boxplot description states the count outside the fences (${label})`, /value[s]? outside the 1\.5 × IQR fences/.test(aria ?? ""), aria);
  await page.getByTestId("descriptive-tab-ask").click();
  await page.getByLabel("Question").fill("What is alpha?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const ans = await page.getByTestId("descriptive-ask").innerText();
  check(`ASK-01 "What is alpha?" explains no variable (${label})`, !/About (GrainYield|PlantHeight|DaysToSilking)/.test(ans), ans.slice(-300));
  if (label === "desktop") {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("descriptive-export-docx").click()]);
    const file = path.join(OUT, "maize_phase4.docx");
    await dl.saveAs(file);
    check("Word export downloaded", fs.statSync(file).size > 20000, fs.statSync(file).size);
  }
  check(`no console errors (${label})`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await browser.close();
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
