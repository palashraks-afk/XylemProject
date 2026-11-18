
(async function () {
  "use strict";

  const model = window.XylemFundingReview;
  const $ = (id) => document.getElementById(id);
  const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const storageKey = "xylem-funding-review-records";
  const tracking = new Set();
  const presetKeys = new Set();

  function element(tag, value, className) {
    const node = document.createElement(tag);
    if (value !== undefined) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function sourceLink(source) {
    const name = source.label || "Local source";
    const label = source.date ? name + " (" + source.date + ")" : name;
    const href = model.safeSource(source.url);
    if (!href) return element("span", label);
    const link = element("a", label);
    link.href = href;
    return link;
  }

  async function load(path, expected) {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) throw new Error("Missing data");
    const bytes = await response.arrayBuffer();
    if (expected) {
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const actual = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      if (actual !== expected) throw new Error("Snapshot mismatch");
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  let build, manifest, dataset, rows, forecast;
  try {
    [build, manifest] = await Promise.all([load("build.json"), load("data/snapshot.json")]);
    if (build.snapshot_id !== manifest.id || !build.sha256["funding-review-records.json"] || !manifest.sha256["systems.json"] || !manifest.sha256["forecast.json"]) throw new Error("Build mismatch");
    [dataset, rows, forecast] = await Promise.all([
      load("funding-review-records.json", build.sha256["funding-review-records.json"]),
      load("data/systems.json", manifest.sha256["systems.json"]),
      load("data/forecast.json", manifest.sha256["forecast.json"]),
    ]);
  } catch {
    $("load-status").textContent = "Funding review could not load its verified data. Reload the page or return to the allocation planner.";
    return;
  }

  window.XylemLabels.apply(rows);
  const systems = model.prepare(rows, forecast.metrics.fallback_at_risk_probability);
  const byId = new Map(systems.map((system) => [system.id, system]));
  const knownIds = new Set(byId.keys());
  const audit = dataset.auditCohort;
  const auditedSystems = new Map(audit.candidates.map((candidate) => [candidate.id, candidate]));
  const findingLabels = {
    confirmed: "Construction funding found",
    "partially documented": "Partial evidence",
    unresolved: "Unresolved system match",
  };
  let focusedSystemId = null;
  let focusedGroupHome = null;
  const publicRecords = [...dataset.records, ...dataset.additionalRecords, ...(dataset.auditRecords ?? [])];
  const builtIn = new Map([
    ...[...dataset.records, ...dataset.additionalRecords].map((record) => [model.projectKey(record), "public sample"]),
    ...(dataset.auditRecords ?? []).map((record) => [model.projectKey(record), "public audit"]),
  ]);
  const local = new Map();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    for (const record of model.restoreLocal(saved, knownIds)) {
      const key = model.projectKey(record);
      if (!builtIn.has(key)) local.set(key, record);
    }
  } catch {
    // Public evidence and the comparison remain usable with storage disabled.
  }

  const presets = dataset.records.filter(({ stage }) => stage === "construction");
  let projectsById;
  const openForReview = (record) => record.stage !== "construction";
  const recordState = (record) => tracking.has(model.projectKey(record))
    ? "Tracked funded scope" : openForReview(record) ? "Open for review" : "Funding documented";
  const origin = (record) => builtIn.get(model.projectKey(record)) ?? "local entry";

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify([...local.values()]));
      return true;
    } catch {
      return false;
    }
  }

  const idOptions = document.createDocumentFragment();
  for (const system of systems) {
    const option = element("option", system.name);
    option.value = system.id;
    idOptions.append(option);
  }
  $("system-ids").append(idOptions);

  function filterCards() {
    const query = $("project-search").value.trim().toLowerCase();
    let matches = 0;
    for (const group of $("records").children) {
      group.hidden = !group.textContent.toLowerCase().includes(query);
      if (!group.hidden) matches += 1;
    }
    $("no-projects").hidden = Boolean(matches);
  }

  function renderAudit() {
    const totals = new Map();
    let cohortCost = 0;
    for (const { disposition, modeledCost } of audit.candidates) {
      totals.set(disposition, (totals.get(disposition) ?? 0) + 1);
      cohortCost += modeledCost;
    }
    const tiles = Object.entries(findingLabels).map(([disposition, label]) => {
      const tile = element("div", undefined, "audit-count");
      tile.append(element("strong", totals.get(disposition) ?? 0), element("span", label));
      return tile;
    });
    $("audit-summary").replaceChildren(...tiles);
    const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
    $("audit-coverage").textContent = "Reviewed " + audit.reviewedOn + ". This fixed cohort accounts for " +
      money.format(cohortCost) + " in modeled costs (" + percent.format(cohortCost / audit.shortlistCost) +
      " of the screened shortlist). The audit used a " + money.format(audit.budget) +
      " budget and " + percent.format(audit.smallSystemPriority) + " small-system priority.";
    renderAuditCandidates();
  }

  function renderAuditCandidates() {
    const filter = $("audit-filter").value;
    const visible = audit.candidates.filter(({ disposition }) => !filter || filter === disposition);
    $("audit-filter-status").textContent = "Showing " + visible.length + " of " + audit.candidates.length +
      " systems in descending modeled cost.";
    $("audit-candidates").replaceChildren(...visible.map(({ id, rank, modeledCost, disposition, action }) => {
      const row = element("li");
      row.value = rank;
      const link = element("a", byId.get(id).name);
      link.href = "#record-" + id;
      row.append(link, element("span", id + " · " + money.format(modeledCost) + " modeled", "item-detail"),
        element("strong", findingLabels[disposition], "audit-finding"), element("p", action));
      return row;
    }));
  }

  function renderFocusedSystem() {
    const host = $("focused-system-projects");
    if (focusedGroupHome) {
      focusedGroupHome.replaceWith(host.firstElementChild);
      focusedGroupHome = null;
    }
    host.replaceChildren();
    const system = byId.get(focusedSystemId);
    $("focused-system").hidden = !system;
    if (!system) return;

    const candidate = auditedSystems.get(system.id);
    $("focused-system-title").textContent = system.name;
    $("focused-system-identity").textContent = system.id + " · " + system.county + " County" +
      (candidate ? " · " + findingLabels[candidate.disposition] : "");
    $("focused-system-action").textContent = candidate?.action ?? "";
    const group = $("record-" + system.id);
    if (group) {
      focusedGroupHome = document.createComment("Project evidence position");
      group.replaceWith(focusedGroupHome);
      group.hidden = false;
      host.append(group);
    } else {
      host.append(element("p", "There are no project records for this system in the review."));
    }
  }

  function renderFocusedResult() {
    if (!focusedSystemId) return;
    const projects = projectsById.get(focusedSystemId) ?? [];
    const tracked = projects.filter((record) => tracking.has(model.projectKey(record))).length;
    const open = projects.filter(openForReview).length;
    const selection = result.screened.some(({ id }) => id === focusedSystemId)
      ? "On the modeled shortlist" : "Outside the modeled shortlist";
    $("focused-system-result").textContent = selection + " · " + tracked +
      (tracked === 1 ? " scope tracked" : " scopes tracked") + " · " + open + " open for review";
  }

  function navigateReview() {
    const systemId = location.hash.match(/^#record-(CA\d{7})$/i)?.[1]?.toUpperCase();
    focusedSystemId = knownIds.has(systemId) ? systemId : null;
    renderFocusedSystem();
    filterCards();
    renderFocusedResult();
    if (focusedSystemId) {
      $("focused-system-title").focus({ preventScroll: true });
      $("focused-system").scrollIntoView();
    } else if (location.hash === "#candidate-audit") {
      $("audit-details").open = true;
      $("candidate-title").focus({ preventScroll: true });
      $("candidate-audit").scrollIntoView();
    }
  }

  function renderCards() {
    focusedGroupHome = null;
    $("focused-system-projects").replaceChildren();
    projectsById = model.groupProjects([...publicRecords, ...local.values()]);
    $("coverage").textContent = format.format(publicRecords.length) + " public records across " +
      model.groupProjects(publicRecords).size + " systems. " + local.size + " browser-local records.";
    $("records").replaceChildren(...Array.from(projectsById, ([id, projects]) => {
      const group = element("section", undefined, "system-record");
      group.id = "record-" + id;
      const system = byId.get(id);
      group.append(element("h3", system.name), element("p", id + " · " + system.county + " County", "id"));
      for (const record of projects) group.append(projectCard(record));
      return group;
    }));
    renderFocusedSystem();
    filterCards();
  }

  function projectCard(record) {
    const key = model.projectKey(record);
    const card = element("article", undefined, "record");
    const [stage, action] = model.stageInfo[record.stage];
    card.append(element("h4", record.scope), element("p", record.projectId + " · " + origin(record), "id"),
      element("p", stage, "stage"), element("p", record.status, "scope"), element("p", record.note),
      element("p", recordState(record), "action"), element("p", action, "subtle"));
    const sources = element("ul");
    for (const source of record.sources) {
      const item = element("li");
      item.append(sourceLink(source));
      sources.append(item);
    }
    card.append(sources);
    if (record.stage === "construction") {
      const label = element("label");
      const checkbox = element("input");
      checkbox.type = "checkbox";
      checkbox.dataset.track = key;
      checkbox.setAttribute("aria-label", "Track " + record.scope + " (" + record.projectId + ")");
      label.append(checkbox, document.createTextNode("Track this funded scope"));
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) tracking.add(key);
        else {
          tracking.delete(key);
          presetKeys.delete(key);
        }
        renderResults();
      });
      card.append(label);
    }
    if (local.has(key)) {
      const remove = element("button", "Remove local record");
      remove.type = "button";
      remove.addEventListener("click", () => {
        local.delete(key);
        tracking.delete(key);
        const persisted = persist();
        renderCards();
        renderResults();
        $("local-form").open = true;
        $("record-form").elements.systemId.focus();
        $("form-status").textContent = persisted ? "Local record removed." : "Removed for this session.";
      });
      card.append(remove);
    }
    return card;
  }

  function list(id, selected, detail) {
    const target = $(id);
    if (!selected.length) {
      target.replaceChildren(element("li", "None"));
      return;
    }
    target.replaceChildren(...selected.map((system) => {
      const projects = projectsById.get(system.id) ?? [];
      const label = system.name + " (" + system.id + ")";
      const item = element("li");
      if (projects.length) {
        const link = element("a", label);
        link.href = "#record-" + system.id;
        link.addEventListener("click", () => {
          $("project-search").value = "";
          filterCards();
        });
        item.append(link);
      } else {
        item.append(document.createTextNode(label));
      }
      const open = projects.filter(openForReview);
      const tracked = projects.filter((record) => tracking.has(model.projectKey(record)));
      const explanation = [];
      if (detail === "removed") explanation.push(result.excluded.has(system.id) ? "Set aside in legacy preset" : "Changed by reallocation");
      if (tracked.length) explanation.push("Tracked: " + tracked.map(({ scope }) => scope).join("; "));
      if (open.length) explanation.push("Open for review: " + open.map(({ scope }) => scope).join("; "));
      if (!explanation.length) explanation.push(projects.length ? "Construction funding documented for a specific scope" : "Project funding unverified");
      item.append(element("span", explanation.join(". "), "item-detail"));
      return item;
    }));
  }

  let result, budget, reserve;
  function renderResults() {
    budget = Number($("budget").value) * 1e6;
    reserve = Number($("reserve").value);
    const screenedSystemIds = presets.filter((record) => presetKeys.has(model.projectKey(record)))
      .map(({ systemId }) => systemId);
    result = model.compare(systems, screenedSystemIds, budget, reserve);
    for (const checkbox of $("review").querySelectorAll("input[data-track]")) {
      const key = checkbox.dataset.track;
      checkbox.checked = tracking.has(key);
      const state = checkbox.closest("article").querySelector(".action");
      state.textContent = checkbox.checked ? "Tracked funded scope" : "Funding documented";
      if (presetKeys.has(key)) state.textContent += " · Legacy system screen";
    }

    const methods = [
      ["Allocation before legacy screen", result.original],
      ["Allocation after legacy screen", result.screened],
      ["Benefit-per-dollar ranking after legacy screen", result.baseline],
    ];
    $("comparison").tBodies[0].replaceChildren(...methods.map(([name, set]) => {
      const values = model.summarize(set, dataset.records);
      const row = element("tr");
      const heading = element("th", name);
      heading.scope = "row";
      row.append(heading, ...[
        values.systems, values.small, values.population, money.format(values.cost),
        values.benefit, values.construction, values.unknown,
      ].map((value) => element("td", typeof value === "number" ? format.format(value) : value)));
      return row;
    }));
    const changes = result.added.length + " entered and " + result.removed.length + " left the modeled shortlist.";
    const count = tracking.size;
    $("result-status").textContent = count + (count === 1 ? " scope tracked. " : " scopes tracked. ") +
      (result.excluded.size ? "Legacy preset active. " + changes : "Project tracking keeps the system allocation intact.");
    const reviewed = model.summarize(result.screened, publicRecords);
    const previousEvidence = model.summarize(result.screened, dataset.records);
    $("evidence-status").textContent = "Current public evidence on this shortlist: " +
      reviewed.construction + " systems with documented construction scopes and " +
      reviewed.unknown + " with funding status still unverified. The original sample counted " +
      previousEvidence.unknown + " unverified.";
    list("added", result.added);
    list("removed", result.removed, "removed");
    list("shortlist-items", result.screened);
    renderFocusedResult();
  }

  function trackOnly(projects) {
    tracking.clear();
    presetKeys.clear();
    for (const record of projects) {
      const key = model.projectKey(record);
      tracking.add(key);
      presetKeys.add(key);
    }
    renderResults();
  }

  $("east").addEventListener("click", () => trackOnly(presets.filter(({ systemId }) => systemId === "CA5401003")));
  $("all").addEventListener("click", () => trackOnly(presets));
  $("reset").addEventListener("click", () => trackOnly([]));
  $("project-search").addEventListener("input", filterCards);
  $("audit-filter").addEventListener("change", renderAuditCandidates);
  $("replay-audit").addEventListener("click", () => {
    $("budget").value = String(audit.budget / 1e6);
    $("reserve").value = String(audit.smallSystemPriority);
    trackOnly(presets);
    $("result-title").focus({ preventScroll: true });
    $("result-title").scrollIntoView();
  });
  window.addEventListener("hashchange", navigateReview);
  $("add-focused-project").addEventListener("click", () => {
    $("local-form").open = true;
    const fields = $("record-form").elements;
    fields.systemId.value = focusedSystemId;
    fields.projectId.focus();
  });
  $("budget").addEventListener("change", renderResults);
  $("reserve").addEventListener("change", renderResults);

  $("record-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const record = {
      systemId: fields.get("systemId").trim().toUpperCase(),
      projectId: fields.get("projectId").trim(),
      stage: fields.get("stage"),
      status: fields.get("status").trim(),
      scope: fields.get("scope").trim(),
      note: fields.get("note").trim(),
      sources: [{ date: fields.get("date"), label: "Local source", url: fields.get("url").trim() }],
    };
    if (!model.validateLocal(record, knownIds)) {
      $("form-status").textContent = "Enter a snapshot system ID, project ID, status, scope, valid date and HTTPS source.";
      return;
    }
    const key = model.projectKey(record);
    if (builtIn.has(key)) {
      $("form-status").textContent = "That project ID already has a public record for this system.";
      return;
    }
    const previous = local.get(key);
    if (previous && !previous.sources.some(({ date, url }) => date === record.sources[0].date && url === record.sources[0].url)) {
      record.sources.push(...previous.sources);
    } else if (previous) {
      record.sources = previous.sources;
    }
    local.set(key, record);
    if (record.stage !== "construction") tracking.delete(key);
    const persisted = persist();
    renderCards();
    renderResults();
    event.currentTarget.reset();
    $("form-status").textContent = persisted ? "Local project record saved." : "Saved for this session. Browser storage is unavailable.";
  });

  $("export").addEventListener("click", () => {
    const ids = (set) => new Set(set.map((system) => system.id));
    const before = ids(result.original);
    const after = ids(result.screened);
    const heuristic = ids(result.baseline);
    const columns = [
      "snapshot", "ui_build", "budget_usd", "small_system_priority", "row_type", "system_id", "system_name", "county",
      "reported_population", "modeled_cost_usd", "legacy_system_screen", "selected_before", "selected_after",
      "selected_by_screened_ranking", "project_id", "funding_stage", "project_status", "record_origin", "scope",
      "tracked_separately", "open_for_review", "next_action", "notes", "source_dates", "source_urls",
      "audit_rank", "audit_disposition", "audit_next_action",
    ];
    const rows = [];
    for (const system of systems) {
      const { id } = system;
      const projects = projectsById.get(id) ?? [];
      if (!projects.length && !before.has(id) && !after.has(id) && !heuristic.has(id)) continue;
      const prefix = [manifest.id, build.id, budget, reserve];
      const identity = [id, system.name, system.county];
      const systemRow = [
        ...prefix, "system", ...identity, system.pop, system.cost, result.excluded.has(id),
        before.has(id), after.has(id), heuristic.has(id),
      ];
      const candidate = auditedSystems.get(id);
      if (candidate) {
        systemRow.length = columns.indexOf("audit_rank");
        systemRow.push(candidate.rank, candidate.disposition, candidate.action);
      }
      rows.push(systemRow);
      for (const record of projects) {
        rows.push([
          ...prefix, "project", ...identity, "", "", "", "", "", "",
          record.projectId, model.stageInfo[record.stage][0], record.status, origin(record), record.scope,
          tracking.has(model.projectKey(record)), openForReview(record), model.stageInfo[record.stage][1], record.note,
          record.sources.map(({ date }) => date ?? "").join(" | "),
          record.sources.map(({ url }) => url).join(" | "),
        ]);
      }
    }
    const file = new Blob([[columns, ...rows].map((row) => model.csvLine(columns.map((_, index) => row[index]))).join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = element("a");
    link.href = url;
    link.download = "xylem-funding-review.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  renderCards();
  renderResults();
  renderAudit();
  $("load-status").hidden = true;
  $("review").hidden = false;
  navigateReview();
})();
