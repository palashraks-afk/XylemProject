import {supplement,active,build,citations,citation,csv,fallback,parse,ref,unknown,valid} from './model.mjs';
const $=id=>document.getElementById(id);
const el=(tag,text='',cls='')=>{
  const node=document.createElement(tag);
  node.textContent=text; node.className=cls; return node;
};
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
const samples='CA1010044 CA2710020 CA5010008 CA3600086 CA1500296 CA1500289 CA5510003 CA2000611 CA1010042 CA2700728';
let packet,state,cases;
function source(s) {
  const a=el('a',s.title+' · '+(s.date?s.date+' · ':'')+(s.sheet?'row ':'PDF p. ')+s.page+' · '+s.locator+' ↗');
  a.href=s.url; a.target='_blank'; a.rel='noreferrer'; return a;
}
function save(message='Saved in this tab.') {
  try{sessionStorage.setItem('equiflow:'+packet.version,JSON.stringify(state));}
  catch{message='Browser storage unavailable. Export before refreshing.';}
  $('message').textContent=message;
}
function menu(){
  const nav=$('systems'),q=$('search').value.trim().toLowerCase();
  nav.replaceChildren();
  for(const c of cases.filter(x=>(x.id+' '+x.name).toLowerCase().includes(q))){
    const b=el('button',c.name.includes('confirm identity')?'Confirm identity':c.name),line=el('small',c.id),n=c.links.filter(active).length;
    line.append(el('span',n?n+' linked':'Unknown')); b.append(line);
    b.setAttribute('aria-current',String(c.id===state.focus));
    b.onclick=()=>{state.focus=c.id; save(''); render(); $('detail').focus({preventScroll:innerWidth>760});};
    nav.append(b);
  }
  if(!nav.childElementCount)nav.append(el('p','No matching systems.','pad'));
}
function edit(c,l){
  const box=el('details'),form=el('form'),choice=el('select'),target=el('input'),note=el('textarea');
  const title=el('summary','Review or correct link');
  ['To review','Follow up','Checked','Reject','Reassign'].forEach(x=>choice.add(new Option(x,x)));
  choice.value=l.status; choice.setAttribute('aria-label','Review status');
  target.placeholder='Correct PWSID'; target.setAttribute('aria-label','Correct PWSID'); target.value=l.target??'';
  note.placeholder='Reason, source or next step';note.value=l.reason;note.maxLength=1000;
  note.setAttribute('aria-label','Review reason');
  const info=el('p',''),err=el('p');err.setAttribute('role','alert');
  choice.onchange=()=>{
    target.hidden=choice.value!=='Reassign';note.required=choice.value!=='To review';
    info.textContent=target.hidden?'Checks apply to this link only. Record a reason for any decision.':
      'Preserves the original and adds a provisional link to the new ID. Confirm against the signed document.';
  };
  choice.onchange();
  form.append(choice,target,info,note,el('button','Save review','primary'),err);box.append(title,form);
  form.onsubmit=e=>{
    e.preventDefault();
    const status=choice.value,reason=note.value.trim(),id=target.value.trim().toUpperCase();
    if(note.required&&!reason){err.textContent='Add a reason.';return;}
    const change={status,reason};
    if(status==='Reassign'){
      if(!valid(id)||l.r.systems.includes(id)){err.textContent='Use a different, unlinked CA ID with seven digits.';return;}
      if(cases.some(t=>t.id===id&&t.links.some(x=>x.r===l.r&&x.key!==l.key))){
        err.textContent='This event already has a proposed link to that ID.';return;
      }
      change.target=id;
      if(!state.ids.includes(id))state.ids.push(id);
    }
    state.edits[l.key]=change;save();render();
  };
  return box;
}
function card(c,l){
  const r=l.r,art=el('article'),head=el('div','','rowhead');
  const label=r.source==='combined'?'Grant/PF · '+r.event+' · '+r.stage:r.stage+' · '+r.event;
  head.append(el('span',label,'pill'+(r.source==='combined'?' amber':'')),el('small',l.status));
  art.append(head,el('h3',r.scope));
  const code=(r.workPlan?'Work plan ':'Project ')+ref(r)+(r.agreement?' · Agreement '+r.agreement:'');
  art.append(el('p',code+' · '+packet.docs[r.source][3]));
  if(r.applicant)art.append(el('p','Applicant · '+r.applicant+'  /  Grant/PF fundable flag · '+r.fundable+'  /  '+r.fiscal+(r.added?'  /  Added '+r.added:'')));
  if(r.source==='combined'&&c.links.some(x=>active(x)&&x.r.source!=='combined'&&x.r.project===r.project))
    art.append(el('p','Same project number as another event above. Do not add this estimate to the reported funding.','warning'));
  const amounts=[r.amount==null?'No amount stated':money(r.amount)+' '+r.kind];
  if(r.prior!=null)amounts.push('previously '+money(r.prior));
  if(r.change!=null)amounts.push(r.change?'includes '+money(r.change)+' increase':'no change');
  if(r.systems.length>1)amounts.push('shared • '+r.systems.join(', '));
  art.append(el('strong',amounts.join(' · ')));
  art.append(el('p',unknown(r),r.flag?'warning':''));
  if(active(l)) art.append(el('p','Ask  /  '+r.question,'ask'));
  if(l.reason)art.append(el('p','Reviewer · '+l.reason+(l.target?' ('+l.original+' → '+l.target+')':''),'warning'));
  for(const s of citations(packet,r))art.append(source(s));
  if(!l.proposed)art.append(edit(c,l));
  else art.append(el('p','Provisional correction. Edit at '+l.original+'.'));
  return art;
}
function render(){
  cases=build(packet,state.ids,state.edits,state.needs);
  if(!$('input').open)$('ids').value=state.ids.join(' ');$('count').textContent=cases.length;
  $('intro').textContent='Edit system list  ·  '+cases.length+' systems  /  '+cases.filter(c=>!c.links.some(active)).length+' without a usable link';
  menu();
  const c=cases.find(c=>c.id===state.focus),panel=$('detail'),head=el('div','','rowhead');
  panel.tabIndex=-1;panel.replaceChildren(head);
  const t=el('div');t.append(el('small',c.id),el('h2',c.name));
  const add=el('button','+ Add question');
  head.append(t,add);
  const form=el('form'),q=el('textarea');
  q.placeholder='What separate need should the reviewer verify?';q.required=true;q.maxLength=700;
  q.setAttribute('aria-label','Separate question');
  form.append(q,el('button','Add to follow-up','primary'));form.hidden=true;panel.append(form);
  add.onclick=()=>{form.hidden=!form.hidden;if(!form.hidden)q.focus();};
  form.onsubmit=e=>{e.preventDefault();if(q.value.trim()){(state.needs[c.id]??=[]).push(q.value.trim());save();render();}};
  c.needs.forEach((note,i)=>{
    const n=el('div','Reviewer question · '+note,'ask note'),remove=el('button','Remove');
    remove.onclick=()=>{state.needs[c.id].splice(i,1);save();render();};n.append(remove);panel.append(n);
  });
  if(c.warning){
    const s=citation(packet,...c.warning);panel.append(el('p',s.locator,'warning'),source(s));
  }
  if(!c.links.some(active))panel.append(el('p','Funding unknown. No usable drinking-water link in this packet.','warning'),el('p',fallback,'ask'));
  for(const l of c.links)panel.append(card(c,l));
}
async function start(){
  const response=await fetch('packet.json',{cache:'no-store'});
  if(!response.ok)throw Error('Packet unavailable');
  const combined=await fetch('combined.json',{cache:'no-store'});
  if(!combined.ok)throw Error('Combined list unavailable');
  packet=supplement(await response.json(),await combined.json());
  try{state=JSON.parse(sessionStorage.getItem('equiflow:'+packet.version));}catch{}
  state??={ids:parse(samples),focus:'CA1010044',edits:{},needs:{}};
  $('examples').onclick=()=>$('ids').value=samples;
  $('all').onclick=()=>$('ids').value=Object.keys(packet.names).join(' ');
  $('portfolio').onsubmit=e=>{
    e.preventDefault();
    try{
      const ids=parse($('ids').value);
      for(const [key,change] of Object.entries(state.edits)){
        if(change.target&&ids.includes(key.split('/')[0])!==ids.includes(change.target))
          throw Error('Include both corrected IDs or neither — '+key.split('/')[0]+' and '+change.target);
      }
      state.ids=ids;state.focus=ids[0];$('search').value='';$('error').textContent='';
      $('input').open=false; save('List applied.');render();
    }catch(err){$('error').textContent=err.message;}
  };
  $('search').oninput=menu;
  $('download').onclick=()=>{
    if($('ids').value!==state.ids.join(' ')){
      $('input').open=true;$('error').textContent='Apply the edited list before exporting.';return;
    }
    const a=el('a');a.href=URL.createObjectURL(new Blob([csv(packet,cases)],{type:'text/csv;charset=utf-8'}));
    a.download='equiflow-review.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  render();$('download').disabled=false;
}
start().catch(err=>{$('detail').textContent='Cannot load review. Check the local server and evidence packet. '+err.message;});
