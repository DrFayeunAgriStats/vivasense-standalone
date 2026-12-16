import { useState, useEffect } from "react";
import { API_BASE } from "@/services/apiConfig";
import { supabase } from "@/integrations/supabase/client";
import type { DatasetContext } from "@/types/geneticsUpload";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Cell = string | number | boolean | null;
type Row = Record<string, Cell>;
interface Result {
  order: number; observations: number; alpha: number; engine: string;
  anova: Row[]; treatment_means: Row[]; comparisons: Row[] | null;
  comparison_status: string; treatment_significant: boolean; result_digest: string;
  diagnostics: { observations: Row[]; shapiro_w: number | null; shapiro_p: number | null };
  limitations: string[];
}
const endpoint = API_BASE + "/anova/latin-square";
export function useLatinSquareAvailability() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint + "/status", {signal: controller.signal}).then(r => r.ok ? r.json() : null)
      .then(r => setAvailable(r?.enabled === true)).catch(() => {});
    return () => controller.abort();
  }, []);
  return available;
}
const fmt = (v: Cell | undefined) => v == null ? "—" : typeof v === "number" ? (v === 0 ? "0" : Math.abs(v) < .0001 ? v.toExponential(5) : Number(v.toPrecision(8)).toString()) : typeof v === "boolean" ? (v ? "Yes" : "No") : v;
function ResultsTable({rows}: {rows: Row[]}) {
  if (!rows.length) return null;
  const keys = Object.keys(rows[0]);
  return <div className="overflow-x-auto"><table className="w-full text-sm text-left">
    <thead><tr>{keys.map(k => <th key={k} className="p-2 border-b bg-muted/50">{k.replace(/_/g," ")}</th>)}</tr></thead>
    <tbody>{rows.map((r,i) => <tr key={i} className="border-b">{keys.map(k => <td className="p-2" key={k}>{fmt(r[k])}</td>)}</tr>)}</tbody>
  </table></div>;
}
async function post(path: string, body: unknown) {
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) throw new Error("Sign in to run Latin Square ANOVA.");
  const ac = new AbortController();
  const timeout = setTimeout(() => ac.abort(), 50000);
  try {
    const r = await fetch(endpoint + path, {method:"POST", signal:ac.signal, headers: {
      "Content-Type":"application/json", Authorization: "Bearer " + data.session.access_token
    }, body:JSON.stringify(body)});
    if (!r.ok) {
      const e = await r.json().catch(() => null);
      throw new Error(e?.detail?.message ?? "Analysis request failed. Please retry.");
    }
    return path === "/export/docx" ? await r.blob() : await r.json();
  } finally { clearTimeout(timeout); }
}

export function LatinSquarePanel({datasetContext}: {datasetContext: DatasetContext | null}) {
  const [columns,setColumns] = useState<string[]>([]);
  const [roles,setRoles] = useState({row:"", column:"", treatment:"", response:""});
  const [alpha,setAlpha] = useState(.05);
  const [method,setMethod] = useState("tukey");
  const [result,setResult] = useState<Result | null>(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [submitted,setSubmitted] = useState<object | null>(null);
  function clear() { setResult(null); setSubmitted(null); setError(""); }
  useEffect(() => {
    let active = true;
    setRoles({row:"",column:"",treatment:"",response:""}); clear(); setColumns([]);
    if (datasetContext && datasetContext.fileType !== "xls") {
      setBusy(true);
      post("/preview",{base64_content:datasetContext.base64Content,file_type:datasetContext.fileType})
        .then(r=>{if(active)setColumns(r.columns);})
        .catch(e=>{if(active)setError(e instanceof Error?e.message:"Could not read dataset.");})
        .finally(()=>{if(active)setBusy(false);});
    }
    return ()=>{active=false;};
  }, [datasetContext]);
  const valid = !!datasetContext && datasetContext.fileType !== "xls" &&
    Object.values(roles).every(v=>columns.includes(v)) && new Set(Object.values(roles)).size === 4;
  async function run() {
    if (!valid || !datasetContext) return;
    clear(); setBusy(true);
    const input = {base64_content:datasetContext.base64Content,file_type:datasetContext.fileType,...roles,alpha,mean_method:method};
    try {setResult(await post("/analyze",input));setSubmitted(input);}
    catch(e){setError(e instanceof Error ? e.message : "Analysis failed.");} finally {setBusy(false);}
  }
  async function report() {
    if (!result || !submitted) return;
    setBusy(true);setError("");
    try {
      const blob: Blob = await post("/export/docx",{analysis:submitted,expected_digest:result.result_digest});
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href=url; a.download="VivaSense_Latin_Square.docx"; a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(e) {setError(e instanceof Error ? e.message : "Export failed.");} finally {setBusy(false);}
  }
  return <div className="space-y-4">
    <Card><CardHeader><CardTitle>Latin Square Design (LSD)</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">One complete 4–10 treatment square; row and column blocking. R-backed, session-only analysis. Repeated squares and missing plots are not supported. Download the Word report before leaving.</p>
        {!datasetContext ? <p>Upload a CSV or XLSX dataset in the workspace first.</p> : <fieldset disabled={busy} className="space-y-4">
          <p className="text-sm">Using: {datasetContext.file.name}</p>
          {datasetContext.fileType==="xls" && <p>Convert your file to CSV or XLSX.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {(Object.keys(roles) as (keyof typeof roles)[]).map(k=><label key={k} className="text-sm capitalize">{k}<select className="block w-full border rounded p-2 bg-background" value={roles[k]} onChange={e=>{clear();setRoles(p=>({...p,[k]:e.target.value}));}}><option value="">Select column</option>{columns.map(c=><option key={c}>{c}</option>)}</select></label>)}
            <label className="text-sm">Significance level<select className="block w-full border rounded p-2 bg-background" value={alpha} onChange={e=>{clear();setAlpha(Number(e.target.value));}}>{[.01,.05,.1].map(a=><option key={a}>{a}</option>)}</select></label>
            <label className="text-sm">Mean separation<select className="block w-full border rounded p-2 bg-background" value={method} onChange={e=>{clear();setMethod(e.target.value);}}><option value="tukey">Tukey HSD</option><option value="protected_lsd">Protected Fisher LSD</option><option value="none">None</option></select></label>
          </div>
          <Button disabled={!valid || busy} onClick={run}>{busy ? "Processing…" : "Run Latin Square ANOVA"}</Button>
        </fieldset>}
        {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
    {result&&<Card><CardHeader><CardTitle>Latin Square results</CardTitle></CardHeader><CardContent className="space-y-4">
      <p>{result.order} × {result.order} square · {result.observations} observations · α = {result.alpha} · {result.engine}</p>
      <h3 className="font-semibold">ANOVA</h3><ResultsTable rows={result.anova}/>
      <p>{result.treatment_significant ? "Treatment differences are statistically significant." : "The treatment F test does not establish significant differences."}</p>
      <h3 className="font-semibold">Treatment means</h3><ResultsTable rows={result.treatment_means}/>
      <h3 className="font-semibold">Pairwise comparisons</h3>
      {result.comparisons ? <ResultsTable rows={result.comparisons}/> : <p>{result.comparison_status==="not_requested" ? "Not requested." : "Withheld because the treatment omnibus test is not significant."}</p>}
      <h3 className="font-semibold">Residual diagnostics</h3>
      <p>Shapiro–Wilk W: {fmt(result.diagnostics.shapiro_w)}; p: {fmt(result.diagnostics.shapiro_p)}</p>
      <ResultsTable rows={result.diagnostics.observations}/>
      <ul className="text-sm list-disc pl-5">{result.limitations.map(l=><li key={l}>{l}</li>)}</ul>
      <Button onClick={report} disabled={busy}>Download Word report</Button>
    </CardContent></Card>}
  </div>;
}
