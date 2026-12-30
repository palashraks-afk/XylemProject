// Only explicit beneficiaries enter the queue. Project numbers are never PWSIDs.
export function queue(ids, rows) {
  return [...new Set(ids)].map(id => ({
    id, evidence: rows.filter(r => r.systems.includes(id))
  }));
}

export function stemBaseline(ids, rows) {
  return [...new Set(ids)].map(id => {
    const candidates = rows.filter(r => r.project?.match(/\d{7}/)?.[0] === id.slice(2));
    const first = candidates.find(r => r.stage === 'construction') ?? candidates[0];
    return {id, evidence: first ? [first] : []};
  });
}
