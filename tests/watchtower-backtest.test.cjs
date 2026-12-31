const test = require('node:test')
const assert = require('node:assert/strict')
const utils = import('../src/bt/utils/watchtowerBacktest.mjs')
const csv = 'index,return\n2024-01-01,0\n2024-01-02,-0.2\n2025-01-01,0.5\n'

test('historical comparison uses full returns and slices benchmark before compounding', async () => {
  const { compareDaily } = await utils
  const result = compareDaily(csv, csv.replace('2024-01-01', '2023-12-29,2\n2024-01-01'))
  assert.equal(result.sessions, 3)
  assert.deepEqual(result.run, result.benchmark)
  assert.ok(Math.abs(result.run.dd + .2) < 1e-10)
  assert.ok(Math.abs(result.run.cagr - (1.2 ** (365.2425 / 366) - 1)) < 1e-10)
  assert.ok(Math.abs(result.run.sharpe - .1 * Math.sqrt(252 / .13)) < 1e-10)
})

test('incomplete or malformed data are not silently aligned', async () => {
  const { compareDaily } = await utils
  for (const bad of [csv.replace('01-02', '01-03'), csv.replace('-0.2', ''), csv.replace('01-02', '01-01'), csv.replace('-0.2','-1')]) {
    assert.throws(() => compareDaily(csv, bad))
  }
})

test('show only completed visible daily comparisons and prioritize pins', async () => {
  const { comparisonRuns } = await utils
  const row = { id: 'a', status: 'completed', kind: 'simulation', request_snapshot: { configuration: { timeframe: 'daily' } },
    result: { artifacts: ['benchmark.csv', 'returns.csv'] } }
  assert.deepEqual(comparisonRuns([row, { ...row, status: 'running' }, { ...row, archive: { hidden: true } },
    { ...row, result: {} }, { ...row, id: 'b', archive: { pinned: true } }]).map(r => r.id), ['b', 'a'])
})
