from pathlib import Path
from tempfile import TemporaryDirectory
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from openpyxl import Workbook
from tools.v2_srf_preview import preview

def main():
    with TemporaryDirectory() as tmp:
        p = Path(tmp) / 'test.xlsx'
        wb = Workbook()
        ws = wb.active
        ws.title = 'test'
        ws.append(['ID','Scope','PWS','Amount','Status'])
        ws.append(['A','Distribution','CA0105009',100,'executed'])
        ws.append(['A','Distribution',None,'=SUM(1,2)','amended'])
        wb.save(p)
        result = preview(p, 'test', dict(agreementId='ID',scope='Scope',systemId='PWS',amount='Amount',status='Status'))
        assert len(result['rows']) == 2
        assert result['rows'][0]['systemId'] == 'CA0105009'
        assert 'Repeated agreement ID' in result['rows'][1]['issue']
        assert 'PWSID absent' in result['rows'][1]['issue']
        assert 'formula not evaluated' in result['rows'][1]['issue']
        try:
            preview(p,'test',dict(agreementId='ID',scope='Missing'))
        except ValueError:
            pass
        else:
            raise AssertionError('Missing header accepted')
        print('SRF staging fixture PASS')

if __name__ == '__main__':
    main()
