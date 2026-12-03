const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const source = fs.readFileSync(path.join(__dirname, '../src/bt/pages/WatchtowerCronMonitoring.vue'), 'utf8')
function method(name, api = null, isAsync = false) {
  const match = source.match(new RegExp(`    ${isAsync ? 'async ' : ''}${name}\\(([^)]*)\\) \\{([\\s\\S]*?)\\n    \\},`))
  assert.ok(match, name)
  return new Function('api', `return ${isAsync ? 'async ' : ''}function(${match[1]}) {${match[2]}}`)(api)
}

test('a day can be recovered without a position or a previous receipt', async () => {
  const calls = []
  const api = { post: async (...args) => { calls.push(args); return { data: { id: 'job-1' } } } }
  const state = { selectedProfile: 'example', $q: { notify() {} }, startCalculationPolling(...args) { calls.push(args) } }
  method('openBacktestRecovery').call(state, '2020-01-03')
  assert.equal(state.recoveryDate, '2020-01-03')
  state.recoveryComment = ' recupero dopo fermo '
  await method('confirmBacktestRecovery', api, true).call(state)
  assert.deepEqual(calls[0], ['/dyn/obs/watchtower/cron/example/backtest-reruns', {
    trading_date: '2020-01-03', cash: null, comment: 'recupero dopo fermo'
  }])
  assert.deepEqual(calls[1], ['job-1', 'example'])
  assert.equal(state.recoveryDialog, false)
})

test('missing comment and a profile changed during the dialog cannot launch recovery', async () => {
  let requests = 0
  const api = { post: async () => { requests++; return { data: { id: 'job-1' } } } }
  const state = { selectedProfile: 'example', $q: { notify() {} } }
  method('openBacktestRecovery').call(state, '2020-01-03')
  await method('confirmBacktestRecovery', api, true).call(state)
  state.recoveryComment = 'recupero'
  state.selectedProfile = 'another'
  await method('confirmBacktestRecovery', api, true).call(state)
  assert.equal(requests, 0)
})

test('positions remain visible when a rerun uses a different ticker list', () => {
  const existing = [{ symbol: 'AAA', side: 'buy', qty: 2 }]
  const recovered = [{ symbol: 'BBB', side: 'buy', qty: 3, entry_price: 90 }]
  const display = method('decisionDisplayOrders').call({}, { orders: existing }, recovered, 'backtest')
  assert.deepEqual(display.map(order => order.symbol), ['AAA', 'BBB'])
  assert.deepEqual(existing, [{ symbol: 'AAA', side: 'buy', qty: 2 }])
})
