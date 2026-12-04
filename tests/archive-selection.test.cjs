const { test } = require('node:test')
const assert = require('node:assert/strict')
test('initial selection is the last uninterrupted group, including adjacent sessions', async () => {
  const { latestContinuousWindows, recordingGaps } = await import('../src/bt/utils/archiveSelection.mjs')
  const windows = [{ id: 1, start_ns: 0, end_ns: 60e9 }, { id: 2, start_ns: 4000e9, end_ns: 5000e9 }, { id: 3, start_ns: 5001e9, end_ns: 6000e9 }]
  assert.deepEqual(latestContinuousWindows(windows), [2, 3])
  assert.deepEqual(latestContinuousWindows([]), [])
  assert.deepEqual(recordingGaps(windows), [{ from: 60000, to: 4000000 }])
})
test('simulation markers require actual price and unambiguous execution time', async () => {
  const { simulationMarkers } = await import('../src/bt/utils/executionMarkers.mjs')
  const trades = [
    { asset: 'AAPL', entry_side: 'long', size: 2, open_datetime: '2026-07-14T13:30:00Z', price: 100, close_datetime: '2026-07-14T13:31:00Z', exit_price: 101 },
    { asset: 'AAPL', open_datetime: '2026-07-14 00:00:00', price: 100, close_datetime: '2026-07-14T13:31:00Z', pnl: 2 },
    { asset: 'MSFT', open_datetime: '2026-07-14T13:30:00Z', price: 200 },
  ]
  const result = simulationMarkers(trades, 'AAPL', 0, Infinity)
  assert.equal(result.missing, 2)
  assert.deepEqual(result.markers.map(row => [row.side, row.price, row.source]), [['buy', 100, 'simulation'], ['sell', 101, 'simulation']])
})

test('opening during reindexing immediately selects the last published windows and follows completion', async () => {
  const { reconcileArchiveSelection } = await import('../src/bt/utils/archiveSelection.mjs')
  const windows = [{ id: 1, start_ns: 0, end_ns: 60e9 }]
  const initial = { ids: [], initialized: false, manual: false }
  const cached = reconcileArchiveSelection({ state: 'INDEXING', windows }, initial)
  assert.deepEqual(cached.ids, [1])
  assert.equal(cached.reload, true)
  const polling = reconcileArchiveSelection({ state: 'INDEXING', windows }, cached, 'INDEXING')
  assert.equal(polling.reload, false)
  const ready = reconcileArchiveSelection({ state: 'READY', windows: [...windows, { id: 2, start_ns: 4000e9, end_ns: 5000e9 }] }, polling, 'INDEXING')
  assert.deepEqual(ready.ids, [2])
  assert.equal(ready.reload, true)
})

test('first indexing without cached windows selects data once it becomes available', async () => {
  const { reconcileArchiveSelection } = await import('../src/bt/utils/archiveSelection.mjs')
  const waiting = reconcileArchiveSelection({ state: 'INDEXING', windows: [] }, { ids: [], initialized: false, manual: false })
  assert.equal(waiting.initialized, false)
  assert.equal(waiting.reload, false)
  const ready = reconcileArchiveSelection({ state: 'READY', windows: [{ id: 1, start_ns: 0, end_ns: 60e9 }] }, waiting, 'INDEXING')
  assert.deepEqual(ready.ids, [1])
  assert.equal(ready.reload, true)
})

test('completion preserves an explicit empty selection and chosen older windows', async () => {
  const { reconcileArchiveSelection } = await import('../src/bt/utils/archiveSelection.mjs')
  const index = { state: 'READY', windows: [{ id: 1, start_ns: 0, end_ns: 60e9 }, { id: 2, start_ns: 4000e9, end_ns: 5000e9 }] }
  assert.deepEqual(reconcileArchiveSelection(index, { ids: [], initialized: true, manual: true }, 'INDEXING').ids, [])
  assert.deepEqual(reconcileArchiveSelection(index, { ids: [1, 99], initialized: true, manual: true }, 'INDEXING').ids, [1])
})
