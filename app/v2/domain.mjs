// EquiFlow local scope ledger. Frozen snapshot data is read-only.
export const VERSION = 1;
export const MODEL = 'scope-exact-v1';
export const STAGES = ['identified','scoping','feasibility','planning/design','application','agreement','construction','commissioning','completion/monitoring','on hold','canceled'];
export const KINDS = ['planning','interim water','treatment','distribution','storage','connection','source','operations','other'];
export const FUNDS = ['unknown','potential','applied','under review','awarded','executed/committed','disbursement','closed','withdrawn'];
export const TYPES = ['grant','loan','local contribution','principal forgiveness'];
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const isMoney = n => Number.isSafeInteger(n) && n >= 0 && n <= 1e12;
const nonempty = (s,max=500) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;
export const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
export function safeURL(s) { try { const u = new URL(s); return u.protocol==='https:' && !u.username && !u.password ? u.href : null; } catch { return null; } }
const year = y => Number.isInteger(y) && y >= 1900 && y <= 2200;
const assert = (v,m) => { if(!v) throw Error(m); };
const unique = xs => new Set(xs).size===xs.length;
const finite = (n,min=0,max=1e12) => typeof n==='number' && Number.isFinite(n)&&n>=min&&n<=max;
const validEvidence = e => e && safeURL(e.url) && (e.date===null||validDate(e.date)) && nonempty(e.label) && ['unverified','reviewed','historical review'].includes(e.state);
export function emptyStore(snapshotId, records) {
  return {version:VERSION,snapshotId,projects:records.records.map((r,i)=>({
    id:'legacy-'+r.systemId+'-'+i, name:r.scope, systems:[r.systemId], kind:r.stage==='interim'?'interim water':r.stage==='planning'?'planning':r.scope.toLowerCase().includes('consolidation')?'connection':'other',
    stage:r.stage==='construction'?'construction':r.stage==='planning'?'planning/design':'identified', stageBasis:'Historical review: '+r.stage, note:r.note,
    evidence:r.sources.map(s=>({...s,state:'historical review'})), cost:null, alternatives:[], excluded:false, readiness:[], reviewedOn:records.reviewedOn
  })),agreements:[],audit:[],scenarios:[],queue:[],views:[]};
}
export function validateStore(s, ids, snapshotId) {
  assert(s && s.version===VERSION && s.snapshotId===snapshotId,'Workspace version or snapshot mismatch.');
  for(const k of ['projects','agreements','audit','scenarios','queue','views']) assert(Array.isArray(s[k]),'Missing '+k);
  assert(s.projects.length<=10000 && s.agreements.length<=10000,'Workspace too large.');
  assert(unique(s.projects.map(p=>p.id)),'Duplicate project IDs.');
  const pids=new Set(s.projects.map(p=>p.id));
  for(const p of s.projects){
    assert(nonempty(p.id,100)&&nonempty(p.name,200)&&Array.isArray(p.systems)&&p.systems.length>0&&unique(p.systems)&&p.systems.every(id=>ids.has(id)),'Invalid project or system match.');
    assert(KINDS.includes(p.kind)&&STAGES.includes(p.stage)&&typeof p.excluded==='boolean'&&typeof p.note==='string','Invalid stage or scope.');
    assert(Array.isArray(p.evidence)&&p.evidence.every(validEvidence),'Invalid evidence.');
    assert(p.cost===null || (isMoney(p.cost.low)&&isMoney(p.cost.base)&&isMoney(p.cost.high)&&p.cost.low<=p.cost.base&&p.cost.base<=p.cost.high&&year(p.cost.year)&&p.cost.currency==='USD'&&safeURL(p.cost.source)),'Cost must have ordered USD range, price year and source.');
    assert(Array.isArray(p.alternatives)&&unique(p.alternatives.map(a=>a.id)),'Invalid alternatives.');
    for(const a of p.alternatives) assert(nonempty(a.id)&&nonempty(a.name,200)&&isMoney(a.capex)&&isMoney(a.opex)&&isMoney(a.renewal)&&isMoney(a.salvage)&&Number.isInteger(a.renewalYear)&&a.renewalYear>=0&&a.renewalYear<=100&&Number.isInteger(a.life)&&a.life>0&&a.life<=100&&year(a.year)&&safeURL(a.source),'Invalid alternative.');
    assert(Array.isArray(p.readiness)&&p.readiness.every(r=>nonempty(r.label)&&['unknown','reviewed','not met'].includes(r.state)&&typeof r.note==='string'),'Invalid readiness record.');
    if(p.outcomes!==undefined) assert(Array.isArray(p.outcomes)&&p.outcomes.every(o=>nonempty(o.measure)&&nonempty(o.unit)&&finite(o.baseline,-1e12,1e12)&&finite(o.followup,-1e12,1e12)&&validDate(o.date)&&safeURL(o.source)),'Invalid observed outcome.');
  }
  assert(unique(s.agreements.map(a=>a.id)),'Duplicate agreement IDs.');
  for(const a of s.agreements) {
    assert(nonempty(a.id,100)&&TYPES.includes(a.type)&&Array.isArray(a.revisions)&&a.revisions.length>0,'Invalid agreement.');
    let prev=0, priorDate='';
    for(const r of a.revisions){
      assert(Number.isInteger(r.seq)&&r.seq===prev+1&&isMoney(r.total)&&year(r.year)&&r.currency==='USD'&&FUNDS.includes(r.status)&&validDate(r.date)&&safeURL(r.source)&&typeof r.reviewed==='boolean'&&nonempty(r.reviewer,100),'Invalid agreement revision.');
      assert(Array.isArray(r.allocations)&&unique(r.allocations.map(x=>x.projectId))&&r.allocations.every(x=>pids.has(x.projectId)&&isMoney(x.amount)),'Invalid scope allocation.');
      assert(r.allocations.reduce((n,x)=>n+x.amount,0)<=r.total,'Shared agreement allocated above net total.');
      assert(r.date>=priorDate,'Revision effective dates must not decrease.');priorDate=r.date;prev=r.seq;
    }
  }
  assert(s.queue.every(id=>ids.has(id))&&unique(s.queue),'Invalid review queue.');
  assert(s.views.every(v=>v&&nonempty(v.name,80)&&v.filter&&typeof v.filter.query==='string'&&['all','failing','risk'].includes(v.filter.status)&&typeof v.filter.county==='string'&&['all','small','large'].includes(v.filter.size)&&['all','recorded','unknown'].includes(v.filter.evidence)&&['name','population','cost'].includes(v.filter.order)),'Invalid saved filter view.');
  assert(unique(s.scenarios.map(r=>r.scenarioHash)),'Duplicate scenario receipts.');
  for(const r of s.scenarios) {
    assert(r&&r.model===MODEL&&r.inputs?.snapshotId===snapshotId&&r.inputs?.model===MODEL&&isMoney(r.inputs.budget)&&Array.isArray(r.inputs.candidates)&&r.result&&Array.isArray(r.result.ids)&&isMoney(r.result.cost)&&r.result.cost<=r.inputs.budget&&finite(r.result.score)&&r.result.greedy&&Array.isArray(r.result.greedy.ids)&&/^[a-f0-9]{64}$/.test(r.scenarioHash)&&/^[a-f0-9]{64}$/.test(r.resultHash),'Invalid scenario receipt.');
    assert(r.inputs.candidates.every(c=>c&&nonempty(c.id)&&nonempty(c.name,200)&&Array.isArray(c.systems)&&c.finance&&(c.cost===null||isMoney(c.cost))&&finite(c.score)&&finite(c.population)),'Invalid scenario candidates.');
  }
  assert(s.audit.every(e=>e&&nonempty(e.id)&&nonempty(e.actor)&&nonempty(e.action)&&typeof e.at==='string'&&nonempty(e.rationale,1000)),'Invalid audit event.');
  return s;
}
// An agreement is a single stable identity and revisions are replacement balances, not additive awards.
export function finance(p, agreements, costCase='base') {
  let committed=0,pending=0,debt=0,unmatchedYear=0,unreviewed=0,unknown=0,matchedRecords=0;
  for(const a of agreements){
    const r=a.revisions.at(-1), x=r.allocations.find(x=>x.projectId===p.id);
    if(!x) continue;matchedRecords++;
    if(r.status==='withdrawn') continue;
    if(!r.reviewed){unreviewed+=x.amount;continue;}
    if(!p.cost||r.year!==p.cost.year){unmatchedYear+=x.amount;continue;}
    if(['executed/committed','disbursement'].includes(r.status)){
      committed+=x.amount; if(a.type==='loan')debt+=x.amount;
    } else if(['potential','applied','under review','awarded'].includes(r.status)) pending+=x.amount;
    else unknown+=x.amount; // closed and unknown require review
  }
  const cost=p.cost?.[costCase]??null;
  return {cost,committed,pending,debt,unmatchedYear,unreviewed,unknown,matchedRecords,gap:cost===null?null:Math.max(0,cost-committed),over:cost===null?null:Math.max(0,committed-cost)};
}
export function audit(store,actor,action,target,before,after,rationale) {
  assert(nonempty(actor,100)&&nonempty(rationale,1000),'Reviewer and rationale required.');
  store.audit.push({id:uid(),at:now(),actor,action,target,before,after,rationale});
}
export function lifecycle(a, rate, horizon) {
  assert(finite(rate,0,1)&&Number.isInteger(horizon)&&horizon>0&&horizon<=100,'Invalid lifecycle assumptions.');
  // One-time capex at t=0, annual O&M, scheduled renewal, salvage at horizon.
  assert(horizon<=a.life || (a.renewal>0 && a.renewalYear>0 && a.renewalYear<=a.life && horizon<=a.life+a.renewalYear),'Horizon exceeds documented service life / renewal coverage.');
  let pv=a.capex;
  for(let t=1;t<=horizon;t++) pv+=a.opex/(1+rate)**t;
  if(a.renewalYear>0&&a.renewalYear<=horizon) pv+=a.renewal/(1+rate)**a.renewalYear;
  pv-=a.salvage/(1+rate)**horizon;
  return {pv,annual:rate===0?pv/horizon:pv*rate/(1-(1+rate)**-horizon)};
}
export function debtPayment(principal, rate, years) {
  assert(isMoney(principal)&&finite(rate,0,1)&&Number.isInteger(years)&&years>0&&years<=100,'Invalid loan terms.');
  return rate===0?principal/years:principal*rate/(1-(1+rate)**-years);
}
export const canonical = v => v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
export async function hash(v){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(v)))),b=>b.toString(16).padStart(2,'0')).join('');}
export function scopeCandidates(store,systems,costCase,priceYear,eligibleStages) {
  const lookup=new Map(systems.map(s=>[s.id,s]));
  return store.projects.map(p=>{
    const f=finance(p,store.agreements,costCase);
    const members=p.systems.map(id=>lookup.get(id));
    const population=members.reduce((n,s)=>n+s.pop,0);
    const score=members.reduce((n,s)=>n+s.pop*(s.failing?1:.5),0);
    let reason=p.excluded?'Tracked/excluded scope':!eligibleStages.includes(p.stage)?'Stage not eligible':!p.cost?'Unknown scope cost':p.cost.year!==priceYear?'Price year differs':f.unmatchedYear||f.unreviewed||f.unknown?'Unresolved financing':f.gap===0?'No new financing gap':null;
    return {id:p.id,name:p.name,systems:p.systems,cost:f.gap,score,population,reason,finance:f};
  });
}
// Exact bounded enumeration, one scope per beneficiary system (conservative overlap guard).
// No national, multi-fund or multiyear interpretation; unknown cross-system overlap remains disclosed.
export function solveScopes(candidates,budget) {
  assert(isMoney(budget),'Invalid budget.');
  const pool=candidates.filter(c=>!c.reason).sort((a,b)=>a.id.localeCompare(b.id));
  assert(pool.every(c=>isMoney(c.cost)&&finite(c.score)&&c.cost>0&&Array.isArray(c.systems)&&c.systems.length),'Invalid candidate.');
  assert(pool.length<=20,'Exact local solver limited to 20 eligible scopes; narrow eligible stages or split review. No partial result.');
  let best={score:0,cost:0,ids:[]};
  const used=new Set();
  function walk(i,cost,score,ids){
    if(i===pool.length){
      if(score>best.score||(score===best.score&&cost<best.cost))best={score,cost,ids:[...ids]};
      return;
    }
    const c=pool[i]; walk(i+1,cost,score,ids);
    if(cost+c.cost<=budget&&!c.systems.some(id=>used.has(id))){
      c.systems.forEach(id=>used.add(id));ids.push(c.id);walk(i+1,cost+c.cost,score+c.score,ids);ids.pop();c.systems.forEach(id=>used.delete(id));
    }
  }
  walk(0,0,0,[]);
  let greedy={score:0,cost:0,ids:[]};used.clear();
  for(const c of pool.slice().sort((a,b)=>b.score/b.cost-a.score/a.cost||a.id.localeCompare(b.id))){
    if(c.score>0&&greedy.cost+c.cost<=budget&&!c.systems.some(id=>used.has(id))){greedy.cost+=c.cost;greedy.score+=c.score;greedy.ids.push(c.id);c.systems.forEach(id=>used.add(id));}
  }
  return {...best,greedy,status:'optimal (bounded single-fund model)',population:pool.filter(c=>best.ids.includes(c.id)).reduce((n,c)=>n+c.population,0),excluded:candidates.filter(c=>c.reason).map(c=>({id:c.id,reason:c.reason}))};
}
export function csvLine(xs){return xs.map(v=>{const s=String(v??'');return '"'+(/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s)?"'"+s:s).replaceAll('"','""')+'"';}).join(',');}
