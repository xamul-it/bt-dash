const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const source = fs.readFileSync(path.join(__dirname, '../src/bt/pages/WatchtowerCronMonitoring.vue'), 'utf8')

test('cron banner shows only the first history row summary and expansion hint', () => {
  const banner = source.match(/<q-banner :class="statusBannerClass"[\s\S]*?<\/q-banner>/)[0]
  assert.match(banner, /latestActivity\.trading_date/)
  assert.match(banner, /latestActivity\.detail \|\| latestActivity\.statusLabel/)
  assert.match(banner, /Apri la riga corrispondente/)
  assert.doesNotMatch(banner, /statusHeadline|statusSubline|resultDetail/)
  assert.match(source, /latestActivity\(\) \{\s*return this\.reconciliationRows\[0\] \|\| null/)
  assert.doesNotMatch(source, /In attesa di riconciliazione:|Da analizzare nello storico:|Sono divergenze\/esiti da verificare/)
})

function computed(name) {
  return new Function(source.match(new RegExp(`    ${name}\\(\\) \\{([\\s\\S]*?)\\n    \\},`))[1])
}

test('banner color and icon follow the current row, not historical pending or other checks', () => {
  const context = { latestActivity: { badgeColor: 'positive' }, pendingCount: 8,
    statusHeadline: 'Ultimo ingresso coerente · arretrati da recuperare',
    overview: { open_guardrail_alerts: [{}], latest_drift_check: { status: 'warning' } } }
  assert.equal(computed('statusBannerClass').call(context), 'bg-positive')
  assert.equal(computed('statusIcon').call(context), 'check_circle')
  context.latestActivity.badgeColor = 'negative'
  assert.equal(computed('statusBannerClass').call(context), 'bg-negative')
  assert.equal(computed('statusIcon').call(context), 'error')
  context.latestActivity.badgeColor = 'orange'
  assert.equal(computed('statusBannerClass').call(context), 'bg-orange text-dark')
  assert.equal(computed('statusIcon').call(context), 'warning')
  context.latestActivity = null
  assert.equal(computed('statusBannerClass').call(context), 'bg-grey-7')
  assert.equal(computed('statusIcon').call(context), 'info')
})

test('performance warning identifies different realised dates, including zero returns', () => {
  const window = (days, series) => ({ days, comparison: { recent: { daily_series: series } } })
  const context = {
    comparisonWindows: [window(10, [['2026-10-29', -0.03], ['2026-11-11', 0]])],
    alpacaComparisonWindows: [window(10, [['2026-11-10', 0.05], ['2026-11-11', 0]])],
  }
  assert.deepEqual(computed('differentComparisonDays').call(context), [
    { days: 10, backtestOnly: ['2026-10-29'], alpacaOnly: ['2026-11-10'] },
  ])
  context.alpacaComparisonWindows = context.comparisonWindows
  assert.deepEqual(computed('differentComparisonDays').call(context), [])
})

test('manual closure is on the open Backtest order row', () => {
  const row = source.match(/<q-item v-for="\(order, index\) in [^"]+"[\s\S]*?<\/q-item>/)[0]
  assert.match(row, /source === 'backtest'.*status === 'pending'/)
  assert.match(row, /label="Chiudi Backtest"/)
  assert.match(row, /openManualClose\(backtestOrderSettlement\(order, props\.row\.settlements\?\.backtest\)\)/)
})

test('manual cancellation excludes the order from the day return and shows its reason', () => {
  const extract = name => new Function('return ' + source.match(new RegExp(`    ${name}\\([^\\n]*\\) \\{[\\s\\S]*?\\n    \\},`))[0].trim().replace(/,$/, '').replace(name + '(', 'function ('))()
  const cancelled = { source: 'backtest', status: 'error', symbol: 'AAA', side: 'buy', detail: { manual_cancelled: true, manual_comment: 'ordine errato' } }
  const closed = { source: 'backtest', status: 'closed', entry_price: 100, qty: 2, pnl: 10 }
  assert.equal(extract('originalDayReturn')([cancelled, closed]), 5)
  assert.equal(extract('originalDayReturn')([cancelled]), null)
  const context = { backtestOrderSettlement: () => cancelled }
  assert.match(extract('backtestOrderSettlementText').call(context, {}, []), /ANNULLATO manualmente.*ordine errato/)
  assert.match(source, /label="Motivo della forzatura \*"/)
  assert.match(source, /label="Motivo dell'annullamento \*"/)
})

 test('performance warning shows only the first differing window', () => {
  const banner = source.match(/<q-banner v-if="differentComparisonDays.length"[\s\S]*?<\/q-banner>/)[0]
  assert.match(banner, /differentComparisonDays\[0\]\.days/)
  assert.match(banner, /Da questa finestra in poi/)
  assert.doesNotMatch(banner, /v-for=/)
})
