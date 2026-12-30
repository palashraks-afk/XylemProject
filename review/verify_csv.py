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
assert sum(r['type']=='gap' for r in rows) == 6
assert next(r for r in dec if r['system_id']=='CA2000611')['prior_usd_once']=='2320000'
reviewed = read(root / 'reviewed.csv')
assert len({r['system_id'] for r in reviewed}) == 9
assert any(r['agreement']=='D1802002' and r['reason']=='Read D1802002' and r['reported_usd_once']=='3617054' for r in reviewed)
assert any(r['row']=='EDWG-1010044-002C' and r['status']=='To review' and r['amount_basis']=='estimate' for r in reviewed)
assert any(r['question']=="'=1+1" for r in reviewed)
assert sum(r['reported_usd_once']=='24507702' for r in reviewed)==1
assert any(r['system_id']=='CA1010042' and r['status']=='Wrong program' for r in reviewed)
corrected = read(root / 'corrected.csv')
assert any(r['original_id']=='CA1010044' and r['system_id']=='CA2700728' and r['status']=='Proposed link' for r in corrected)
assert sum(r['reported_usd_once']=='3617054' for r in corrected)==1
assert not any(r['reported_usd_once']=='3617054' for r in read(root / 'rejected.csv'))
print('PASS: 17 December links, six gaps, shared amounts, amendment, sibling, corrections, CSV defense')
