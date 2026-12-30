import fs from 'node:fs';
import assert from 'node:assert/strict';
import {queue,stemBaseline} from './site/join.mjs';
import {ref,citations} from './site/model.mjs';
const read=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8');
export const packet=JSON.parse(read('site/packet.json'));
export const labels=read('reference.csv').trim().split(/\r?\n/).slice(1).map(line=>{
  const [id,name,number,stage,event,page,amount,exception]=line.split(',');
  return {id,name,number,stage,event,page:+page,amount:amount?+amount:null,exception};
});
const legacy=JSON.parse(read('../app/funding-review-records.json'));
const demo=new Set([...legacy.records,...legacy.auditRecords].map(r=>r.systemId));
const systems=JSON.parse(read('../app/data/systems.json')).sort((a,b)=>a.id.localeCompare(b.id));
const truth=labels.filter(x=>!x.exception);
const positives=[...new Set(truth.map(t=>t.id))];
assert(positives.every(id=>!demo.has(id)));
const eligible=systems.filter(s=>!demo.has(s.id)&&!labels.some(t=>t.id===s.id));
const band=s=>s.lat<35?'south':s.lat<38?'central':'north';
const stratum=s=>band(s)+(s.conn<=500?' small':' larger');
const probes=[...new Set(eligible.map(stratum))].sort().map(k=>eligible.find(s=>stratum(s)===k));
assert.equal(probes.length,6);
export const ids=[...positives,...probes.map(s=>s.id)];
const matches=(a,b)=>a.id===b.id && a.number===b.number;
function rate(x,n) {
  if(!n) return null;
  const z=1.96,p=x/n,d=1+z*z/n,center=(p+z*z/(2*n))/d;
  const e=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/d;
  return [x,n,...[p,center-e,center+e].map(v=>+(v*100).toFixed(1))];
}
function run(join){
  const cases=join(ids,packet.dec);
  const predicted=cases.flatMap(({id,evidence})=>evidence.map(r=>({id,number:ref(r),r})));
  const missing=truth.filter(t=>!predicted.some(x=>matches(t,x)));
  const falseLinks=predicted.filter(x=>!truth.some(t=>matches(t,x)));
  const good=predicted.filter(x=>truth.some(t=>matches(t,x)));
  const stageErrors=[],citationErrors=[];
  for(const x of good){
    const t=truth.find(t=>matches(x,t)),s=citations(packet,x.r)[0];
    if(t.stage!==x.r.stage || t.event!==x.r.event) stageErrors.push(t);
    if(s.page!==t.page || s.locator!==t.number || x.r.amount!==t.amount ||
       s.url!=='https://www.waterboards.ca.gov/board_info/agendas/2026/dec/12012026-7edrpt.pdf#page='+t.page) citationErrors.push(t);
  }
  return {precision:rate(good.length,predicted.length),recall:rate(good.length,truth.length),
    inclusive:rate(good.length,truth.length+labels.filter(t=>t.exception==='malformed').length),
    stage:rate(good.length-stageErrors.length,good.length),source:rate(good.length-citationErrors.length,good.length),
    missing:missing.map(t=>t.id+' '+t.number),falseLinks,stageErrors,citationErrors,
    unresolved:cases.filter(c=>!c.evidence.length).map(c=>c.id)};
}
const explicit=run(queue),stem=run(stemBaseline);
const anchors=positives.map(id=>systems.find(s=>s.id===id)).filter(Boolean);
const paired=positives.filter(id=>truth.filter(t=>t.id===id).length>1&&truth.some(t=>t.id===id&&t.stage==='construction'));
const report={format:'[correct, denominator, percent, Wilson low %, high %]',explicit,stem,
  coverage:anchors.map(s=>[s.id,stratum(s),s.conn]),probes:probes.map(s=>[s.id,stratum(s),s.conn]),
  exceptions:labels.filter(t=>t.exception),multiScope:paired};
if(process.argv.includes('--record'))fs.writeFileSync(new URL('results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
else assert.deepEqual(report,JSON.parse(read('results.json')));
console.log(JSON.stringify(report,null,2));
