# Candidate validation — 2026-12-23

Base upstream: 861f6832f6594999465a6efc9cd4b1468734c483.

Executed:
- `python tools/verify_static.py` PASS after explicit namespace migration; original build ID 7ede341ee8719fdd7c04e31a2cdce417c9d8d7ee148cef0a7d3339f5096bdd3c; snapshot 806032f64da14561b81c55e72179ec22f299774fa97b9b5f08c4742909f9c0bd; all ten data files and six vendor files.
- `python tools/v2_build.py` PASS, separate V2 receipt.
- `node tests/snapshot_parity.js` matched 110. Frozen default 97 selected IDs, population sum 476,663, cost USD 487,919,470.
- `node --test tests/funding-review.test.cjs tests/system-labels.test.cjs tests/v2-domain.test.mjs` 16 passing tests (7 inherited, 9 new); bounded exact solver checked against 100 exhaustive synthetic enumerations.
- Python openpyxl synthetic staging: repeated ID, missing PWSID and formula records flagged, missing mapped header rejected.
- HTTP smoke via Python: 200 for new entry HTML, CSS, workspace/domain/worker modules, preserved snapshot, system data, Leaflet, legacy planner and funding review.
- JavaScript syntax checks; source hashes and tracked legacy app data unchanged.

Not verified:
- Full Python test suite / historical rebuild (pytest missing in environment and pinned raw-input archive not supplied).
- Browser launch failed (Chromium wrapper points to missing binary); Playwright download returned HTTP 403; cloud browser localhost connection refused. No screenshot or real UI assertion passed. Browser test script supplied for execution in a capable environment.
- Current external source schemas, award data completeness, national GIS, full accessibility, performance or professional validation; no remote deployment or publication.

This is a candidate implementation, not a production certification.
