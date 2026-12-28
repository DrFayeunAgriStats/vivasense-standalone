import { useEffect, useState } from "react";
import { API_BASE } from "@/services/apiConfig";
import { supabase } from "@/integrations/supabase/client";
import { fileToBase64 } from "@/lib/geneticsUploadApi";
import type { DatasetContext } from "@/types/geneticsUpload";
import { Button } from "@/components/ui/button";

const modules = {
  alpha: { path: "/anova/alpha-lattice", title: "Alpha-lattice ANOVA", scope: "One trial with replicated incomplete blocks. Retain missing plots as rows with blank responses." },
  augmented: { path: "/anova/augmented-block", title: "Augmented block ANOVA", scope: "One trial with repeated checks and unreplicated test entries. Use unique entry names." },
  blup: { path: "/genetics/genotype-prediction", title: "Genotype prediction (BLUP)", scope: "One trial with random genotypes. Choose the design used in the field. Predictions and ranks depend on the fitted model." },
};
type Kind = keyof typeof modules;
type Dataset = Pick<DatasetContext, "file" | "fileType" | "base64Content">;
type Row = Record<string, unknown>;
type Output = Row & {result_digest: string};
const sampleFiles = {alpha: "alpha-lattice", augmented: "augmented-block", blup: "rcbd"};
const control = "block w-full rounded-md border bg-background p-2 mt-1 text-sm";
const label = (key: string) => key.replace(/_/g," ").replace(/\banova\b/g,"ANOVA").replace(/\bblup\b/g,"BLUP")
  .replace(/^./, c => c.toUpperCase());

export function useDesignAvailable(kind: Kind) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    fetch(API_BASE + modules[kind].path + "/status", { signal: ac.signal, cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(s => { if (!ac.signal.aborted) setEnabled(s?.enabled === true && s?.auth_required === true); })
      .catch(() => {});
    return () => ac.abort();
  }, [kind]);
  return enabled;
}

async function request(kind: Kind, route: string, body: object, signal?: AbortSignal) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in to analyse a dataset.");
  const r = await fetch(API_BASE + modules[kind].path + route, {
    method: "POST", signal: signal ?? AbortSignal.timeout(155000),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const e = await r.json().catch(() => null);
    throw new Error(e?.detail?.message ?? "Request failed. Please check your file and try again.");
  }
  return route.startsWith("/export/") ? r.blob() : r.json();
}

function display(v: unknown, k: string) {
  if (v == null) return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v !== "number") return String(v);
  if (/^p($|_value|_kr|_one_sided|_holm|_bh|_all_checks)/.test(k) && v < .001) return "< 0.001";
  return String(Number(v.toPrecision(8)));
}

function Table({rows}: {rows: Row[]}) {
  const [page,setPage] = useState(0);
  const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
  const start = page * 25;
  return <div className="space-y-2">
    <div className="overflow-auto max-h-96"><table className="text-sm text-left w-full">
      <thead className="sticky top-0 bg-muted"><tr>{keys.map(k =>
        <th className="px-3 py-2 whitespace-nowrap" key={k}>{label(k)}</th>)}</tr></thead>
      <tbody>{rows.slice(start,start+25).map((row,i) => <tr key={i} className="border-b">
        {keys.map(k => <td className="px-3 py-2 tabular-nums align-top" key={k}><Value v={row[k]} name={k}/></td>)}
      </tr>)}</tbody>
    </table></div>
    {rows.length > 25 && <div className="flex items-center gap-3 text-xs">
      <Button size="sm" variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>
      {start+1}–{Math.min(start+25,rows.length)} of {rows.length}
      <Button size="sm" variant="outline" disabled={start+25>=rows.length} onClick={()=>setPage(page+1)}>Next</Button>
    </div>}
  </div>;
}

function Value({v,name}: {v: unknown; name: string}) {
  if (Array.isArray(v)) {
    if (!v.length) return <span>None</span>;
    if (v.every(x => x && typeof x === "object" && !Array.isArray(x))) return <Table rows={v}/>;
    return <ul className="list-disc pl-5">{v.map((x,i)=><li key={i}><Value v={x} name={name}/></li>)}</ul>;
  }
  if (v && typeof v === "object") return <dl className="space-y-2">{Object.entries(v).map(([k,x])=>
    <div key={k} className="border-b py-1"><dt className="font-medium">{label(k)}</dt>
      <dd><Value v={x} name={k}/></dd></div>)}</dl>;
  return <span className="break-words">{display(v,name)}</span>;
}

function Results({result}: {result: Output}) {
  const priority = ["status","message","warnings","limitations","design","anova_genotype_adjusted","anova_treatment_adjusted","predictions","adjusted_means"];
  const keys = [...new Set([...priority,...Object.keys(result)])].filter(k =>
    !["result_digest","engine","response_name"].includes(k) && result[k]!=null);
  return <section className="space-y-3 text-sm">
    <h3 className="text-lg font-semibold">Results for {String(result.response_name)}</h3>
    <p>{String(result.engine)}</p>
    {keys.map(k => priority.slice(0,4).includes(k)
      ? <div key={k} className="bg-muted p-3 rounded-md"><strong>{label(k)}</strong> <Value v={result[k]} name={k}/></div>
      : <details key={k} open={priority.includes(k)} className="rounded-md border p-3">
          <summary className="cursor-pointer font-semibold mb-2">{label(k)}</summary>
          <Value v={result[k]} name={k}/>
        </details>)}
  </section>;
}

export function DesignPanel({kind,datasetContext}: {kind: Kind; datasetContext: DatasetContext | null}) {
  const [local,setLocal] = useState<Dataset|null>(null);
  const [reading,setReading] = useState(false);
  const [error,setError] = useState("");
  async function load(file?:File) {
    if (!file) return;
    setLocal(null); setReading(true); setError("");
    try {
      const ext=file.name.split(".").pop()?.toLowerCase();
      if (ext!=="csv" && ext!=="xlsx") throw new Error("Choose a CSV or XLSX file.");
      if(file.size>1572800) throw new Error("Use a file smaller than 1.5 MiB.");
      setLocal({file, fileType:ext, base64Content:await fileToBase64(file)});
    } catch(e) {setError(e instanceof Error ? e.message : "File could not be read.");}
    finally {setReading(false);}
  }
  const source=local ?? datasetContext;
  return <section className="space-y-4 min-w-0 rounded-lg border p-4 md:p-6">
    <h2 className="text-xl font-semibold">{modules[kind].title}</h2>
    <p className="text-sm">{modules[kind].scope} Results are session-only. Download reports before leaving.</p>
    <a className="text-sm underline text-primary" download href={"/samples/vs-"+sampleFiles[kind]+".csv"}>Download example CSV</a>
    <label className="block text-sm">Use a file for this analysis only
      <input className={control} type="file" accept=".csv,.xlsx" disabled={reading} onChange={e=>{void load(e.target.files?.[0]);e.target.value="";}}/>
    </label>
    {local && <Button variant="outline" size="sm" onClick={()=>{setLocal(null);setError("");}}>Clear local file</Button>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {!reading && !error && source && (source.fileType==="xls" ? <p>Save your file as CSV or XLSX to continue.</p> :
      <Analysis key={kind+source.base64Content} kind={kind} source={source}/>)}
  </section>;
}

function Analysis({kind,source}: {kind: Kind; source: Dataset}) {
  const [columns,setColumns]=useState<string[]>([]);
  const [rows,setRows]=useState(0);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const [roles,setRoles]=useState<Record<string,string>>({});
  const [design,setDesign]=useState("rcbd");
  const [alpha,setAlpha]=useState("0.05");
  const [method,setMethod]=useState("tukey");
  const [genetic,setGenetic]=useState(false);
  const [direction,setDirection]=useState("higher");
  const [percent,setPercent]=useState("5");
  const [checks,setChecks]=useState("");
  const [finished,setFinished]=useState<{input:object; output:Output}|null>(null);
  const {base64Content,fileType}=source;
  useEffect(()=>{
    const ac=new AbortController();
    request(kind,"/preview",{base64_content:base64Content,file_type:fileType},ac.signal)
      .then(r=>{if(!ac.signal.aborted){setColumns(r.columns);setRows(r.observations);}})
      .catch(e=>{if(!ac.signal.aborted)setError(e.message);})
      .finally(()=>{if(!ac.signal.aborted)setBusy(false);});
    return ()=>ac.abort();
  },[kind,base64Content,fileType]);
  const augmented=kind==="augmented" || (kind==="blup" && design==="augmented");
  const fields=kind==="alpha"?["replicate","block","genotype","response"]:
    kind==="augmented"?["block","entry","response"]:
    [...(augmented?[]:["rep"]),...(design==="rcbd"?[]:["block"]),"genotype","response"];
  const checkList=checks.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const valid=fields.every(k=>columns.includes(roles[k])) && new Set(fields.map(k=>roles[k])).size===fields.length &&
    (kind==="alpha" || (Number(percent)>=.1 && Number(percent)<=50)) &&
    (!augmented || (new Set(checkList).size===checkList.length && checkList.length<=50 &&
       (checkList.length>=2 || (kind==="augmented" && checkList.length===0))));
  async function submit(format?: "docx"|"xlsx") {
    setBusy(true); setError("");
    try {
      if (format && finished) {
        const blob=await request(kind,"/export/"+format,{analysis:finished.input,expected_digest:finished.output.result_digest});
        const url=URL.createObjectURL(blob);
        const a=document.createElement("a");a.href=url;a.download="VivaSense_"+kind+"."+format;a.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
      } else if (!format && valid) {
        setFinished(null);
        const input={
          base64_content:base64Content,file_type:fileType,
          ...Object.fromEntries(fields.map(k=>[k,roles[k]])),
          ...(kind!=="blup"?{alpha:Number(alpha)}:{design}),
          ...(kind==="alpha"?{mean_method:method,genetic}:{direction,selection_proportion:Number(percent)/100}),
          ...(augmented?{checks:checkList}:{}),
        };
        const output=await request(kind,"/analyze",input);
        if(!output?.result_digest) throw new Error("Incomplete response. Please rerun the analysis.");
        setFinished({input,output});
      }
    } catch(e) {setError(e instanceof Error?e.message:"Please retry.");}
    finally {setBusy(false);}
  }
  return <div className="space-y-4">
    <p className="text-sm break-all">{source.file.name} {rows>0 && " · "+rows+" plots"}</p>
    {columns.length>0 && <fieldset disabled={busy} onChange={()=>{setFinished(null);setError("");}} className="space-y-4 min-w-0 text-sm">
      {kind==="blup" && <label className="block">Field design<select className={control} value={design} onChange={e=>{setDesign(e.target.value);setRoles({});}}>
        <option value="rcbd">Randomised complete block (RCBD)</option><option value="alpha_lattice">Alpha-lattice</option><option value="augmented">Augmented block</option>
      </select></label>}
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(k=><label key={k}>{k==="rep"?"Replicate":label(k)}
          <select className={control} value={roles[k]??""} onChange={e=>setRoles({...roles,[k]:e.target.value})}>
            <option value="">Select column</option>{columns.map(c=><option key={c} value={c}>{c}</option>)}
          </select></label>)}
        {kind!=="blup" && <label>Significance level (α)<select className={control} value={alpha} onChange={e=>setAlpha(e.target.value)}>
          {["0.01","0.05","0.1"].map(x=><option key={x}>{x}</option>)}</select></label>}
        {kind==="alpha"?<>
          <label>Mean comparison<select className={control} value={method} onChange={e=>setMethod(e.target.value)}>
            <option value="tukey">Tukey HSD</option><option value="lsd">Fisher LSD</option><option value="none">None</option></select></label>
          <label><input type="checkbox" checked={genetic} onChange={e=>setGenetic(e.target.checked)}/> Estimate heritability</label>
        </>:<>
          <label>Selection direction<select className={control} value={direction} onChange={e=>setDirection(e.target.value)}>
            <option value="higher">Higher values preferred</option><option value="lower">Lower values preferred</option></select></label>
          <label>Selection percentage (0.1–50)<input className={control} type="number" min=".1" max="50" step="any" value={percent} onChange={e=>setPercent(e.target.value)}/></label>
        </>}
      </div>
      {augmented && <label className="block">Check names, one per line (2–50){kind==="augmented" && " or leave blank for automatic detection"}
        <textarea className={control} value={checks} onChange={e=>setChecks(e.target.value)} placeholder={"CHK-A\nCHK-B"}/></label>}
      <p className="text-muted-foreground">Choose a different column for each role.</p>
      <Button disabled={!valid || busy} onClick={()=>submit()}>Run analysis</Button>
    </fieldset>}
    {busy && <p role="status">Processing…</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {finished && <>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy} onClick={()=>submit("docx")}>Download Word</Button>
        <Button variant="outline" disabled={busy} onClick={()=>submit("xlsx")}>Download Excel</Button>
      </div>
      <Results result={finished.output}/>
    </>}
  </div>;
}
