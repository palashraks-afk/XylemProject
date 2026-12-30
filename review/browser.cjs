const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const os=require('node:os');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
(async()=>{
  const {serve}=await import('./server.mjs');
  const server=serve(0);
  await new Promise(resolve=>server.once('listening',resolve));
  let browser;
  try {
    browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true});
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const origin='http://127.0.0.1:'+server.address().port;
    await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
    await page.goto(origin);
    await page.waitForSelector('article');
    const temp=fs.mkdtempSync(path.join(os.tmpdir(),'equiflow-'));
    console.log(browser.version(),temp);
    await page.screenshot({path:path.join(temp,'desktop.png')});
    const first=page.locator('article').first();
    const edit=async(status,reason,id)=>{
      await first.locator('summary').click();
      await first.locator('select').selectOption(status);
      if(id)await first.locator('input').fill(id);
      await first.locator('textarea').fill(reason);
      await first.locator('button').click();
    };
    const apply=async(ids)=>{
      await page.click('#intro');await page.fill('#ids',ids);await page.click('#portfolio button.primary');
    };
    const download=async(name)=>{
      const wait=page.waitForEvent('download');await page.click('#download');
      await (await wait).saveAs(path.join(temp,name+'.csv'));
    };
    await edit('Checked','Read D1802002');
    assert.equal(await page.locator('article').count(),2);
    assert.match(await page.locator('article').last().innerText(),/To review/);
    await page.getByText('+ Add question').click();
    await page.getByLabel('Separate question').fill('=1+1');
    await page.getByText('Add to follow-up').click();
    await page.reload();await page.waitForSelector('article');
    assert.match(await first.innerText(),/Read D1802002/);
    await page.fill('#search','Huron');await download('reviewed');
    await edit('Reassign','QA only, correct the match','CA2700728');
    await page.fill('#search','San Ardo');await page.locator('nav button').first().click();
    assert.match(await first.innerText(),/Proposed link/);
    await download('corrected');
    await page.fill('#search','Huron');await page.locator('nav button').first().click();
    await edit('Reject','QA rejection');
    await download('rejected');
    await apply('CA55100013');assert.match(await page.innerText('#error'),/Check/);
    const ids=fs.readFileSync(path.join(__dirname,'reference.csv'),'utf8').trim().split(/\r?\n/).slice(1)
      .filter(line=>line.endsWith(',')).map(line=>line.split(',')[0]);
    const probes=require('./results.json').probes.map(row=>row[0]);
    await page.fill('#ids',[...ids,...probes].join('\n'));await page.click('#portfolio button.primary');
    await download('packet');
    await page.click('#intro');await page.click('#all');await page.click('#portfolio button.primary');
    await download('all');
    await page.setViewportSize({width:360,height:790});
    for(const id of ['CA5510003','CA5000033','CA2000611']){
      await page.fill('#search',id);await page.locator('nav button').first().click();
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.screenshot({path:path.join(temp,'mobile.png'),fullPage:true});
    assert.deepEqual(errors,[]);
    execFileSync(process.env.PYTHON||'python',[path.join(__dirname,'verify_csv.py'),temp,...process.argv.slice(2)],{stdio:'inherit'});
  } finally {await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
