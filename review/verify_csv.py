"""Check actual browser downloads against the separate PDF transcription."""
import csv
import sys
from pathlib import Path

def read(path):
    with path.open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))

root = Path(sys.argv[1])
key = read(Path(__file__).with_name('reference.csv'))
rows = read(root / 'packet.csv')
dec = [r for r in rows if r['source_date'] == '2026-12-01']
assert len(dec) == 17
for k in key:
    if k['exception']:
        continue
    r, = [r for r in dec if r['system_id'] == k['printed_id']]
    assert r['row'] == k['reference'] == (r['project'] or r['work_plan'])
    assert (r['stage'], r['event']) == (k['stage'], k['event'])
    assert r['pdf_page'] == k['pdf_page']
    assert r['source_url'] == 'https://www.waterboards.ca.gov/board_info/agendas/2026/dec/12012026-7edrpt.pdf#page=' + k['pdf_page']
    figures = [x['reported_usd_once'] for x in dec if x['row'] == k['reference'] and x['reported_usd_once']]
    assert figures == ([k['amount_usd']] if k['amount_usd'] else [])
assert sum(r['type']=='gap' for r in rows) == 4
assert any(r['system_id']=='CA1010006' and r['sheet_row']=='64' for r in rows)
assert next(r for r in dec if r['system_id']=='CA2000611')['prior_usd_once']=='2320000'
reviewed = read(root / 'reviewed.csv')
assert len({r['system_id'] for r in reviewed}) == 10
assert any(r['agreement']=='D1802002' and r['reason']=='Read D1802002' and r['reported_usd_once']=='3617054' for r in reviewed)
assert any(r['row']=='EDWG-1010044-002C' and r['status']=='To review' and r['sheet_row']=='139' and r['estimate_usd_once']=='5954000' and r['fundable_flag']=='No' for r in reviewed)
assert any(r['question']=="'=1+1" for r in reviewed)
assert sum(r['reported_usd_once']=='24507702' for r in reviewed)==1
assert any(r['system_id']=='CA1010042' and r['status']=='Wrong program' for r in reviewed)
assert any(r['system_id']=='CA0300037' and r['project']=='0300037-002C' for r in rows)
assert any(r['system_id']=='CA2710020' and r['estimate_usd_once']=='24000000' and r['sheet_row']=='99' for r in reviewed)
assert any(r['system_id']=='CA2710020' and r['reported_usd_once']=='33528245' and r['pdf_page']=='12' for r in reviewed)
corrected = read(root / 'corrected.csv')
assert any(r['original_id']=='CA1010044' and r['system_id']=='CA2700728' and r['status']=='Proposed link' for r in corrected)
assert sum(r['reported_usd_once']=='3617054' for r in corrected)==1
assert not any(r['reported_usd_once']=='3617054' for r in read(root / 'rejected.csv'))
all_rows = read(root / 'all.csv')
workbook_rows = [r for r in all_rows if r['sheet']]
assert len(workbook_rows)==214 and sum(bool(r['estimate_usd_once']) for r in workbook_rows)==129
for pair in read(Path(__file__).with_name('paired.csv')):
    links = [r for r in all_rows if r['system_id']==pair['system_id']]
    assert any(r['project']==pair['listed_project'] and r['sheet_row']==pair['workbook_row'] for r in links)
    assert any(r['project']==pair['agreement_table_project'] and r['pdf_page'] for r in links)
if '--workbook' in sys.argv:
    import openpyxl
    book = openpyxl.load_workbook(Path(__file__).parent / 'sources' / 'combined.xlsx',read_only=True,data_only=True)
    for i,raw in enumerate(book.active.iter_rows(min_row=12,max_row=140,values_only=True),12):
        links=[r for r in workbook_rows if r['sheet_row']==str(i)]
        assert {r['system_id'] for r in links}=={v.strip() for v in raw[12].split(',')}
        assert all(r['project']==raw[3].strip().removesuffix(' *') and r['fundable_flag']==raw[2] and
                   r['stage']==raw[5].lower() and r['scope']==raw[7].strip() for r in links)
        assert [float(r['estimate_usd_once']) for r in links if r['estimate_usd_once']]==[raw[16]]
    print('Verified 129 rows and 214 links directly against the December 23 workbook')
print('PASS: 17 December links, four residual gaps and two additional source hits, shared amounts, amendment, sibling, corrections, CSV defense')
