// Identity comes from the schedule, never from a mutable display title.
export function scheduleForRun(run, schedules = []) {
  const id = run?.request_snapshot?.schedule_id
  if (id) return schedules.find(row => row.id === id) || null
  return schedules.find(row => row.source_job_id === run.id || row.last_job_id === run.id) || null
}
export function scheduleKey(run, schedules = []) {
  return run?.request_snapshot?.schedule_id || scheduleForRun(run, schedules)?.id || null
}
export function newestRuns(runs) {
  return [...runs].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')) || String(b.id).localeCompare(String(a.id)))
}
export function latestScheduledRuns(runs, schedules = []) {
  const latest = new Map()
  newestRuns(runs).forEach(run => {
    const key = scheduleKey(run, schedules)
    if (key && !latest.has(key)) latest.set(key, run.id)
  })
  return runs.filter(run => {
    const key = scheduleKey(run, schedules)
    return !key || latest.get(key) === run.id
  })
}

// Input is the newest-first history of a single schedule. Never compare a
// retained source job across a gap in the 200 scheduled executions.
export function scheduleChanges(runs, scheduleId) {
  const changes = {}
  let previous = null
  for (const run of [...runs].reverse()) {
    if (run.request_snapshot?.schedule_id !== scheduleId || run.placeholder) continue
    const before = previous?.request_snapshot.configuration
    const after = run.request_snapshot.configuration
    if (before && after) {
      const known = Array.isArray(before.symbols) && Array.isArray(after.symbols)
      const oldSet = new Set(known ? before.symbols : [])
      const newSet = new Set(known ? after.symbols : [])
      const added = [...newSet].filter(s => !oldSet.has(s))
      const removed = [...oldSet].filter(s => !newSet.has(s))
      const fields = []
      const show = value => value === undefined ? '—' : JSON.stringify(value)
      function compare(key, oldValue, newValue) {
        if (show(oldValue) !== show(newValue)) {
          fields.push({ key, before: show(oldValue), after: show(newValue) })
        }
      }
      for (const key of ['strategy', 'provider', 'timeframe', 'compression', 'cash', 'amount', 'commission', 'benchmark', 'alpaca_feed']) {
        compare(key, before[key], after[key])
      }
      for (const group of ['parameters', 'broker']) {
        const a = before[group] || {}
        const b = after[group] || {}
        for (const key of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
          compare(group + '.' + key, a[key], b[key])
        }
      }
      const parts = []
      if (added.length) parts.push('+' + added.length + (added.length === 1 ? ' ' + added[0] : ' titoli'))
      if (removed.length) parts.push('−' + removed.length + (removed.length === 1 ? ' ' + removed[0] : ' titoli'))
      if (fields.length) parts.push(fields.length === 1 ? '1 parametro' : fields.length + ' parametri')
      if (!known) parts.push('Universo non confrontabile')
      if (parts.length) changes[run.id] = { previous, run, known, added, removed, fields, label: parts.join(' · ') }
    }
    previous = run
  }
  return changes
}
