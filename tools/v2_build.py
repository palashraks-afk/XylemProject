"""Seal and verify the additive V2 workspace separately from the frozen legacy UI."""
import hashlib
import json
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
V2 = ROOT / "app/v2"

def current_receipt():
    files = {p.relative_to(V2).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
             for p in sorted(V2.rglob("*")) if p.is_file() and p != V2 / "build.json"}
    if not files:
        raise ValueError("V2 workspace is missing")
    legacy = json.loads((ROOT / "app/build.json").read_text())
    body = {"schema": 1, "legacy_build": legacy["id"], "snapshot_id": legacy["snapshot_id"], "sha256": files}
    return {**body, "id": hashlib.sha256(json.dumps(body, sort_keys=True, separators=(",", ":")).encode()).hexdigest()}

def verify():
    expected = json.loads((V2 / "build.json").read_text())
    if expected != current_receipt():
        raise ValueError("V2 presentation differs from its separately sealed receipt")
    return expected

if __name__ == "__main__":
    if sys.argv[1:] == ["--write"]:
        (V2 / "build.json").write_text(json.dumps(current_receipt(), indent=2) + "\n", encoding="utf-8")
    elif sys.argv[1:]:
        raise SystemExit("Usage: v2_build.py [--write]")
    print(json.dumps({"result": "PASS", "v2_build": verify()["id"]}))
