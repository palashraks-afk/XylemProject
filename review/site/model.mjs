import {queue} from './join.mjs';
// Keep the evaluation packet immutable. Attach the later list at display time.
export function supplement(packet,combined){
  const prior = new Map(packet.extra.filter(r=>r.source==='list').map(r=>[r.project,r]));
  const listings=combined.rows.map(row=>{
    const old=prior.get(row.project);
    if(!old)return {...row};
    if(old.amount!==row.amount||old.systems.join()!==row.systems.join())
      throw Error('Reconcile changed listing '+row.project);
    prior.delete(row.project);
    return {...row,question:old.question,flag:[row.flag,old.flag].filter(Boolean).join(' '),
      also:[['list',old.page,old.project],...(old.also??[])]};
  });
  for(const row of listings){
    const ec=packet.ec[row.project];
    if(!ec)continue;
    row.also=[...(row.also??[]),['ec',ec.page,row.project+' • also on the EC fundable list']];
    row.flag=[row.flag,'Separate emerging contaminants fundable listing.',
      ec.estimate===row.amount?'':'EC estimate $'+ec.estimate.toLocaleString('en-US')+' differs. Verify cost basis and scope before use.'].filter(Boolean).join(' ');
    row.otherProgram='EC fundable list';
  }
  const extra=[...packet.extra.filter(r=>r.source!=='list'),...prior.values(),...listings];
  return {...packet,version:packet.version+'-combined',docs:{...packet.docs,combined:combined.source},
    names:{...Object.fromEntries(extra.flatMap(r=>r.systems).map(id=>[id,'Confirm identity'])),...combined.names,...packet.names},extra};
}
export const valid = id => /^CA\d{7}$/.test(id);
export function parse(text) {
  const ids = [...new Set(text.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
  if (!ids.length) throw Error('Enter at least one system ID.');
  const bad = ids.filter(id => !valid(id));
  if (bad.length) throw Error('Check these IDs (CA + seven digits) — ' + bad.join(', '));
  return ids;
}
export const ref = r => r.project || r.workPlan || r.agreement;
export const eventKey = r => [r.source,r.page,ref(r)].join('/');
export const citation = (packet,source,page,locator) => {
  const [date,title,url,period] = packet.docs[source];
  const sheet = source==='combined'?'Grant-PF FL & CL':'';
  return {date,title,period,locator,sheet,url:sheet?url:url+'#page='+page,page};
};
export function citations(packet,r) {
  return [citation(packet,r.source,r.page,ref(r)),...(r.also??[]).map(a=>citation(packet,...a))];
}
export function unknown(r) {
  if (r.source==='combined') return [r.flag,'List status alone does not establish execution or final cost.'].filter(Boolean).join(' ');
  if (r.flag) return r.flag;
  if (r.event==='listed') return 'Listing alone leaves execution and final cost unknown.';
  if (r.stage==='TA') return 'Construction financing is a separate question.';
  if (['operations','interim','administrator'].includes(r.stage)) return 'Permanent financing and present service are unverified.';
  if (r.stage==='planning') return 'Construction readiness and financing are unverified.';
  return 'Completion, current scope and other needs are unverified.';
}
export function build(packet,ids,edits={},needs={}) {
  const rows = [...packet.dec,...packet.extra];
  const result = queue(ids,rows).map(({id,evidence})=>({
    id, name:packet.names[id] || 'Unverified identity', warning:packet.warnings[id],
    needs:needs[id]??[], links:evidence.map(r=>{
      const key=id+'/'+eventKey(r);
      const edit=edits[key]??{status:'To review',reason:''};
      return {key,r,...edit,original:id};
    })
  }));
  // Retain the disputed link and create a visibly provisional link on the target.
  for(const item of result) for(const link of [...item.links]){
    if (link.status!=='Reassign') continue;
    const target=result.find(t=>t.id===link.target);
    if (target && !target.links.some(l=>eventKey(l.r)===eventKey(link.r)))
      target.links.push({...link,status:'Proposed link',proposed:true});
  }
  return result;
}
export const active = link => !['Reject','Reassign'].includes(link.status);
export const fallback = 'Which current drinking-water scope and signed agreement, if any, can the system provide?';
export function exportRows(packet,cases) {
  const rows=[],seen=new Set();
  for (const c of cases) {
    const base={packet:packet.version,system_id:c.id,name:c.name};
    const warning=c.warning?citation(packet,...c.warning):null;
    if (!c.links.some(active)) rows.push({...base,type:'gap',status:'Unknown',question:fallback,
      unknown:'No accepted evidence in this packet. Funding may exist.'});
    if(warning) rows.push({...base,type:'excluded lead',status:'Wrong program',source_url:warning.url,
      source_date:warning.date,pdf_page:warning.page,reason:warning.locator});
    for (const note of c.needs) rows.push({...base,type:'reviewer question',status:'Follow up',question:note});
    for(const l of c.links) {
      const r=l.r,[s,...other]=citations(packet,r);
      const key=eventKey(r);
      // No portfolio totals. Each reported figure is written once per distinct source event.
      const first=active(l)&&!seen.has(key);
      if(first) seen.add(key);
      rows.push({...base,type:'source link',status:l.status,reason:l.reason,
        original_id:l.original,proposed_id:l.target,source_beneficiaries:r.systems.join(' | '),
        disputed_ids:r.rawExceptions?.join(' | '),event_key:key,project:r.project,
        agreement:r.agreement,work_plan:r.workPlan,stage:r.stage,event:r.event,scope:r.scope,
        other_listing:r.otherProgram,applicant:r.applicant,fundable_flag:r.fundable,fiscal_year:r.fiscal,list_added:r.added,
        sheet:s.sheet,sheet_row:s.sheet?s.page:null,raw_beneficiaries:r.rawIds,
        amount_basis:r.kind,estimate_usd_once:first&&r.kind==='estimate'?r.amount:null,
        reported_usd_once:first&&r.kind!=='estimate'?r.amount:null,prior_usd_once:first?r.prior:null,
        change_usd_once:first?r.change:null,shared:r.systems.length>1,
        action_period:s.period,source_date:s.date,pdf_page:s.sheet?null:s.page,source_url:s.url,row:s.locator,
        additional_sources:other.map(o=>[o.locator,o.date,o.url].join(' ')).join(' | '),
        unknown:unknown(r),question:active(l)?r.question:'Verify disputed link before using.'});
    }
  }
  return rows;
}
const fields='packet system_id name type status reason original_id proposed_id source_beneficiaries disputed_ids event_key project agreement work_plan stage event scope other_listing applicant fundable_flag fiscal_year list_added sheet sheet_row raw_beneficiaries amount_basis estimate_usd_once reported_usd_once prior_usd_once change_usd_once shared action_period source_date pdf_page source_url row additional_sources unknown question'.split(' ');
function cell(v) {
  const raw=String(v??'');
  const safe=/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(raw)?"'"+raw:raw;
  return '"'+safe.replaceAll('"','""')+'"';
}
export function csv(packet,cases) {
  return '\uFEFF'+[fields,...exportRows(packet,cases).map(row=>fields.map(k=>row[k]))]
    .map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
