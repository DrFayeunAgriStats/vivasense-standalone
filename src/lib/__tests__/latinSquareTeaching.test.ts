import { expect, test } from "vitest";
import { analyse, parsePlots, sample } from "../latinSquareTeaching";
import fixtures from "./latinSquareTeachingFixtures.json";
test("validated 4x4 fixture and invalid structure",()=>{
  const rows=parsePlots(sample),result=analyse(rows,.05);
  expect(result.rows.map(x=>x.ss)).toEqual([157.25,2.25,391.25,7,557.75]);
  expect(Math.abs(result.pairs[2].p-9.950931466273794e-6)).toBeLessThan(1e-14);
  expect(()=>analyse(rows.slice(1),.05)).toThrow();
  expect(()=>analyse([...rows.slice(1),rows[1]],.05)).toThrow();
});
test("independent NumPy OLS and SciPy references across all seven square orders",()=>{
  for(const fixture of fixtures){
    const result=analyse(fixture.plots,.05);
    for(let i=0;i<3;i++)for(const [key,j] of [["ss",0],["f",1],["p",2]] as const){
      expect(Math.abs(result.rows[i][key]!-fixture.anova[i][j])).toBeLessThan(1e-9);
    }
    expect(Math.abs(result.rows[3].ss-fixture.sse)).toBeLessThan(1e-9);
    const reference:Record<string,number>={};
    let idx=0;
    for(let i=1;i<=fixture.n;i++)for(let j=i+1;j<=fixture.n;j++)reference[i+","+j]=fixture.ps[idx++];
    for(const pair of result.pairs){
      const key=[Number(pair.a),Number(pair.b)].sort((a,b)=>a-b).join(",");
      expect(Math.abs(pair.p-reference[key])).toBeLessThan(5e-12);
    }
  }
});
