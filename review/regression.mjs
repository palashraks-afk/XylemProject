import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {supplement,build,parse,exportRows,csv,active,eventKey,ref,unknown} from './site/model.mjs';
const p=JSON.parse(fs.readFileSync('review/site/packet.json'));
test('packet references and event identifiers',()=>{
  const rows=[...p.dec,...p.extra];
  assert.equal(rows.length,new Set(rows.map(eventKey)).size);
  for(const r of rows){
    assert.equal(parse(r.systems.join(' ')).length,r.systems.length);
    assert(r.systems.every(id=>/^CA\d{7}$/.test(id)));
    assert(r.page&&ref(r)&&r.question&&unknown(r)&&p.docs[r.source][2].startsWith('https://'));
  }
});
test('Huron treatment and tank stay distinct through checking, rejection and reassignment',()=>{
  const ids=['CA1010044','CA2700728'],key=build(p,ids)[0].links[0].key;
  for(const status of ['Checked','Reject','Reassign']){
    const result=build(p,ids,{[key]:{status,reason:'test',target:status==='Reassign'?ids[1]:undefined}},{[ids[0]]:['Separate issue']});
    assert.equal(result[0].links.length,2);
    assert.equal(result[0].links[1].r.event,'listed');
    assert.equal(result[0].links[1].status,'To review');
    assert.equal(result[1].links.length,Number(status==='Reassign'));
    assert(csv(p,result).includes('Separate issue'));
  }
});
test('all named beneficiaries, single event amounts, prior separated from revision',()=>{
  const cases=build(p,[...p.dec,...p.extra].flatMap(r=>r.systems)),rows=exportRows(p,cases);
  for(const r of [...p.dec,...p.extra]){
    const hits=rows.filter(x=>x.event_key===eventKey(r));
    assert.equal(hits.length,r.systems.length);
    assert.equal(hits.filter(x=>x.reported_usd_once!=null||x.estimate_usd_once!=null).length,Number(r.amount!=null));
  }
  assert.equal(rows.find(x=>x.reported_usd_once===5934260).prior_usd_once,2320000);
  assert.equal(rows.filter(x=>x.reported_usd_once===24507702).length,1);
});
test('partial O&M, TA and interim support do not close a case',()=>{
  const [d,l]=build(p,['CA3600086','CA3700924']);
  assert.deepEqual(d.links.map(x=>x.r.stage),['operations','TA']);
  assert.match(d.links[0].r.flag,/Partial/);
  assert.deepEqual(l.links.map(x=>x.r.stage),['interim','administrator','operations']);
  assert(l.links.every(active));
});
test('malformed, wrong-program and missing evidence never become matches',()=>{
  assert.throws(()=>parse('CA55100013'));
  assert.deepEqual(parse('ca1010044,CA1010044'),['CA1010044']);
  const [m,s,t]=build(p,['CA1010042','CA2700728','CA5510013']);
  assert(m.warning&&!m.links.length&&!s.links.length);
  assert.deepEqual(t.links.map(x=>x.r.event),['listed']);
  assert.match(t.links[0].r.flag,/different IDs/);
  assert.match(build(p,['CA3600025'])[0].links[0].r.flag,/new work plan/);
});
test('spreadsheet inputs are neutralized, blank evidence retained',()=>{
  const out=csv(p,build(p,['CA2700728'],{},{CA2700728:[' =1+2','a,"b"']}));
  assert(out.includes("' =1+2")&&out.includes('a,""b""')&&out.includes('Unknown'));
});
test('synthetic conflict on one project preserves both events without summing',()=>{
  const r=p.dec[0], packet={...p,dec:[r,{...r,source:'nov',amount:12,flag:'conflict'}],extra:[]};
  const rows=exportRows(packet,build(packet,r.systems));
  assert.deepEqual(rows.map(x=>x.reported_usd_once),[19424000,12]);
  assert.equal(rows[1].unknown,'conflict');
});
const combined=JSON.parse(fs.readFileSync(new URL('site/combined.json',import.meta.url)));
const full=supplement(p,combined);
test('all workbook links and estimates survive once per project, including conflicting flags',()=>{
  const out=exportRows(full,build(full,Object.keys(full.names))).filter(r=>r.sheet);
  assert.equal(out.length,214);
  assert.equal(out.filter(x=>x.estimate_usd_once!=null).length,129);
  assert.equal(out.filter(x=>x.sheet_row===50).length,2);
  assert.equal(out.find(x=>x.sheet_row===12).event,'list conflict');
  assert.equal(out.filter(x=>x.reported_usd_once!=null).length,0);
});
test('18 supplemental pairs in 14 systems retain every listed sibling after checking construction',()=>{
  const pairs=fs.readFileSync(new URL('paired.csv',import.meta.url),'utf8').trim().split(/\r?\n/).slice(1).map(s=>s.split(','));
  assert.equal(pairs.length,18);
  assert.equal(new Set(pairs.map(row=>row[0])).size,14);
  for(const [id,prior,num,listed] of pairs){
    const base=build(full,[id])[0].links.find(l=>l.r.project===prior&&l.r.stage==='construction');
    assert(base,id);
    const out=exportRows(full,build(full,[id],{[base.key]:{status:'Checked',reason:'QA'}}));
    assert(out.some(x=>x.project===prior&&x.status==='Checked'));
    assert(out.some(x=>x.project===listed&&x.sheet_row===+num&&x.status==='To review'&&x.question),id);
  }
});
test('separate EC program does not overwrite the combined list or add estimates',()=>{
  const out=exportRows(full,build(full,Object.keys(full.names)));
  const pajaro=out.find(r=>r.sheet_row===99);
  assert.equal(pajaro.fundable_flag,'No');
  assert.equal(pajaro.other_listing,'EC fundable list');
  assert.match(pajaro.additional_sources,/pdf#page=2/);
  assert.match(out.find(r=>r.sheet_row===89).unknown,/3,397,260/);
});
