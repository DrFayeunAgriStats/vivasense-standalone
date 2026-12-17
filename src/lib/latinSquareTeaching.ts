import { rangeNodes, rangeMasses } from "./latinSquareQuadrature.ts";
export type Plot = { row: string; column: string; treatment: string; response: number };
export const sample = "row,column,treatment,response\n1,1,A,18\n1,2,B,22\n1,3,C,25\n1,4,D,29\n2,1,B,25\n2,2,C,29\n2,3,D,35\n2,4,A,22\n3,1,C,31\n3,2,D,36\n3,3,A,23\n3,4,B,26\n4,1,D,41\n4,2,A,25\n4,3,B,29\n4,4,C,34";
export function parsePlots(raw: string): Plot[] {
  if (raw.length > 65536) throw new Error("Maximum input size is 64 KB.");
  const lines=raw.trim().split(/\r?\n/);
  const delimiter=lines[0].includes("\t")?"\t":",";
  if (lines[0].trim().toLowerCase()!==["row","column","treatment","response"].join(delimiter))
    throw new Error("Use the exact four-column header: row,column,treatment,response (or tab-separated).");
  if (lines.length>101) throw new Error("Maximum 100 observations.");
  return lines.slice(1).map((line,i)=>{
    const v=line.split(delimiter).map(x=>x.trim());
    if(v.length!==4 || v.some(x=>!x || x.includes('"') || x.length>100) || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v[3]))
      throw new Error("Invalid data at line "+(i+2)+". Quoted fields and missing values are not supported.");
    const response=Number(v[3]);
    if(!Number.isFinite(response)) throw new Error("Response must be finite.");
    return {row:v[0],column:v[1],treatment:v[2],response};
  });
}
function logGamma(z:number):number {
  const p=[676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,12.5073432786869,-0.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];
  if(z<.5) return Math.log(Math.PI)-Math.log(Math.sin(Math.PI*z))-logGamma(1-z);
  z-=1;let x=.99999999999980993;for(let i=0;i<p.length;i++)x+=p[i]/(z+i+1);
  const t=z+p.length-.5;return .5*Math.log(2*Math.PI)+(z+.5)*Math.log(t)-t+Math.log(x);
}
function betaCF(a:number,b:number,x:number):number {
  const tiny=1e-300;
  let c=1,d=1-(a+b)*x/(a+1);if(Math.abs(d)<tiny)d=tiny;
  d=1/d;let h=d;
  for(let m=1;m<=400;m++){
    let aa=m*(b-m)*x/((a+2*m-1)*(a+2*m));
    d=1+aa*d;if(Math.abs(d)<tiny)d=tiny;c=1+aa/c;if(Math.abs(c)<tiny)c=tiny;d=1/d;h*=d*c;
    aa=-(a+m)*(a+b+m)*x/((a+2*m)*(a+2*m+1));
    d=1+aa*d;if(Math.abs(d)<tiny)d=tiny;c=1+aa/c;if(Math.abs(c)<tiny)c=tiny;d=1/d;
    const change=d*c;h*=change;if(Math.abs(change-1)<3e-14)return h;
  }
  throw new Error("F probability did not converge.");
}
function betaI(x:number,a:number,b:number):number {
  if(x<=0)return 0;if(x>=1)return 1;
  const front=Math.exp(logGamma(a+b)-logGamma(a)-logGamma(b)+a*Math.log(x)+b*Math.log1p(-x));
  return x<(a+1)/(a+b+2)?front*betaCF(a,b,x)/a:1-front*betaCF(b,a,1-x)/b;
}
function fSurvival(f:number,a:number,b:number):number{
  return Math.max(0,Math.min(1,betaI(b/(b+a*f),b/2,a/2)));
}
// df is even for every Latin square order. For x below shape use the
// positive lower-gamma power series; otherwise use integer-shape complement.
function chiLower(x:number,df:number):number{
  if(x<=0)return 0;if(x===Infinity)return 1;
  const z=x/2,a=df/2;
  if(z<a+1){
    let term=1/a,sum=term;for(let i=1;i<500;i++){term*=z/(a+i);sum+=term;if(term<sum*1e-15)break;}
    return Math.min(1,Math.exp(a*Math.log(z)-z-logGamma(a))*sum);
  }
  if(z>700)return 1;
  let term=1,sum=1;for(let i=1;i<a;i++){term*=z/i;sum+=term;}
  return Math.max(0,1-Math.exp(-z)*sum);
}
export function tukeyP(q:number,n:number):number{
  if(q===0)return 1;if(q===Infinity)return 0;
  const df=(n-1)*(n-2),mass=rangeMasses[n-4];
  return Math.max(0,Math.min(1,mass.reduce((s,w,i)=>s+w*chiLower(df*(rangeNodes[i]/q)**2,df),0)));
}
function tukeyCritical(alpha:number,n:number):number{
  let lo=0,hi=8;while(tukeyP(hi,n)>alpha)hi*=2;
  for(let i=0;i<70;i++){const mid=(lo+hi)/2;if(tukeyP(mid,n)>alpha)lo=mid;else hi=mid;}
  return (lo+hi)/2;
}
export function analyse(plots: Plot[],alpha:number){
  if(![.01,.05,.1].includes(alpha))throw new Error("Select 1%, 5%, or 10% alpha.");
  const roles=["row","column","treatment"] as const;
  const levels=roles.map(k=>Array.from(new Set(plots.map(p=>p[k]))).sort());
  const n=levels[2].length;
  if(n<4||n>10||levels.some(l=>l.length!==n)||plots.length!==n*n)throw new Error("Require one complete balanced square with 4–10 treatments.");
  for(const [a,b] of [[0,1],[0,2],[1,2]]){
    const pairs=new Set(plots.map(p=>JSON.stringify([p[roles[a]],p[roles[b]]])));
    if(pairs.size!==n*n)throw new Error("Each row-column, row-treatment and column-treatment pair must occur exactly once.");
  }
  const grand=plots.reduce((s,p)=>s+p.response,0)/plots.length;
  const effects=roles.map((k,i)=>new Map(levels[i].map(l=>[l,plots.filter(p=>p[k]===l).reduce((s,p)=>s+(p.response-grand),0)/n])));
  const residuals=plots.map(p=>{const res=p.response-grand-effects[0].get(p.row)!-effects[1].get(p.column)!-effects[2].get(p.treatment)!;return {...p,residual:res,fitted:p.response-res};});
  const ss=effects.map(e=>n*Array.from(e.values()).reduce((s,v)=>s+v*v,0));
  const sse=residuals.reduce((s,r)=>s+r.residual**2,0),total=plots.reduce((s,r)=>s+(r.response-grand)**2,0);
  if(![...ss,sse,total].every(Number.isFinite)||total<=0||sse<=64*Number.EPSILON**2*total)
    throw new Error("Invalid or numerically zero error variance; inference is unavailable.");
  const dfe=(n-1)*(n-2),mse=sse/dfe;
  const anova=["Rows","Columns","Treatments"].map((source,i)=>{
    const ms=ss[i]/(n-1),f=ms/mse;if(!Number.isFinite(f))throw new Error("F statistic exceeds numerical limits.");
    return {source,df:n-1,ss:ss[i],ms,f,p:fSurvival(f,n-1,dfe)};
  });
  const rows=[...anova,{source:"Error",df:dfe,ss:sse,ms:mse,f:null,p:null},{source:"Total",df:n*n-1,ss:total,ms:null,f:null,p:null}];
  const means=levels[2].map(treatment=>({treatment,mean:grand+effects[2].get(treatment)!,n,se:Math.sqrt(mse/n)}));
  const seRange=Math.sqrt(mse/n),cutoff=tukeyCritical(alpha,n)*seRange;
  const pairs=means.flatMap((a,i)=>means.slice(i+1).map(b=>{
    const difference=a.mean-b.mean,p=tukeyP(Math.abs(difference)/seRange,n);
    return {a:a.treatment,b:b.treatment,difference,p,lower:difference-cutoff,upper:difference+cutoff,significant:p<alpha};
  }));
  return {n,alpha,rows,means,pairs,residuals};
}
