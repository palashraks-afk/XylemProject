# EquiFlow V2 local development candidate

**Status:** initial working-code candidate, not approved deployment or complete blueprint implementation. Based on `palashraks-afk/XylemProject` main commit `861f6832f6594999465a6efc9cd4b1468734c483` (the blueprint reference). Cade's fork was observed at different HEAD `8701c5b08a1b73523a4e5c44ca24b899f2f92e57`. No remote changes.

## Run the existing app and V2

From checkout root, run:

```sh
python -m http.server 8885 --bind 127.0.0.1 --directory app
```

- V2: http://127.0.0.1:8885/v2/
- Original: http://127.0.0.1:8885/ (unchanged)
- Original project funding review: http://127.0.0.1:8885/funding-review.html

Serve over HTTP localhost or HTTPS (secure context is needed for SHA-256 and the worker). Do not double click HTML. Use a modern Chrome/Edge/Firefox. The V2 local offline map has county and actual service-area polygons; the legacy page, available inside the shell and standalone, retains original 2D/3D and external tile behavior.

The local workspace has no login, server or shared persistence. Use public, non-sensitive information only. Export JSON before changing browser/origin or importing a backup. Records remain user-reviewed assertions; there is no independently verified reviewer identity. Imports do not mutate frozen data.

## Change design

- Additive vanilla ES-module frontend avoiding dependency changes to the existing static app. Watershed Atlas palette, persistent rail, search, filterable map and paginated table, dossier, local project/funding workspace, dedicated planning lab, legacy mode, report and data pages.
- Frozen snapshot hashes checked before using seven displayed data files; existing historic evidence notes pinned to their original SHA-256. Existing presentation build and data snapshot remain byte-identical.
- Legacy `tools/presentation_build.py` now verifies its namespace (all of app except the dedicated app/v2 subtree) against the original receipt and verifies a separate V2 receipt. Both are mandatory. No hash was changed to hide a frozen data or UI difference.
- Project scope stage, category, PWSID matches, source and cost range, readiness, outcome observations, alternative lifecycle cost, per-scope exclusions, project review/audit, local backup and receipts.
- Stable agreement IDs and successive net balances, manual reviewer attestation, split scope allocations limited to agreement balance, pending/unknown/unreviewed/year-mismatch separated from executed commitments. Records with no ledger match do **not** establish no funding; modeled gap is conditional on recorded evidence.
- Scope portfolio model: bounded exhaustive exact selection, max 20 eligible scopes, single budget, cost-case/price-year and eligible stage parameters, fixed weighted reported population proxy, same-candidate greedy comparator, conservative at-most-one scope per PWSID constraint (may exclude otherwise compatible scopes; cross-system overlap unknown). No fund-by-year, eligibility certification, alternative-specific financing allocation or multi-objective MILP. Unknown cost does not become zero. Superseded worker responses ignored; cancel terminates the worker.
- National coverage, live SRF retrieval, geospatial corridor construction and professional engineering validation are not included. Connection page exposes unchanged approximate candidates and explicit unknown feasibility gates. Program catalog is a source directory, not a live eligibility matcher.

## SRF staging

Download an authorized XLSX from an official source and inspect its actual worksheet/header names. Provide explicit mappings:

```sh
python tools/v2_srf_preview.py report.xlsx srf-preview.json --sheet "Example sheet" --mapping '{"agreementId":"Agreement ID","scope":"Project Description","systemId":"PWSID","amount":"Assistance Amount","status":"Status"}'
```

The names shown are illustrative, not asserted publisher headers. The converter rejects missing or ambiguous header names, skips formulas rather than evaluates, hashes source bytes, flags repeated/missing agreements and missing PWSIDs. On Data & methods choose SRF preview and inspect matches. No import is committed automatically; manually review identity, scope, amounts, source and revisions and use Funding to record a balance. The converter uses existing openpyxl requirement. This is a manual staging adapter, **not** a completed publisher ingestion contract.

## Verification

Run:

```sh
python tools/verify_static.py
python tools/v2_build.py
node tests/snapshot_parity.js
node --test tests/funding-review.test.cjs tests/system-labels.test.cjs tests/v2-domain.test.mjs
```

Run browser QA **after starting the server** on port 8885 and installing Playwright plus Chromium in an appropriate test environment:

```sh
python tests/v2_browser_smoke.py
```

The script uses isolated browser context, synthetic browser QA scope and ledger, screenshots at desktop/mobile, narrow widths, receipt/save reload and original snapshot smoke. It does not commit real user evidence. The browser suite and screenshot generation remain unexecuted due unavailable local browser binary, blocked installation and cloud browser unable to reach the local server. The full Python suite was also unavailable: pytest missing, historical preserved input package/wheelhouse not supplied. Do not mark the original Milestone 0/1 gates complete without these checks. No browser performance or screen-reader compliance claims.

## Blueprint coverage (not a completion certificate)

| Blueprint section | Candidate coverage | Remaining |
|---|---|---|
| M0 frozen baseline | Snapshot, vendor and legacy receipt intact; parity and JS tests pass | Pinned full Python rebuild, baseline browser QA |
| M1 shell | Responsive CSS, local map/list, search, filter views, compare and dossier, legacy planner embedded/standalone | Visual verification, map camera/layer polish, splitter, complete dossier/event history, 3D adapter migration, full accessibility and perf |
| M2 project/finance | Twelve historical records migrated as notes, scope ledger, evidence, reviewed balances, amendments, manual XLSX staging, conditional gap, scope exclusion, audit | Full SRF column/schema validation against real current files, matching queue and commit flow, duplicate cross-program reconciliation, reviewed scope gold set |
| M3 alternatives/solver | Local alternative records, PV formula, bounded scope selection/greedy, low/base/high, report receipt | Alternative-specific multi-fund MILP, time phasing, required/forbidden/dependency rules, more comparator/policy variants, sensitivity worker, uncertainty and reviewed benchmark |
| M4 national/data | CA snapshot integrity, source directory, local data coverage, GeoJSON and backup | National ECHO polygons/registry, ACS, state adapter/rules, source refresh, tiling |
| M5 connections/funding/resilience | Existing route screening and explicit unknown gates, source directory | Terrain corridors/DEM/profile, reviewed capacity/consent, current program matcher, climate and asset data, optional EPANET imports |
| M6 production | Local audit/receipt and no dependency upgrades | Shared services, RBAC, vetted uploads, persistence and identity, practitioner pilot, deployment, privacy and security testing |

## Next merge gate

Review architecture and verify target branch identity first. Run the browser and full baseline tests, inspect screenshots, fix all defects. Do not merge/deploy or represent this candidate as complete professional software until the appropriate gates pass. Use separate commits for the remaining milestones and do not expand data coverage by inventing missing records.
