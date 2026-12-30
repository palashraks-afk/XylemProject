# EquiFlow | Local drinking-water review

From any PowerShell window on this computer, run one command with Node 24 (tested on 24.16.0).

```powershell
node C:\workspace\EquiFlow-TA\review\check.mjs
```

Open [the local app](http://127.0.0.1:8897/). Stop with Ctrl+C. On another checkout run `node review/check.mjs` from the root. Add `--check` for a test run that exits. This serves only the review files on loopback. No installation, model training, network requests or browser extensions are required for the local review. Following an official citation opens a live public site and may download an updated workbook.

## Three-minute walkthrough

1. Start at Huron. Check the plant increase against both sources, select **Review or correct link**, choose **Checked**, enter a reason and save. The storage tank stays open. The date in the amendment was a schedule.
2. Select Pajaro. Compare the Phase 2 design language with row 99 and the separate emerging contaminants list. Add a question about construction and record the evidence needed to answer it.
3. Compare Daggett's partial operations funding, grant administration and proposed consolidation. Open Malaga for a rejected wastewater lead. Look at Fuller Acres and Athal together to see why one agreement amount must travel with several system IDs.
4. Open **Edit system list**, paste public IDs or load all packet IDs, then apply. Use **Reject** for a bad link or **Reassign** with the corrected ID and reason. The original remains in the export. A proposed link is a reviewer assertion. Revert it from its original system. Confirm with the provider before relying on it.
5. Export all. Filters only change navigation. The review state belongs to this browser tab. Closing it can discard edits. The CSV is a handoff, not a backup that can be reimported.

## Reproduction boundaries

The command checks the historical presentation and snapshot hashes, 110 saved allocation cases, all Node regressions, the original five budgets, the three-system case, the local twenty-system audit, and the locked December evaluation. Exact comparison outputs are in [history.json](history.json) and [results.json](results.json). Source PDFs were manually read, not automatically extracted. Revisit PDF pages and row keys in [packet.json](site/packet.json) for adjudication. Mutable online files may change. The two as-read workbooks are in [sources](sources), with SHA-256 in [manifest.json](manifest.json).

Optional deeper checks on this machine, from the repository root, with existing dependencies only

```powershell
$env:NODE_PATH = "$HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules"
$env:PYTHON = "$HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
& $env:PYTHON review/import_workbooks.py
node review/browser.cjs --workbook
& $env:PYTHON tools/verify_static.py
& "$HOME\XylemEvaluation\.venv\Scripts\python.exe" -X utf8 -m pytest tests -q
```

Browser test uses Chrome, Playwright 1.62.1, Python 3.12 and openpyxl 3.1.5. It prints a fresh temporary folder containing downloads and screenshots. Without openpyxl omit `--workbook` to check CSV against the PDF transcription only. Workbook import verifies the committed output by default. Use `--write` solely to rebuild that projection from the same hashed inputs. Version any new source packet separately. Historical Python tests require the 335 inputs restored in this clone and the evaluation environment. For a fresh machine see [historical setup](../SETUP.md). The earlier scenario UI is isolated in app/ and is outside this server.

Read [the evidence report](EVIDENCE.md), [frozen protocol](PROTOCOL.md), [supplement](EXTENSION.md) and [pilot brief](PILOT.md).
