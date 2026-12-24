from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys
out=Path('audit/v2-workspace')
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
 ctx=browser.new_context(viewport={'width':1440,'height':900})
 page=ctx.new_page()
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.goto('http://127.0.0.1:8885/v2/',wait_until='networkidle')
 page.get_by_role('heading',name='System explorer').wait_for()
 assert page.locator('#systemTable tbody tr').count()==25
 page.screenshot(path=str(out/'systems-desktop.png'),full_page=True)
 page.locator('#query').fill('East Orosi')
 page.wait_for_timeout(250)
 page.locator('[data-pick]').first.click()
 assert page.locator('#inspector').inner_text().find('East Orosi')!=-1
 page.get_by_role('button',name='Create project scope').click()
 page.locator('[name=name]').fill('Test-only browser scope')
 page.locator('[name=actor]').fill('Browser QA')
 page.locator('[name=rationale]').fill('Synthetic isolated browser test')
 page.locator('#modalForm button[type=submit]').click()
 page.get_by_role('heading',name='Project workspace').wait_for()
 page.get_by_role('button',name='Costs',exact=True).click()
 page.get_by_role('button',name='Record cost estimate').click()
 for k,v in {'low':'10000000','base':'12000000','high':'14000000','year':'2026','source':'https://example.org/test','actor':'Browser QA','rationale':'Synthetic test only'}.items(): page.locator('[name='+k+']').fill(v)
 page.locator('#modalForm button[type=submit]').click()
 page.get_by_role('button',name='Funding',exact=True).click()
 page.get_by_role('button',name='Record agreement / amendment').click()
 for k,v in {'id':'TEST-GRANT','total':'3000000','year':'2026','source':'https://example.org/test','actor':'Browser QA','rationale':'Synthetic test only'}.items(): page.locator('[name='+k+']').fill(v)
 page.locator('[name=status]').select_option('executed/committed')
 page.locator('[name=reviewed]').select_option('yes')
 alloc=page.locator('[name=allocations]').input_value()
 page.locator('[name=allocations]').fill(alloc+'3000000')
 page.locator('#modalForm button[type=submit]').click()
 page.locator('#projectDetail').get_by_text('$9,000,000',exact=True).first.wait_for()
 page.screenshot(path=str(out/'project-flow-test.png'),full_page=True)
 page.get_by_role('link',name='Scenarios',exact=True).click()
 page.get_by_role('button',name='Run scope plan').click()
 page.get_by_role('button',name='Save run receipt').wait_for()
 page.get_by_role('button',name='Save run receipt').click()
 page.get_by_role('link',name='Reports',exact=True).click()
 page.get_by_text('EquiFlow · Scope investment review').wait_for()
 assert '$9,000,000' in page.locator('#packet').inner_text()
 # Persistence check
 page.reload(wait_until='networkidle'); assert 'Test-only browser scope' in page.locator('#packet').inner_text()
 for name in ['Overview','Connections','Funding','Data & methods','Help','Systems']:
  page.get_by_role('link',name=name,exact=True).first.click();page.wait_for_timeout(100)
  assert page.locator('#view').inner_text().strip()
 for w in [1024,768,390,320]:
  page.set_viewport_size({'width':w,'height':844})
  page.wait_for_timeout(200)
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),(w,page.evaluate('document.documentElement.scrollWidth'))
  if w==390: page.screenshot(path=str(out/'systems-mobile.png'),full_page=True)
 assert not errors,errors
 # baseline browser smoke independent of V2
 legacy=ctx.new_page();legacy.goto('http://127.0.0.1:8885/',wait_until='domcontentloaded');legacy.locator('#snap').wait_for();legacy.wait_for_function("document.querySelector('#snap').textContent.includes('2026-11-02')",timeout=20000);legacy.screenshot(path=str(out/'legacy-desktop.png'),full_page=True)
 print(json.dumps({'v2_browser_flow':'PASS','breakpoints':[1440,1024,768,390,320],'page_errors':errors,'legacy_snapshot_loaded':True}))
 browser.close()
