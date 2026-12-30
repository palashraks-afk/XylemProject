import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {serve} from './server.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
function run(...args){
  const result=spawnSync(process.execPath,args,{encoding:'utf8'});
  if(result.status!==0)throw Error(result.stderr+result.stdout);
  return result.stdout;
}
for(const [dir,manifest] of [['app','build'],['app/data','snapshot']]){
  const receipt=JSON.parse(fs.readFileSync(dir+'/'+manifest+'.json'));
  for(const [file,digest] of Object.entries(receipt.sha256))
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(dir+'/'+file)).digest('hex'),digest,file);
}
for(const [file,hash] of Object.entries(JSON.parse(fs.readFileSync('review/manifest.json')))){
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync('review/'+file)).digest('hex'),hash,file);
}
console.log('Historical app, review evidence and data hashes match');
console.log(run('tests/snapshot_parity.js'));
console.log(run('--test',...fs.readdirSync('tests').filter(f=>f.endsWith('.test.cjs')).map(f=>'tests/'+f),'review/regression.mjs'));
const study=JSON.parse(run('audit/three-system-case-study/reproduce.cjs'));
const audit=JSON.parse(run('tools/evaluate_funding_review.cjs','--audit'));
const ledger=JSON.parse(run('tools/evaluate_funding_review.cjs'));
const old={study,audit,ledger};
if(process.argv.includes('--record-history'))fs.writeFileSync('review/history.json',JSON.stringify(old,null,2)+'\n');
else assert.deepEqual(old,JSON.parse(fs.readFileSync('review/history.json')));
console.table(ledger.summaries.map(s=>({budget:s.budget,allocation:s.screened.benefit,ranking:s.ranking.benefit,
  gapPercent:100*(s.screened.benefit/s.ranking.benefit-1),in:s.entered.length,out:s.left.length})));
console.log('Three-system case and local 20-system audit reproduced.',audit.dispositions);
const {explicit,stem,multiScope}=JSON.parse(run('review/evaluate.mjs'));
console.log({explicit:explicit.recall,stem:stem.recall,paired:multiScope.length});
if(!process.argv.includes('--check')) {
  const server=serve(Number(process.env.PORT||8897));
  server.on('listening',()=>console.log('Review locally at http://127.0.0.1:'+server.address().port+'/'));
}
