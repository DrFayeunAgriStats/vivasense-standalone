import { useState } from "react";
import { Link } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { analyse, parsePlots, sample } from "@/lib/latinSquareTeaching";

const fmt = (x:number|null) => x===null?"—":x===0?"0":Math.abs(x)<.0001?x.toExponential(5):Number(x.toPrecision(7)).toString();
export default function LatinSquareTeaching(){
  const [data,setData]=useState(sample);
  const [alpha,setAlpha]=useState(.05);
  const [result,setResult]=useState<ReturnType<typeof analyse>|null>(null);
  const [error,setError]=useState("");
  function run(){
    setResult(null);setError("");
    try {setResult(analyse(parsePlots(data),alpha));}
    catch(e){setError(e instanceof Error?e.message:"Analysis failed.");}
  }
  function change(v:string){setData(v);setResult(null);setError("");}
  const tableClass="w-full border-collapse text-sm text-left [&_th]:p-2 [&_td]:p-2 [&_tr]:border-b [&_th]:bg-muted/50";
  return <Layout>
    <main className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
      <Link to="/workspace" className="text-sm text-primary underline">Back to Research Workspace</Link>
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">Latin Square Design ANOVA</h1>
        <p className="text-sm font-medium text-amber-700">Classroom preview — not the released research module</p>
        <p className="text-muted-foreground">Explore one complete 4–10 treatment Latin square, with row and column blocking, treatment means and Tukey HSD. Calculations stay in this browser; no dataset is saved or sent to the server. The governed R workflow and report exports are not available in this preview.</p>
      </header>
      <section className="rounded-xl border bg-card p-4 space-y-4">
        <h2 className="font-semibold text-lg">Data and analysis settings</h2>
        <p className="text-sm text-muted-foreground">Paste CSV or tab-separated data with the header row,column,treatment,response. Use one finite numeric response per plot, no missing or duplicate plots, and one treatment per row and column. Quoted labels are not supported.</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="rounded-md border px-3 py-2 text-sm" onClick={()=>change(sample)}>Load 4 × 4 sample</button>
          <label className="text-sm">Open CSV or TSV <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="block max-w-full text-sm" onChange={async e=>{
            const f=e.target.files?.[0];if(!f)return;
            if(f.size>65536){setResult(null);setError("Maximum file size is 64 KB.");return;}
            try{change(await f.text());}catch{setResult(null);setError("Could not read file.");}
          }}/></label>
        </div>
        <label className="block text-sm font-medium" htmlFor="latin-data">Plot observations</label>
        <textarea id="latin-data" spellCheck={false} rows={12} value={data} onChange={e=>change(e.target.value)} className="w-full rounded-md border bg-background p-3 font-mono text-sm"/>
        <div className="flex flex-wrap items-center gap-4">
          <label className="text-sm">Significance level α <select value={alpha} onChange={e=>{setAlpha(Number(e.target.value));setResult(null);setError("");}} className="rounded-md border bg-background ml-2 px-3 py-2"><option value={.01}>0.01</option><option value={.05}>0.05</option><option value={.1}>0.10</option></select></label>
          <button type="button" onClick={run} className="rounded-md bg-primary text-primary-foreground px-5 py-2 font-medium">Run Latin Square ANOVA</button>
        </div>
        {error&&<p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      </section>
      {result&&<>
        <section className="rounded-xl border bg-card p-4 space-y-3">
          <h2 className="font-semibold text-lg">ANOVA table</h2>
          <p className="text-sm text-muted-foreground">{result.n} treatments · {result.n**2} plots · α = {result.alpha}. Additive fixed-effects model: response = row + column + treatment + error.</p>
          <div className="overflow-x-auto"><table className={tableClass}><thead><tr>{["Source","df","SS","MS","F","p-value"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{result.rows.map(r=><tr key={r.source}><td className="font-medium">{r.source}</td><td>{r.df}</td><td>{fmt(r.ss)}</td><td>{fmt(r.ms)}</td><td>{fmt(r.f)}</td><td>{fmt(r.p)}</td></tr>)}</tbody></table></div>
          <p className="text-sm font-medium">{result.rows[2].p!<result.alpha?"Treatment differences are statistically significant.":"The treatment F test does not establish significant differences."}</p>
          <p className="text-sm text-muted-foreground">Error df = (t−1)(t−2); all treatment and blocking F-tests use the same residual mean square.</p>
        </section>
        <section className="rounded-xl border bg-card p-4 space-y-3">
          <h2 className="font-semibold text-lg">Treatment means</h2>
          <div className="overflow-x-auto"><table className={tableClass}><thead><tr><th>Treatment</th><th>n</th><th>Mean</th><th>SE</th></tr></thead><tbody>{result.means.map(r=><tr key={r.treatment}><td>{r.treatment}</td><td>{r.n}</td><td>{fmt(r.mean)}</td><td>{fmt(r.se)}</td></tr>)}</tbody></table></div>
        </section>
        <section className="rounded-xl border bg-card p-4 space-y-3">
          <h2 className="font-semibold text-lg">Tukey HSD pairwise comparisons</h2>
          <p className="text-sm text-muted-foreground">Familywise-adjusted p-values and {100*(1-result.alpha)}% simultaneous confidence intervals.</p>
          <div className="overflow-x-auto"><table className={tableClass}><thead><tr>{["Comparison","Difference","Adjusted p","Lower","Upper","Significant"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{result.pairs.map((r,i)=><tr key={i}><td>{r.a} − {r.b}</td><td>{fmt(r.difference)}</td><td>{fmt(r.p)}</td><td>{fmt(r.lower)}</td><td>{fmt(r.upper)}</td><td>{r.significant?"Yes":"No"}</td></tr>)}</tbody></table></div>
        </section>
        <section className="rounded-xl border bg-card p-4 space-y-3">
          <h2 className="font-semibold text-lg">Residuals</h2>
          <p className="text-sm text-muted-foreground">Inspect residuals for variance and distribution assumptions. Interactions, repeated squares and missing plots are outside this preview.</p>
          <div className="overflow-x-auto max-h-72"><table className={tableClass}><thead><tr>{["Row","Column","Treatment","Observed","Fitted","Residual"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{result.residuals.map((r,i)=><tr key={i}><td>{r.row}</td><td>{r.column}</td><td>{r.treatment}</td><td>{fmt(r.response)}</td><td>{fmt(r.fitted)}</td><td>{fmt(r.residual)}</td></tr>)}</tbody></table></div>
        </section>
      </>}
    </main>
  </Layout>;
}
