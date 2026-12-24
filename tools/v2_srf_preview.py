"""Convert an authorized SRF XLSX export to a non-committing, explicit mapping preview."""
import argparse
import hashlib
import json
from pathlib import Path
from openpyxl import load_workbook

FIELDS = ("agreementId", "scope", "systemId", "amount", "status")
def preview(path, sheet, mapping):
    if path.suffix.lower() != ".xlsx" or path.stat().st_size > 25_000_000:
        raise ValueError("Only XLSX files up to 25 MB are supported.")
    wb = load_workbook(path, read_only=True, data_only=False, keep_links=False)
    try:
        ws = wb[sheet]
        rows = ws.iter_rows()
        headers = [str(c.value).strip() if c.value is not None else "" for c in next(rows)]
        if any(headers.count(name) != 1 for name in mapping.values()):
            raise ValueError("Each mapped header must exist exactly once.")
        if not mapping.get("agreementId") or not mapping.get("scope"):
            raise ValueError("Map agreementId and scope explicitly.")
        cols = {k: headers.index(v) for k, v in mapping.items()}
        result = []
        seen = set()
        for i, row in enumerate(rows, start=2):
            if i > 10001:
                raise ValueError("Maximum 10,000 rows per preview.")
            vals = {}
            issues = []
            for k in FIELDS:
                c = row[cols[k]] if k in cols and cols[k] < len(row) else None
                if c is not None and c.data_type == "f":
                    issues.append(f"{k}: formula not evaluated")
                    vals[k] = ""
                else:
                    vals[k] = str(c.value).strip()[:2000] if c is not None and c.value is not None else ""
            if not any(vals.values()):
                continue
            if not vals["agreementId"]:
                issues.append("Missing agreement ID")
            elif vals["agreementId"] in seen:
                issues.append("Repeated agreement ID: review amendment/duplicate")
            seen.add(vals["agreementId"])
            if not vals["scope"]:
                issues.append("Missing scope")
            if not vals["systemId"]:
                issues.append("PWSID absent; match manually")
            else:
                vals["systemId"] = vals["systemId"].upper()
            vals.update(row=i, issue="; ".join(issues))
            result.append(vals)
        return {"schema":"equiflow-srf-preview-v1","sha256":hashlib.sha256(path.read_bytes()).hexdigest(),"sheet":sheet,"mapping":mapping,"rows":result,"state":"unverified staging only"}
    finally:
        wb.close()

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--sheet", required=True)
    parser.add_argument("--mapping", required=True, help='JSON field-to-header mapping; no assumed publisher schema')
    args = parser.parse_args()
    mapping = json.loads(args.mapping)
    if not isinstance(mapping, dict) or set(mapping)-set(FIELDS) or not all(isinstance(v,str) and v for v in mapping.values()):
        parser.error("Mapping must use only supported field keys and nonempty header strings.")
    data = preview(args.input, args.sheet, mapping)
    with args.output.open("x",encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    print(f"Staged {len(data['rows'])} unverified rows.")
