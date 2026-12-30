// Browser test of the REAL GMA module (e2e/gma.html harness) against a REAL local backend with the GMA flags enabled.
// Usage: API=http://localhost:8121 API_OFF=http://localhost:8122 UI=http://localhost:5174 node e2e/gma_release.mjs
// Covers: example loading, validation, configuration, analysis, all result tabs, the four exports, Holm/terminology
// rendering, design safeguards, error recovery, desktop and mobile layouts, backend flag-off behaviour and the network
// destinations used; Phase III: disclosure, authenticated template download, experimental comparison, mobile scroll
// cue and (with API_ADMIN) server-side refusal of unauthenticated requests. NOT covered (no authenticated staging stack available): the Supabase auth guard, the
// record_usage_event RPC round-trip and the workspace navigation entry.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
import fs from "node:fs"; import path from "node:path";
const API = process.env.API ?? "http://localhost:8121", API_OFF = process.env.API_OFF, UI = process.env.UI ?? "http://localhost:5174";
const OUT = path.resolve(process.env.OUT ?? "e2e/out/gma"); fs.mkdirSync(OUT, { recursive: true });
const results = []; const check = (n, ok, d = "") => { results.push({ name: n, ok: !!ok, detail: String(d).slice(0, 1500) }); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + String(d).slice(0, 1500)}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? undefined });
const hosts = new Set(); const offHost = [];

async function open(label, ctxOpts, query = "") {
  const ctx = await browser.newContext({ acceptDownloads: true, ...ctxOpts }); const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("response", (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  page.on("request", (r) => { const u = new URL(r.url()); hosts.add(u.host); if (![new URL(UI).host, new URL(API).host].includes(u.host)) offHost.push({ label, url: r.url(), body: r.postData()?.slice(0, 200) }); });
  await page.goto(`${UI}/e2e/gma.html${query}`); return { ctx, page, errors };
}
const tick = async (page, name) => page.getByRole("checkbox", { name }).click();
async function loadSummaryAndReview(page, { designAdjusted = false } = {}) {
  await page.getByRole("button", { name: /Summary-statistics format example/ }).click();
  await page.getByRole("button", { name: /Review structure/ }).waitFor();
  if (designAdjusted) {
    await page.getByRole("combobox", { name: "Uncertainty source" }).click();
    await page.getByRole("option", { name: /Design-adjusted means/ }).click();
  }
  await page.getByRole("button", { name: /Review structure/ }).click();
  await page.getByText("Step 3", { exact: false }).first().waitFor({ timeout: 30000 }).catch(() => {});
  await tick(page, "Confirm backcross definitions"); await tick(page, "Acknowledge assumptions");
  await page.getByRole("button", { name: "Continue" }).click();
}
const run = (page) => page.getByRole("button", { name: "Run generation mean analysis" }).click();

// ---------- 1. Desktop: summary example end to end ----------
{
  const { ctx, page, errors } = await open("desktop", { viewport: { width: 1400, height: 1000 } });
  const ex = await page.getByRole("button", { name: /Dataset A/ }).count();
  check("examples are listed from the backend", ex === 1, ex);
  check("disclosure banner shows the exact Research Preview wording",
    await page.getByText("Research Preview — Scientific Validation in Progress").count() >= 1 &&
    await page.getByText(/should not yet be relied upon independently for publication or breeding decisions/).count() >= 1);
  {
    const dl = page.waitForEvent("download", { timeout: 30000 });
    await page.getByRole("button", { name: "Raw-data template (CSV)" }).click(); const d = await dl;
    const p = path.join(OUT, d.suggestedFilename()); await d.saveAs(p);
    check("template downloads through the authenticated API client", fs.readFileSync(p, "utf8").startsWith("Cross,Generation"), d.suggestedFilename());
  }
  check("experimental option hidden when the server does not offer it", await page.getByTestId("gma-experimental-config").count() === 0);
  await loadSummaryAndReview(page);
  check("configure step shows the multiplicity option with Holm default", await page.getByRole("combobox", { name: "Multiplicity convention" }).textContent().then((t) => /Holm/.test(t)));
  const respP = page.waitForResponse((r) => r.url().endsWith("/analysis/generation-mean") && r.request().method() === "POST");
  await run(page); const resp = await respP; const body = await resp.json(); const req = JSON.parse(resp.request().postData());
  check("analysis request carries uncertainty_source and Holm convention", req.uncertainty_source === "per_generation_sample" && req.scale_multiplicity === "holm", JSON.stringify({ s: req.uncertainty_source, m: req.scale_multiplicity }));
  check("analysis succeeded", resp.status() === 200 && body.status !== "failed", resp.status());
  await page.getByTestId("gma-results").waitFor();
  const tabs = ["Overview", "Generation Statistics", "Scaling Tests", "Genetic Effects", "Model Adequacy", "Heterosis", "Visualisations", "Scientific Interpretation", "Methodology and Limitations"];
  for (const t of tabs) { await page.getByRole("tab", { name: t }).click(); await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, `desktop_${t.replace(/\W+/g, "_")}.png`), fullPage: true }); }
  check("all nine result tabs render", true);
  await page.getByRole("tab", { name: "Overview" }).click();
  check("overview reports Holm family-wise and unadjusted results", await page.getByText(/Scales significant after Holm adjustment/).count() === 1 && await page.getByText(/Scales significant individually \(unadjusted\)/).count() === 1);
  await page.getByRole("tab", { name: "Scaling Tests" }).click();
  const g = body.results[0];
  const rows = await page.getByRole("row").allTextContents();
  let consistent = true; const bad = [];
  for (const t of g.scaling_tests.tests.filter((x) => x.available)) {
    const r = rows.find((x) => x.startsWith(t.scale));
    if (!r || !r.includes(t.significant_holm ? "Yes" : "No") || !r.includes(t.estimate.toFixed(3))) { consistent = false; bad.push(t.scale); }
  }
  check("scaling table matches the API (estimate and Holm decision)", consistent, bad.join(","));
  await page.getByRole("tab", { name: "Visualisations" }).click();
  check("heatmap is titled 'Genetic effect test statistics (estimate/SE)'", await page.getByText("Genetic effect test statistics (estimate/SE)").count() === 1);
  check("no 'Standardised genetic effects' wording anywhere", (await page.content()).indexOf("Standardised genetic effects") < 0);
  await page.getByRole("tab", { name: "Scientific Interpretation" }).click();
  const interp = await page.getByTestId("gma-results").textContent();
  check("interpretation states the Holm family scope", /does not control error across traits, crosses or environments/.test(interp));
  for (const f of ["Word report", "XLSX", "CSV", "JSON"]) {
    const dl = page.waitForEvent("download", { timeout: 60000 });
    await page.getByRole("button", { name: f }).click(); const d = await dl; const p = path.join(OUT, d.suggestedFilename()); await d.saveAs(p);
    const size = fs.statSync(p).size; let extra = true, why = "";
    if (f === "JSON") { const j = JSON.parse(fs.readFileSync(p, "utf8")); extra = JSON.stringify(j).includes("p_value_holm"); why = "p_value_holm present"; }
    if (f === "CSV") { const c = fs.readFileSync(p, "utf8"); extra = /Holm/i.test(c) && c.includes("Research Preview — Scientific Validation in Progress"); why = "Holm column and disclosure present"; }
    if (f === "JSON") { const j = JSON.parse(fs.readFileSync(p, "utf8")); extra = extra && j.readiness?.label === "Research Preview — Scientific Validation in Progress"; why += "; disclosure present"; }
    check(`export ${f} downloads (${size} bytes; ${why || "non-empty"})`, size > 200 && extra, size);
  }
  check("no page errors (desktop)", errors.length === 0, errors.join(" | ").slice(-1500));
  await ctx.close();
}

// ---------- 1b. Experimental comparison (opt-in) ----------
{
  const { ctx, page, errors } = await open("experimental", { viewport: { width: 1400, height: 1000 } }, "?experimental=1");
  await loadSummaryAndReview(page);
  check("experimental comparison is offered but not ticked by default",
    await page.getByRole("checkbox", { name: "Compare experimental small-sample joint tests" }).isChecked() === false);
  await page.getByRole("checkbox", { name: "Compare experimental small-sample joint tests" }).click();
  await page.getByRole("combobox", { name: "Bootstrap resamples" }).click(); await page.getByRole("option", { name: "499", exact: true }).click();
  const respP = page.waitForResponse((r) => r.url().endsWith("/analysis/generation-mean") && r.request().method() === "POST");
  await run(page); const resp = await respP; const body = await resp.json(); const req = JSON.parse(resp.request().postData());
  check("request opts in with B = 499", req.experimental_small_sample === true && req.bootstrap_B === 499, JSON.stringify({ e: req.experimental_small_sample, B: req.bootstrap_B }));
  const exp = body.results[0].joint_scaling_test.experimental_small_sample;
  check("backend returns Welch-James and bootstrap", exp?.welch_james?.available && exp?.bootstrap?.available, JSON.stringify(exp).slice(0, 300));
  const panel = page.getByTestId("gma-experimental-comparison"); await panel.waitFor();
  const t = await panel.textContent();
  check("comparison shows method, statistic, df, p and EXPERIMENTAL status", /Cavalli/.test(t) && /F = /.test(t) && /B = 499/.test(t) && /EXPERIMENTAL — comparison only/.test(t) && /Primary test/.test(t), t.slice(0, 400));
  await page.screenshot({ path: path.join(OUT, "desktop_experimental_comparison.png"), fullPage: true });
  check("classical joint result unchanged by the experimental option", body.results[0].joint_scaling_test.p_value > 0);
  const dl = page.waitForEvent("download", { timeout: 60000 });
  await page.getByRole("button", { name: "CSV" }).click(); const d = await dl; const p = path.join(OUT, "experimental_" + d.suggestedFilename()); await d.saveAs(p);
  check("CSV export carries Table 8 (experimental comparison)", /Table 8\. EXPERIMENTAL/.test(fs.readFileSync(p, "utf8")));
  check("no page errors (experimental)", errors.length === 0, errors.join(" | ").slice(-1500));
  await ctx.close();
}

// ---------- 2. Design-adjusted summaries without confirmation are descriptive only ----------
{
  const { ctx, page, errors } = await open("design_adjusted", { viewport: { width: 1400, height: 1000 } });
  await page.getByRole("button", { name: /Summary-statistics format example/ }).click();
  await page.getByRole("combobox", { name: "Uncertainty source" }).click();
  await page.getByRole("option", { name: /Design-adjusted means/ }).click();
  check("design-adjusted mode shows the independence confirmation", await page.getByTestId("gma-independence-confirm").count() === 1);
  const vP = page.waitForResponse((r) => r.url().endsWith("/validate"));
  await page.getByRole("button", { name: /Review structure/ }).click(); const v = await (await vP).json();
  const codes = (v.issues ?? []).map((i) => i.code);
  check("backend refuses plant-level variance for design-adjusted input", codes.includes("design_adjusted_requires_se"), codes.join(","));
  check("no page errors (design-adjusted)", errors.length === 0, errors.join(" | ").slice(-1500));
  await ctx.close();
}

// ---------- 3. Raw example; unit column mapped -> no extra confirmation; error recovery ----------
{
  const { ctx, page, errors } = await open("raw_recovery", { viewport: { width: 1400, height: 1000 } });
  await page.getByRole("button", { name: /Dataset A/ }).click();
  await page.getByRole("button", { name: /Review structure/ }).waitFor();
  check("raw example with unit column needs no independence confirmation", await page.getByTestId("gma-units-confirm").count() === 0);
  await page.getByRole("button", { name: /Review structure/ }).click();
  await tick(page, "Confirm backcross definitions"); await tick(page, "Acknowledge assumptions");
  await page.getByRole("button", { name: "Continue" }).click();
  let fail = true;
  await page.route("**/analysis/generation-mean", (route) => fail ? (fail = false, route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "unavailable", message: "Service temporarily unavailable (injected)." } }) })) : route.continue());
  await run(page);
  await page.getByText(/temporarily unavailable \(injected\)/).waitFor({ timeout: 30000 }).then(() => check("injected backend failure shows an actionable error", true)).catch((e) => check("injected backend failure shows an actionable error", false, e));
  check("Run button usable again after failure", await page.getByRole("button", { name: "Run generation mean analysis" }).isEnabled());
  await run(page); await page.getByTestId("gma-results").waitFor({ timeout: 60000 }).then(() => check("retry after failure succeeds", true)).catch((e) => check("retry after failure succeeds", false, e));
  check("no uncaught page errors (raw/recovery; injected 503 console line excluded)", errors.filter((e) => !/503|Service Unavailable/.test(e)).length === 0, errors.join(" | ").slice(-1500));
  await ctx.close();
}

// ---------- 4. Raw data without unit column requires confirmation (manual-like: unmap unit) ----------
{
  const { ctx, page } = await open("raw_nounit", { viewport: { width: 1400, height: 1000 } });
  await page.getByRole("button", { name: /Dataset A/ }).click();
  await page.getByRole("combobox", { name: "Independent experimental unit" }).click();
  await page.getByRole("option", { name: "— not mapped —" }).click();
  check("unmapped unit column shows the rows-are-units confirmation", await page.getByTestId("gma-units-confirm").count() === 1);
  check("review is blocked until rows are confirmed as independent units", await page.getByRole("button", { name: /Review structure/ }).isDisabled());
  await ctx.close();
}

// ---------- 5. Mobile ----------
{
  const { ctx, page, errors } = await open("mobile", { ...devices["iPhone 13"] });
  await loadSummaryAndReview(page); await run(page); await page.getByTestId("gma-results").waitFor({ timeout: 60000 });
  for (const t of ["Overview", "Scaling Tests", "Visualisations"]) { await page.getByRole("tab", { name: t }).click(); await page.waitForTimeout(150); await page.screenshot({ path: path.join(OUT, `mobile_${t.replace(/\W+/g, "_")}.png`), fullPage: true }); }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("mobile: page does not scroll horizontally (wide tables scroll inside their containers)", overflow <= 1, `overflow ${overflow}px`);
  await page.getByRole("tab", { name: "Scaling Tests" }).click();
  const cue = page.getByTestId("gma-scroll-cue").first();
  check("mobile: horizontal-scroll cue visible above wide tables", await cue.isVisible() && /Swipe sideways/.test(await cue.textContent()));
  const scrollable = await page.evaluate(() => [...document.querySelectorAll("[data-testid=gma-results] table")].some((t) => t.parentElement.scrollWidth > t.parentElement.clientWidth + 1));
  check("mobile: at least one result table actually scrolls horizontally inside its container", scrollable);
  await page.screenshot({ path: path.join(OUT, "mobile_scroll_cue.png"), fullPage: false });
  check("no page errors (mobile)", errors.length === 0, errors.join(" | ").slice(-1500));
  await ctx.close();
}

// ---------- 5b. Server-side access control (backend in default admin mode, no token) ----------
if (process.env.API_ADMIN) {
  const A = process.env.API_ADMIN; const out = [];
  for (const [m, u] of [["GET", "/analysis/generation-mean/access"], ["GET", "/analysis/generation-mean/examples"], ["GET", "/analysis/generation-mean/templates/raw"], ["POST", "/analysis/generation-mean"], ["POST", "/export/generation-mean/word"], ["POST", "/export/generation-mean/json"]]) {
    const r = await fetch(A + u, { method: m, headers: { "Content-Type": "application/json" }, body: m === "POST" ? "{}" : undefined });
    const f = await fetch(A + u, { method: m, headers: { "Content-Type": "application/json", Authorization: "Bearer forged" }, body: m === "POST" ? "{}" : undefined });
    out.push(`${m} ${u}: ${r.status}/${f.status}`);
    check(`unauthenticated ${m} ${u} rejected (no token ${r.status}; forged token ${f.status})`, r.status === 401 && [401, 503].includes(f.status));
  }
}

// ---------- 6. Backend flag off ----------
if (API_OFF) {
  const r = await fetch(`${API_OFF}/analysis/generation-mean/examples`);
  check("backend with VIVASENSE_GMA_ENABLED unset does not expose GMA routes (404)", r.status === 404, r.status);
}

// ---------- 7. Network destinations ----------
check("all browser requests go only to the local UI and local API (no analytics, no production host)", offHost.length === 0, JSON.stringify(offHost.slice(0, 5)));
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ when: new Date().toISOString(), API, UI, hosts: [...hosts], results }, null, 1));
await browser.close();
const failed = results.filter((r) => !r.ok).length; console.log(`\n${results.length - failed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
