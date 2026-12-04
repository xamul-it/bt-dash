const { test } = require('node:test')
const assert = require('node:assert/strict')
test('financial market series sort and deduplicate each channel independently', async () => {
  const { marketSeries } = await import('../src/bt/utils/marketChart.mjs')
  const data = marketSeries([
    { time: 2, event_type: 'quote', bid_price: 100, ask_price: 101 },
    { time: 1, event_type: 'quote', bid_price: 99, ask_price: 100 },
    { time: 2, event_type: 'quote', bid_price: 100.5, ask_price: 101.5 },
    { time: 2, event_type: 'trade', price: 101 },
    { time: 3, event_type: 'bar', open: 100, high: 102, low: 99, close: 101 }
  ])
  assert.deepEqual(data.bid, [{ time: 1, value: 99 }, { time: 2, value: 100.5 }])
  assert.equal(data.trades.length, 1)
  assert.equal(data.bars[0].close, 101)
})
test('market series reject invalid timestamps and do not invent OHLC bars', async () => {
  const { marketSeries } = await import('../src/bt/utils/marketChart.mjs')
  const data = marketSeries([{ timestamp: 'invalid', event_type: 'trade', price: 1 }, { time: 1, close: 10 }])
  assert.deepEqual(data, { bid: [], ask: [], trades: [], bars: [] })
})

test('chart filters out-of-sequence trades when conditions are available', async () => {
  const { marketSeries } = await import('../src/bt/utils/marketChart.mjs')
  const data = marketSeries([
    { time: 1, event_type: 'trade', price: 100, conditions: ['@'] },
    { time: 2, event_type: 'trade', price: 185, conditions: ['@', 'Z', 'I'] },
    { time: 3, event_type: 'trade', price: 184, conditions: ['U'] },
    { time: 4, event_type: 'trade', price: 101 }
  ])
  assert.deepEqual(data.trades.map(row => row.value), [100, 101])
})

test('execution points retain the historical fill price and direction independently of current position cost', async () => {
  const { executionSeriesData, executionSide } = await import('../src/bt/utils/marketChart.mjs')
  const buy = { id: 'buy', timestamp: '2026-11-11T21:00:01.390Z', side: 'buy', price: 811.3, qty: 8, symbol: 'MU' }
  const sell = { id: 'sell', timestamp: '2026-11-12T14:30:01Z', side: 'sell', price: 820.1, qty: 8, symbol: 'MU' }
  const points = executionSeriesData([sell, buy, { ...buy, source: 'simulation', price: 761.1 }, { ...buy, price: null }])
  assert.deepEqual(points.map(p => p.value), [811.3, 820.1])
  assert.equal(points[0].customValues.fills[0], buy)
  assert.equal(executionSide(points[0].customValues.fills[0].side), 'Acquisto')
  assert.equal(executionSide(points[1].customValues.fills[0].side), 'Vendita')
  assert.equal(executionSeriesData([{ ...buy, source: 'simulation', price: 761.1 }], true)[0].value, 761.1)
})

test('execution tooltip targets the plotted fill coordinates rather than the candle or the current cost', async () => {
  const { executionSeriesData, executionHit } = await import('../src/bt/utils/marketChart.mjs')
  const data = executionSeriesData([{ timestamp: '2026-11-11T21:00:01.390Z', side: 'buy', price: 811.3 }])
  const x = () => 100, y = value => 900 - value
  assert.equal(executionHit({ x: 101, y: 89 }, data, x, y), data[0])
  assert.equal(executionHit({ x: 100, y: y(761.1) }, data, x, y), null)
  assert.equal(executionHit({ x: 100, y: 89 }, data, () => null, y), null)
  assert.equal(executionHit(null, data, x, y), null)
})
