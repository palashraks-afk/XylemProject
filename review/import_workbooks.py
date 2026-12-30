"""Regenerate the dated supplement only. Reject drift in either public workbook."""
import datetime
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path
import openpyxl

root = Path(__file__).resolve().parent
def workbook(name, digest):
    path = root / 'sources' / name
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError('Source version changed. Review and version separately.')
    return openpyxl.load_workbook(path, read_only=True, data_only=True)

new = workbook('combined.xlsx', 'e2aa320c7a0252040a63cd7cf73a89364015aa909da7d9fa6a43d6d8ab05265b')
old = workbook('assistance.xlsx', 'cbcd7661f22493245cfea8a0a9920a868b88662cdd8270a16db43ebc3f6f97a1')
unplaced = {}
for sheet in old.worksheets[1:]:
    rows = [r for r in list(sheet.values)[1:] if r[0]]
    assert not any(re.search(r'CA[0-9]{7}', str(r)) for r in rows)
    assert not any('PWSID' in str(cell.value) for cell in sheet[1])
    unplaced[sheet.title] = len(rows)

sheet = new['Grant-PF FL & CL']
assert sheet['M11'].value == 'PWSID(S)'
rows, notices, names = [], [], {}
for i, r in enumerate(sheet.iter_rows(min_row=12, max_row=140, values_only=True),12):
    project = r[3].strip().removesuffix(' *')
    raw = [s.strip() for s in r[12].split(',')]
    assert all(re.fullmatch('CA[0-9]{7}', s) for s in raw)
    ids = list(dict.fromkeys(raw))
    assert r[2] in ('Yes', 'No') and isinstance(r[16],(int,float))
    assert r[5] in ('Planning','Construction')
    for id_ in ids:
        names.setdefault(id_, id_ + ' • confirm identity')
    event = 'fundable list' if r[2]=='Yes' else 'comprehensive only'
    flags = []
    if (r[0]=='N/A') == (r[2]=='Yes'):
        flags.append('Fundable flag and fiscal year disagree. Verify with DFA.')
        event = 'list conflict'
    if len(ids)!=len(raw):
        flags.append('Repeated PWSID in the list. Count this project once.')
    if flags:
        notices.append([i,project,*flags])
    added = r[1].date().isoformat() if isinstance(r[1],datetime.datetime) else ''
    rows.append(dict(source='combined',page=i,systems=ids,project=project,workPlan='',agreement='',
        stage=r[5].lower(),event=event,scope=r[7].strip(),applicant=r[6].strip(),amount=r[16],
        kind='estimate',fundable=r[2],fiscal=r[0],added=added,rawIds=r[12].strip(),
        flag=' '.join(flags),question='What signed agreement, if any, covers this scope? Confirm the beneficiaries and current phase.'))

assert len(set(row['project'] for row in rows))==len(rows)==129
counts=Counter(s for row in rows for s in row['systems'])
data=dict(source=['2026-12-23','DWSRF • Grant-PF FL & CL',
    'https://www.waterboards.ca.gov/drinking_water/services/funding/documents/srf/2026/dwsrf-iup-comprehensive-and-fundable-list.xlsx',
    '2026-12-23'],rows=rows,names=names,unplaced=unplaced,notices=notices)
print('Rows, unique IDs, links, multi-project systems:',len(rows),len(counts),sum(counts.values()),sum(n>1 for n in counts.values()))
print(unplaced,notices)
target=root/'site'/'combined.json'
if '--write' in sys.argv:
    target.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
else:
    assert data == json.loads(target.read_text(encoding='utf-8'))
    print('Verified workbook projection')
