const test = require('node:test')
const assert = require('node:assert/strict')
const changes = import('../src/bt/utils/scheduledRuns.mjs')
const row = (id, symbols, extra = {}, schedule_id = 'live') => ({
  id, request_snapshot: { schedule_id, configuration: { symbols, todate: id, ...extra } },
})
test('compares adjacent stored lists, ignoring dates, order and other schedules', async () => {
  const { scheduleChanges } = await changes
  const rows = [row('30', ['NVDA', 'MU']), row('29', ['MU', 'NVDA']),
    row('other', ['X'], {}, 'other'), row('28', ['MU']), row('source', ['AMD'], {}, null)]
  const result = scheduleChanges(rows, 'live')
  assert.deepEqual(Object.keys(result), ['29'])
  assert.equal(result['29'].label, '+1 NVDA')
  assert.equal(result['29'].previous.id, '28')
})
test('captures removals, additions, broker and parameter changes including false and zero', async () => {
  const { scheduleChanges } = await changes
  const a = row('a', ['MU'], { parameters: { hedge: true } })
  const b = row('b', ['AMD'], { parameters: { hedge: false }, broker: { slippage: 0 } })
  const delta = scheduleChanges([b, a], 'live').b
  assert.deepEqual(delta.removed, ['MU'])
  assert.deepEqual(delta.added, ['AMD'])
  assert.deepEqual(delta.fields.map(f => f.after), ['false', '0'])
})
test('missing lists do not imply additions', async () => {
  const { scheduleChanges } = await changes
  const result = scheduleChanges([row('b', ['MU']), row('a')], 'live')
  assert.equal(result.b.known, false)
  assert.deepEqual(result.b.added, [])
})
