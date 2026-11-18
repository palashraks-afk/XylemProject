"use strict";

const model = require("../app/funding-review-model.js");
const { records, auditRecords, auditCohort } = require("../app/funding-review-records.json");
const systems = require("../app/data/systems.json");
const fallback = require("../app/data/forecast.json").metrics.fallback_at_risk_probability;
const { id: snapshot } = require("../app/data/snapshot.json");

const candidates = model.prepare(systems, fallback);
const tracked = records.filter(({ stage }) => stage === "construction").map(({ systemId }) => systemId);
const budgets = [100e6, 250e6, 500e6, 1e9, 2e9];
const smallSystemPriority = .3;
const summaries = budgets.map((budget) => {
  const result = model.compare(candidates, tracked, budget, smallSystemPriority);
  const summarize = (set) => model.summarize(set, records);
  return {
    budget, before: summarize(result.original), screened: summarize(result.screened),
    ranking: summarize(result.baseline),
    entered: result.added.map(({ id }) => id),
    left: result.removed.map(({ id }) => id),
  };
});
if (process.argv.includes("--audit")) {
  const assert = require("node:assert/strict");
  const freeze = require("../audit/funding-review/top-20-freeze.json");
  const ledger = require("../audit/funding-review/top-20-audit.json");
  const { budget } = freeze.settings;
  const legacy = model.compare(candidates, tracked, budget, smallSystemPriority);
  const asIds = (systems) => systems.map(({ id }) => id);
  const known = new Set(records.filter(({ stage }) => stage !== "unknown").map(({ systemId }) => systemId));
  const cohort = legacy.screened.filter(({ id }) => !known.has(id))
    .sort((a, b) => b.cost - a.cost || a.id.localeCompare(b.id))
    .slice(0, 20).map(({ id, name, cost }, index) => ({ rank: index + 1, id, name, modeledCost: cost }));
  assert.equal(freeze.snapshot, snapshot);
  assert.deepEqual(freeze.settings.trackedSystemIds, tracked);
  assert.deepEqual(freeze.screened, model.summarize(legacy.screened, records));
  assert.deepEqual(freeze.cohort, cohort);
  assert.equal(freeze.cohortModeledCost, cohort.reduce((sum, { modeledCost }) => sum + modeledCost, 0));
  assert.deepEqual(ledger.items.map(({ rank, id, name, modeledCost }) => ({ rank, id, name, modeledCost })), cohort);
  const projected = ledger.items.flatMap(({ id, projects }) => projects.map(({ sources, ...record }) => ({
    systemId: id, ...record, sources: sources.map(({ date, url, locator }) => ({ date, url, label: locator })),
  })));
  assert.deepEqual(auditRecords, projected);
  assert.deepEqual(auditCohort, {
    reviewedOn: ledger.reviewedOn,
    budget: freeze.settings.budget,
    smallSystemPriority: freeze.settings.smallSystemPriority,
    shortlistCost: freeze.screened.cost,
    candidates: ledger.items.map(({ id, rank, modeledCost, disposition, action }) => ({
      id, rank, modeledCost, disposition, action,
    })),
  });

  // Scope evidence updates the review ledger. The optimizer retains its frozen system-level inputs.
  const audited = model.compare(candidates, tracked, budget, smallSystemPriority);
  const evidence = [...records, ...auditRecords];
  const dispositions = Object.groupBy(ledger.items, ({ disposition }) => disposition);
  const compareEvidence = (selection) => {
    const before = model.summarize(legacy[selection], records);
    const after = model.summarize(audited[selection], evidence);
    assert.deepEqual(asIds(legacy[selection]), asIds(audited[selection]));
    return { before, after, entered: [], left: [] };
  };
  const report = {
    snapshot, budget, smallSystemPriority,
    cohortSystems: cohort.length,
    cohortModeledCost: freeze.cohortModeledCost,
    shareOfScreenedModeledCost: freeze.cohortModeledCost / freeze.screened.cost,
    dispositions: Object.fromEntries(Object.entries(dispositions).map(([name, items]) => [name, items.length])),
    allocation: compareEvidence("screened"),
    benefitPerDollarRanking: compareEvidence("baseline"),
  };
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(JSON.stringify({ snapshot, smallSystemPriority, tracked, summaries }, null, 2));
}
