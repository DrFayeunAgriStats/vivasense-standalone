// Browser test of the REAL VivaSense app (not a harness): sign-in page, VivaSenseAuthGuard, sidebar / workspace-card
// navigation and the /basic-statistics/descriptive route, against a REAL backend (uvicorn early_access_app:app with
// VIVASENSE_DESCRIPTIVE_STATISTICS_V1=true and server-side authentication). Sign-in uses the Supabase Auth test double
// (genetics-module/descriptive_auth_stub.py), which the backend also calls to verify every token.
// Displayed numbers are compared with the INDEPENDENT base-R reference (validation/descriptive/reference_results.csv).
// Usage: UI=http://localhost:5173 API=http://127.0.0.1:8111 AUTH=http://127.0.0.1:8199 VAL=<backend>/validation/descriptive \
//        [UI_FLAG_OFF=http://localhost:5174] [UI_BACKEND_OFF=http://localhost:5175] node e2e/descriptive_release.mjs
import { createRequire } from "node:module";
import fs from "node:fs"; import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const UI = process.env.UI ?? "http://localhost:5173", VAL = process.env.VAL;
const API = process.env.API ?? "http://127.0.0.1:8111", AUTH = process.env.AUTH ?? "http://127.0.0.1:8199";
const EMAIL = "e2e.researcher@example.org", PASSWORD = "correct-horse-battery";
const MODULE = "/basic-statistics/descriptive";
const OUT = path.resolve("e2e/out/descriptive"); fs.mkdirSync(OUT, { recursive: true });
const results = []; const check = (n, ok, d = "") => { results.push({ name: n, ok: !!ok, detail: String(d).slice(0, 300) }); console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + String(d).slice(0, 300)}`); };
const REF = new Map();
for (const line of fs.readFileSync(path.join(VAL, "reference_results.csv"), "utf8").trim().split("\n").slice(1)) {
  const [c, s, v, st, val] = line.split(",").map((x) => x.replace(/^"|"$/g, ""));
  REF.set(`${c}|${s}|${v}|${st}`, Number(val));
}
const ref = (c, s, v, st) => { const x = REF.get(`${c}|${s}|${v}|${st}`); if (x === undefined) throw new Error(`no reference ${c}|${s}|${v}|${st}`); return x; };
// quoted tokens (e.g. the missing code 'null' listed in the methods text) are legitimate
const BAD = /(?<!')\b(NaN|Infinity|undefined|null|\[object Object\])\b(?!')/;
const FORBIDDEN = /good precision|acceptable precision|is normally distributed|ready for (ANOVA|genetic)|outliers? (were|was) removed|reliable trait/i;

// Pre-existing, unrelated warning (present at baseline cbcc4f0 with the module flag OFF): the Research Workspace
// header renders a <Skeleton> <div> inside a <p> while loading (WorkspaceV3Dashboard). Not changed by this module.
const KNOWN_PREEXISTING = /cannot be a descendant of <%s>|cannot contain a nested %s/;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? undefined });

async function newPage(ctxOpts, base = UI, { expectedHttpErrors = [] } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1800 }, ...ctxOpts, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [], apiCalls = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource") && !KNOWN_PREEXISTING.test(m.text())) errors.push(m.text()); });
  page.on("request", (r) => { if (r.url().includes(MODULE) && r.method() === "POST") apiCalls.push({ url: r.url(), auth: r.headers()["authorization"] ?? null }); });
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().endsWith("/favicon.ico") && !expectedHttpErrors.some((re) => re.test(`${r.status()} ${r.url()}`))) errors.push(`HTTP ${r.status()} ${r.url()}`);
  });
  return { ctx, page, errors, apiCalls, base, close: () => ctx.close() };
}

async function signIn(page, email = EMAIL, password = PASSWORD) {
  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
}

/** Real app: go to the workspace, get redirected to sign-in, sign in, then open the module from the app's own navigation. */
async function open(ctxOpts = {}, opts = {}) {
  const s = await newPage(ctxOpts, opts.base ?? UI, opts);
  const { page } = s;
  await page.goto(`${s.base}/workspace`);
  await page.waitForURL(/\/auth\?next=/);
  await signIn(page);
  await page.waitForURL(/\/workspace/);
  if (ctxOpts.isMobile) {
    await page.getByRole("link", { name: /Open Descriptive Statistics/ }).click();     // workspace card
  } else {
    await page.getByTestId("nav-descriptive-statistics").first().click();              // sidebar
  }
  await page.waitForURL(new RegExp(MODULE));
  await page.getByTestId("descriptive-workspace").waitFor();
  return s;
}
const text = (p) => p.locator("body").innerText();
async function rowText(page, testid, label) { return page.getByTestId(testid).locator("tr", { hasText: label }).first().innerText(); }

// 1. Agricultural sample: defaults (independence NOT confirmed)
{
  const { page, errors, close } = await open();
  await page.getByTestId("descriptive-sample").selectOption("maize");
  await page.getByTestId("descriptive-preview-dims").waitFor();
  check("maize preview: 23 rows × 9 columns", (await page.getByTestId("descriptive-preview-dims").innerText()).includes("23 data rows × 9 columns"));
  await page.getByLabel("Cross-tab rows").selectOption("Variety");
  await page.getByLabel("Cross-tab columns").selectOption("StalkLodging");
  await page.getByRole("button", { name: "Add" }).click();
  await page.getByTestId("descriptive-run").click();
  await page.getByTestId("descriptive-summary").waitFor({ timeout: 60000 });
  const r = await rowText(page, "descriptive-summary", "GrainYield_t_ha");
  const mean = ref("maize_variety", "ALL", "GrainYield_t_ha", "mean").toFixed(3), sd = ref("maize_variety", "ALL", "GrainYield_t_ha", "sd").toFixed(3);
  const cv = ref("maize_variety", "ALL", "GrainYield_t_ha", "cv_percent").toFixed(3);
  check(`summary shows R-reference mean ${mean}, SD ${sd}, CV ${cv}`, r.includes(mean) && r.includes(sd) && r.includes(cv), r);
  check("summary counts: 23 total, 20 valid, 2 missing, 1 non-numeric", /\b23\s+20\s+2\s+1\s+0\b/.test(r.replace(/\t/g, " ")), r);
  check("SE/CI not shown without independence; reason listed", (await page.getByTestId("descriptive-summary").innerText()).includes("INDEPENDENCE_NOT_CONFIRMED"));
  const t = await text(page);
  check("scope statement present", t.includes("do not establish suitability for ANOVA"));
  await page.screenshot({ path: `${OUT}/01_maize_summary_default.png`, fullPage: true });
  await page.getByTestId("descriptive-tab-quality").click();
  const q = await page.getByTestId("descriptive-quality").innerText();
  check("data quality lists the excluded non-numeric cell with its row", /Row \d+: “lost” \(non-numeric\)/.test(q), q);
  check("data quality lists flagged plant height at row 8, retained", q.includes("Row 8: 412") && q.includes("kept in every statistic"), q);
  await page.screenshot({ path: `${OUT}/02_maize_quality.png`, fullPage: true });
  await page.getByTestId("descriptive-tab-grouped").click();
  const g = await page.getByTestId("descriptive-grouped").innerText();
  const v1 = ref("maize_variety", "GROUP:V1", "GrainYield_t_ha", "mean").toFixed(3);
  check(`grouped: V1 mean ${v1} matches R reference`, g.includes(v1), g.slice(0, 400));
  await page.getByTestId("descriptive-tab-frequencies").click();
  const f = await page.getByTestId("descriptive-frequencies").innerText();
  const low = ref("maize_variety", "FREQ", "StalkLodging", "count|Low");
  check(`frequencies: StalkLodging Low count ${low} with explicit denominators`, f.includes(`Low\t${low}`) && f.includes("non-missing rows (n = 23)"), f.slice(0, 300));
  await page.getByTestId("descriptive-tab-crosstabs").click();
  const c = await page.getByTestId("descriptive-crosstabs").innerText();
  check("cross-tab rendered with grand total 23 and no inference claim", c.includes("23") && /not a test|no test|association/i.test(c), c.slice(-300));
  await page.screenshot({ path: `${OUT}/03_maize_crosstab.png`, fullPage: true });
  await page.getByTestId("descriptive-tab-interpretation").click();
  const it = await page.getByTestId("descriptive-interpretation").innerText();
  check("interpretation: raw CV qualified, no forbidden claim", it.includes("not the experimental-error CV") && !FORBIDDEN.test(it), it.match(FORBIDDEN)?.[0]);
  check("no NaN/Infinity/undefined/null on page and no page errors", !BAD.test(await text(page)) && errors.length === 0, errors.join(";") + ((await text(page)).match(BAD)?.[0] ?? ""));
  await close();
}

// 2. Independence confirmed: SE, CI, graphs, exports, Ask
{
  const { page, errors, close } = await open();
  await page.getByTestId("descriptive-sample").selectOption("maize");
  await page.getByTestId("descriptive-preview-dims").waitFor();
  await page.getByTestId("descriptive-independent").check();
  await page.getByTestId("descriptive-run").click();
  await page.getByTestId("descriptive-summary").waitFor({ timeout: 60000 });
  const r = await rowText(page, "descriptive-summary", "GrainYield_t_ha");
  const se = ref("maize_variety", "ALL", "GrainYield_t_ha", "se").toFixed(3);
  const lo = ref("maize_variety", "ALL", "GrainYield_t_ha", "ci_lower").toFixed(3), hi = ref("maize_variety", "ALL", "GrainYield_t_ha", "ci_upper").toFixed(3);
  check(`with independence: SE ${se} and 95% CI ${lo} to ${hi} (R reference)`, r.includes(se) && r.includes(`${lo} to ${hi}`), r);
  await page.getByTestId("descriptive-tab-graphs").click();
  const labels = await page.getByTestId("descriptive-graphs").locator("svg[role=img]").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  check("graphs: histogram, boxplot, density, Q–Q, grouped boxplot, mean/CI, frequency bars", [/^Histogram/, /^Boxplot of GrainYield_t_ha\./, /^Gaussian kernel/, /^Normal Q–Q/, /for 4 groups/, /^Group means/, /^Bar chart of StalkLodging/].every((re) => labels.some((l) => re.test(l ?? ""))), labels.join(" | "));
  await page.screenshot({ path: `${OUT}/04_maize_graphs.png`, fullPage: true });
  for (const [fmt, magic] of [["xlsx", "PK"], ["docx", "PK"], ["csv", "﻿"]]) {
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.getByTestId(`descriptive-export-${fmt}`).click()]);
    const file = path.join(OUT, `export.${fmt}`); await dl.saveAs(file);
    const head = fs.readFileSync(file).subarray(0, 3).toString("utf8");
    check(`${fmt} export downloaded (${fs.statSync(file).size} bytes, valid signature)`, head.startsWith(magic), JSON.stringify(head));
  }
  const csv = fs.readFileSync(path.join(OUT, "export.csv"), "utf8");
  check("CSV export carries the result digest and the R-reference mean at full precision", /sha256:[0-9a-f]{64}/.test(csv) && csv.includes("4.653"), csv.slice(0, 200));
  await page.getByTestId("descriptive-tab-ask").click();
  await page.getByRole("button", { name: "Explain PlantHeight_cm" }).click();
  const a = await page.getByTestId("descriptive-ask").innerText();
  check("Ask VivaSense quotes flagged row 8 and says values were not removed", a.includes("spreadsheet rows 8") && a.includes("not removed"), a.slice(-400));
  await page.getByRole("button", { name: "What does the descriptive CV tell me?" }).click();
  check("Ask VivaSense CV answer separates raw CV from experimental-error CV", (await page.getByTestId("descriptive-ask").innerText()).includes("not the experimental-error CV"));
  await page.screenshot({ path: `${OUT}/05_ask.png`, fullPage: true });
  check("no page errors (independence run)", errors.length === 0, errors.join(";"));
  await close();
}

// 3. Uploaded file (iris), manual type confirmation
{
  const { page, errors, close } = await open();
  await page.getByTestId("descriptive-file").setInputFiles(path.join(VAL, "datasets", "iris.csv"));
  await page.getByTestId("descriptive-preview-dims").waitFor();
  check("iris preview: 150 rows × 5 columns", (await page.getByTestId("descriptive-preview-dims").innerText()).includes("150 data rows × 5 columns"));
  check("ratio scale is not pre-ticked for an uploaded file", !(await page.getByLabel("Sepal.Length is ratio scale").isChecked()));
  await page.getByLabel("Group numeric summaries by Species").check();
  await page.getByTestId("descriptive-run").click();
  await page.getByTestId("descriptive-summary").waitFor({ timeout: 60000 });
  const r = await rowText(page, "descriptive-summary", "Sepal.Length");
  const m = ref("iris", "ALL", "Sepal.Length", "mean").toFixed(3), sd = ref("iris", "ALL", "Sepal.Length", "sd").toFixed(3);
  check(`iris Sepal.Length mean ${m}, SD ${sd} (R reference); CV withheld without ratio confirmation`, r.includes(m) && r.includes(sd) && (await page.getByTestId("descriptive-summary").innerText()).includes("RATIO_SCALE_NOT_CONFIRMED"), r);
  check("no page errors (iris)", errors.length === 0, errors.join(";"));
  await close();
}

// 4. Edge cases: constant, all-missing, infinities, huge/tiny
{
  const { page, errors, close } = await open();
  await page.getByTestId("descriptive-file").setInputFiles(path.join(VAL, "datasets", "edge_cases.csv"));
  await page.getByTestId("descriptive-preview-dims").waitFor();
  for (const c of ["all_missing", "invalid_mix", "nonfinite_mix", "n1"]) await page.getByLabel(`Type of ${c}`).selectOption("numeric");
  await page.getByTestId("descriptive-independent").check();
  await page.getByTestId("descriptive-run").click();
  await page.getByTestId("descriptive-summary").waitFor({ timeout: 60000 });
  const t = await page.locator("body").innerText();
  // the user's own cells (e.g. "NaN" in the preview) and prose ("NaN or infinity") are legitimate: check computed cells only
  const cells = (await page.getByTestId("descriptive-summary").locator("td").allInnerTexts()).join(" | ");
  check("edge cases: reasons for undefined statistics are shown", /NO_VALID_VALUES/.test(t) && /ZERO_VARIANCE|N_LT_2/.test(t), "");
  check("edge cases: no NaN/Infinity/undefined/null in any computed summary cell", !BAD.test(cells), cells.match(BAD)?.[0]);
  await page.getByTestId("descriptive-tab-quality").click();
  check("edge cases: non-finite cells counted and listed", (await page.getByTestId("descriptive-quality").innerText()).includes("(non-finite)"));
  await page.screenshot({ path: `${OUT}/06_edge_cases.png`, fullPage: true });
  check("no page errors (edge cases)", errors.length === 0, errors.join(";"));
  await close();
}

// 5. Mobile (iPhone 13): no horizontal page overflow, results reachable
{
  const { page, errors, close } = await open({ ...devices["iPhone 13"] });
  await page.getByTestId("descriptive-sample").selectOption("soil");
  await page.getByTestId("descriptive-preview-dims").waitFor();
  await page.getByTestId("descriptive-run").click();
  await page.getByTestId("descriptive-summary").waitFor({ timeout: 60000 });
  // compare with the DEVICE width: a mobile browser widens the layout viewport (zooms out) when content overflows
  const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, window.innerWidth) - screen.width);
  check("mobile: page does not overflow horizontally (tables scroll inside their container)", overflow <= 1, overflow);
  const t = await page.getByTestId("descriptive-summary").innerText();
  check("mobile: pH / temperature get no CV and say why", /RATIO_SCALE_NOT_CONFIRMED|NEGATIVE_VALUES_PRESENT/.test(t), t.slice(-300));
  await page.screenshot({ path: `${OUT}/07_mobile_summary.png`, fullPage: true });
  await page.getByTestId("descriptive-tab-graphs").click();
  await page.screenshot({ path: `${OUT}/08_mobile_graphs.png`, fullPage: true });
  check("no page errors (mobile)", errors.length === 0, errors.join(";"));
  await close();
}

// 6. Auth guard, sign-in errors, token on every request
{
  const s = await newPage({}, UI, { expectedHttpErrors: [/^400 .*\/auth\/v1\/token/] });
  const { page, errors, apiCalls } = s;
  await page.goto(`${UI}${MODULE}`);
  await page.waitForURL(/\/auth\?next=/);
  check("auth guard: signed-out visit to the module redirects to sign-in with next=module",
    decodeURIComponent(new URL(page.url()).search).includes(`next=${MODULE}`), page.url());
  check("auth guard: no analysis request was sent while signed out", apiCalls.length === 0, JSON.stringify(apiCalls));
  await signIn(page, EMAIL, "wrong-password");
  await page.getByText(/Invalid email or password|Invalid login credentials/).waitFor();
  check("wrong password: stays on the sign-in page with an error", page.url().includes("/auth"), page.url());
  await page.screenshot({ path: `${OUT}/09_auth_redirect_error.png`, fullPage: true });
  await signIn(page);
  await page.waitForURL(new RegExp(MODULE));
  await page.getByTestId("descriptive-workspace").waitFor();
  check("after sign-in the user returns to the module route", page.url().endsWith(MODULE), page.url());
  await page.getByTestId("descriptive-sample").selectOption("maize");
  await page.getByTestId("descriptive-preview-dims").waitFor();
  await page.getByTestId("descriptive-run").click();
  await page.getByTestId("descriptive-summary").waitFor({ timeout: 60000 });
  check("every module request carried a bearer token", apiCalls.length >= 2 && apiCalls.every((c) => /^Bearer ey/.test(c.auth ?? "")), JSON.stringify(apiCalls.map((c) => c.auth?.slice(0, 12))));
  // the global Ask VivaSense dialog answers descriptively on this page
  await page.getByRole("button", { name: "Ask VivaSense" }).click();
  await page.getByLabel("Your support question").fill("What does the CV mean here?");
  await page.getByLabel("Your support question").press("Enter");
  const dlg = await page.getByRole("dialog").innerText();
  check("global Ask VivaSense on the module page: CV answer is descriptive, not experimental-error CV", /not the experimental-error CV|not experimental-error CV/i.test(dlg), dlg.slice(0, 300));
  await page.screenshot({ path: `${OUT}/10_global_ask.png`, fullPage: true });
  await page.keyboard.press("Escape");

  // 7. Session revoked server-side: the backend refuses; the user is told; signing in again recovers
  await fetch(`${AUTH}/__e2e/revoke?sub=00000000-0000-4000-8000-0000000000e2`, { method: "POST" });
  s.errors.length = 0;
  page.removeAllListeners("response");
  page.on("response", (r) => { if (r.status() >= 400 && !/\/auth\/v1\/|descriptive\/analyze/.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  let status401 = false; page.on("response", (r) => { if (r.url().endsWith(`${MODULE}/analyze`) && r.status() === 401) status401 = true; });
  await page.getByTestId("descriptive-run").click();
  await page.waitForURL(/\/auth\?next=/, { timeout: 30000 });
  check("revoked session: server returns 401, refresh is refused, the user is signed out and sent to sign-in with next=module",
    status401 && decodeURIComponent(page.url()).includes(`next=${MODULE}`), page.url());
  await page.screenshot({ path: `${OUT}/11_session_revoked.png`, fullPage: true });
  await signIn(page);
  await page.waitForURL(new RegExp(MODULE));
  await page.getByTestId("descriptive-sample").selectOption("maize");
  await page.getByTestId("descriptive-preview-dims").waitFor();
  await page.getByTestId("descriptive-run").click();
  await page.getByTestId("descriptive-summary").waitFor({ timeout: 60000 });
  check("after signing in again the analysis runs", true);
  check("no page errors (auth scenarios)", errors.filter((e) => !/401|Unauthorized/.test(e)).length === 0, errors.join(";"));
  await s.close();
}

// 8. Error recovery: a transient server failure is shown, nothing stale is displayed, and a retry succeeds
{
  const { page, errors, close } = await open({}, { expectedHttpErrors: [/^503 .*\/analyze$/] });
  let failed = false;
  await page.route(`**${MODULE}/analyze`, async (route) => {
    if (!failed) { failed = true; return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: { error: "BUSY", message: "The server is processing other descriptive analyses. Please try again shortly." } }) }); }
    return route.continue();
  });
  await page.getByTestId("descriptive-sample").selectOption("maize");
  await page.getByTestId("descriptive-preview-dims").waitFor();
  await page.getByTestId("descriptive-run").click();
  const e = await page.getByTestId("descriptive-error").innerText({ timeout: 30000 });
  check("transient failure: message shown, no results displayed", /try again/i.test(e) && (await page.getByTestId("descriptive-summary").count()) === 0, e);
  await page.getByTestId("descriptive-run").click();
  await page.getByTestId("descriptive-summary").waitFor({ timeout: 60000 });
  check("retry after the failure produces results and clears the error", (await page.getByTestId("descriptive-error").count()) === 0);
  check("no page errors (error recovery)", errors.length === 0, errors.join(";"));
  await close();
}

// 9. Flags fail closed
if (process.env.UI_FLAG_OFF) {
  const { page, close } = await newPage({}, process.env.UI_FLAG_OFF);
  await page.goto(`${process.env.UI_FLAG_OFF}/workspace`);
  await page.waitForURL(/\/auth\?next=/);
  await signIn(page);
  await page.waitForURL(/\/workspace/);
  await page.waitForTimeout(1500);
  check("frontend flag off: no Descriptive Statistics link in the app", (await page.getByTestId("nav-descriptive-statistics").count()) === 0
        && (await page.getByRole("link", { name: /Open Descriptive Statistics/ }).count()) === 0);
  await page.goto(`${process.env.UI_FLAG_OFF}${MODULE}`);
  await page.waitForTimeout(1500);
  check("frontend flag off: the module route does not render the module", (await page.getByTestId("descriptive-workspace").count()) === 0, page.url());
  await page.screenshot({ path: `${OUT}/12_frontend_flag_off.png`, fullPage: true });
  await close();
}
if (process.env.UI_BACKEND_OFF) {
  const { page, close } = await open({}, { base: process.env.UI_BACKEND_OFF, expectedHttpErrors: [/^403 /] });
  await page.getByTestId("descriptive-sample").selectOption("maize");
  const e = await page.getByTestId("descriptive-error").innerText({ timeout: 30000 });
  check("backend flag off (frontend on): server refuses with MODULE_DISABLED, shown to the user", /not enabled/i.test(e), e);
  check("backend flag off: no results or preview shown", (await page.getByTestId("descriptive-preview-dims").count()) === 0);
  await page.screenshot({ path: `${OUT}/13_backend_flag_off.png`, fullPage: true });
  await close();
}

await browser.close();
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ when: new Date().toISOString(), ui: UI, api: API, mode: "real app (auth guard, navigation, module route)", results }, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
