
(function (root) {
  "use strict";

  const optimizer = typeof module === "undefined" ? root.XylemOpt : require("./optimizer.js");
  const { UNIT, SMALL_MAX_CONN } = optimizer;
  const rounded = (cost) => Math.max(1, Math.ceil(cost / UNIT)) * UNIT;
  const stageInfo = {
    construction: ["Construction funding documented", "Track the funded scope and verify any separate remaining need."],
    interim: ["Interim support documented", "Confirm the permanent project scope and any remaining funding gap."],
    planning: ["Planning support documented", "Check readiness, proposed construction scope and financing."],
    fundable: ["Fundable listing", "Verify whether a funding agreement was executed."],
    pending: ["Application or proposed scope", "Check application and agreement status."],
    unknown: ["Project funding unverified", "Verify current project scope, readiness and funding."],
  };

  function prepare(systems, fallback) {
    const means = systems.map((system) => {
      const values = system.eq.filter((value) => value !== null);
      return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    });
    const observed = means.filter((value) => value !== null).sort((a, b) => a - b);
    const middle = Math.floor(observed.length / 2);
    const median = observed.length % 2 ? observed[middle] : (observed[middle - 1] + observed[middle]) / 2;
    return systems.map((system, index) => {
      const risk = system.failing ? 1 : 1 - Math.pow(1 - (system.pf ?? fallback), 5);
      const benefit = system.pop * risk * (1 + (means[index] ?? median));
      return { ...system, benefit };
    });
  }

  function choose(pool, budget, reserve) {
    return optimizer.optimize(
      pool.map((system) => system.cost),
      pool.map((system) => system.benefit),
      pool.map((system) => system.conn),
      budget,
      reserve,
    ).map((index) => pool[index]);
  }

  function greedy(pool, budget, reserve) {
    const ranked = pool.slice().sort((a, b) => b.benefit / rounded(b.cost) - a.benefit / rounded(a.cost));
    const chosen = new Set();
    let spent = 0;
    const spend = (limit, smallOnly) => {
      for (const system of ranked) {
        if (chosen.has(system) || (smallOnly && system.conn > SMALL_MAX_CONN)) continue;
        const cost = rounded(system.cost);
        if (system.benefit > 0 && spent + cost <= limit) {
          chosen.add(system);
          spent += cost;
        }
      }
    };
    if (reserve) spend(budget * reserve, true);
    spend(budget, false);
    return pool.filter((system) => chosen.has(system));
  }

  function projectKey(record) {
    return record.systemId + ":" + record.projectId.toUpperCase();
  }

  function groupProjects(records) {
    const groups = new Map();
    for (const record of records) {
      if (!groups.has(record.systemId)) groups.set(record.systemId, []);
      groups.get(record.systemId).push(record);
    }
    return groups;
  }

  function compare(systems, screenedSystemIds, budget, reserve) {
    const excluded = new Set(screenedSystemIds);
    const pool = systems.filter((system) => !excluded.has(system.id));
    const original = choose(systems, budget, reserve);
    const screened = choose(pool, budget, reserve);
    const baseline = greedy(pool, budget, reserve);
    const originalIds = new Set(original.map((system) => system.id));
    const screenedIds = new Set(screened.map((system) => system.id));
    return {
      original, screened, baseline, excluded,
      added: screened.filter((system) => !originalIds.has(system.id)),
      removed: original.filter((system) => !screenedIds.has(system.id)),
    };
  }

  function summarize(selected, records) {
    const projectsById = groupProjects(records);
    return selected.reduce((summary, system) => {
      summary.systems += 1;
      summary.small += Number(system.conn <= SMALL_MAX_CONN);
      summary.population += system.pop;
      summary.cost += system.cost;
      summary.roundedCost += rounded(system.cost);
      summary.benefit += system.benefit;
      const projects = projectsById.get(system.id) ?? [];
      summary.construction += Number(projects.some(({ stage }) => stage === "construction"));
      summary.unknown += Number(!projects.some(({ stage }) => stage !== "unknown"));
      return summary;
    }, { systems: 0, small: 0, population: 0, cost: 0, roundedCost: 0, benefit: 0, construction: 0, unknown: 0 });
  }

  function safeSource(url) {
    try {
      const parsed = new URL(url);
      return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.href : null;
    } catch {
      return null;
    }
  }

  function validateLocal(record, knownIds) {
    if (!record || !knownIds.has(record.systemId) || !Object.hasOwn(stageInfo, record.stage)) return false;
    if (typeof record.projectId !== "string" || !/^[a-z0-9][a-z0-9 ._/-]{0,79}$/i.test(record.projectId)) return false;
    if (typeof record.status !== "string" || !record.status.trim() || record.status.length > 100) return false;
    if (!Array.isArray(record.sources) || !record.sources.length) return false;
    return typeof record.scope === "string" && record.scope.trim().length > 0 && record.scope.length <= 140
      && typeof record.note === "string" && record.note.length <= 500
      && record.sources.every((source) => {
        if (!source || typeof source.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(source.date)) return false;
        const date = new Date(source.date);
        return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === source.date
          && typeof source.url === "string" && source.url.length <= 1000 && Boolean(safeSource(source.url));
      });
  }

  function restoreLocal(saved, knownIds) {
    if (!Array.isArray(saved)) return [];
    return saved.flatMap((record) => {
      if (!record) return [];
      const project = {
        ...record,
        projectId: record.projectId ?? "LOCAL-LEGACY-" + record.systemId,
        status: record.status ?? stageInfo[record.stage]?.[0],
      };
      return validateLocal(project, knownIds) ? [project] : [];
    });
  }

  function csvLine(values) {
    return values.map((value) => {
      const raw = String(value ?? "");
      const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
      return '"' + safe.replaceAll('"', '""') + '"';
    }).join(",");
  }

  const api = { stageInfo, prepare, compare, summarize, projectKey, groupProjects, safeSource, validateLocal, restoreLocal, csvLine };
  if (typeof module === "undefined") root.XylemFundingReview = api;
  else module.exports = api;
})(typeof window === "undefined" ? globalThis : window);
