const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const component = fs.readFileSync(path.join(__dirname, '../src/bt/components/BaselineComparison.vue'), 'utf8')
const page = fs.readFileSync(path.join(__dirname, '../src/bt/pages/WatchtowerCronMonitoring.vue'), 'utf8')
const methods = {}
for (const name of ['empiricalLabel', 'empiricalDetails', 'pct']) {
  const match = component.match(new RegExp(`    ${name}\\(([^)]*)\\) \\{([\\s\\S]*?)\\n    \\},`))
  assert.ok(match, name)
  methods[name] = new Function(match[1], match[2])
}

test('shows the empirical value and meaningful detail including unavailable data', () => {
  const value = { status: 'available', method: 'empirical_cumulative_matched_assets_v1', fraction: .0213, percentile: .01065, cumulative: -.0627,
    historical_mean: .0046, historical_windows: 5915, lower_count: 63, upper_count: 5852,
    historical_start: '2000-01-05', historical_end: '2025-12-31' }
  assert.equal(methods.empiricalLabel(value), '2.1%')
  assert.match(methods.empiricalDetails(value), /-6\.27 punti.*1\.1%.*5915/)
  assert.equal(methods.empiricalLabel(null), '—')
  assert.equal(methods.empiricalLabel({ ...value, method: 'empirical_cumulative_v1' }), '—')
  assert.match(methods.empiricalDetails({ ...value, method: 'empirical_cumulative_v1' }), /non ha ancora caricato/)
  assert.equal(methods.empiricalDetails({ status: 'unavailable', reason: 'Campione incompleto' }), 'Campione incompleto')
  assert.equal((page.match(/show-empirical-cumulative/g) || []).length, 2)
})
