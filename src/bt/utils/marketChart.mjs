import { eventKind, isOutOfSequenceTrade } from './marketFlow.mjs'

export function executionSeriesData(executions, simulated = false) {
  const points = new Map()
  for (const fill of executions) {
    if ((fill.source === 'simulation') !== simulated) continue
    const time = Date.parse(fill.timestamp) / 1000, value = Number(fill.price)
    if (!Number.isFinite(time) || !Number.isFinite(value) || value <= 0) continue
    const previous = points.get(time)
    points.set(time, { time, value, customValues: { fills: [...(previous?.customValues.fills || []), fill] } })
  }
  return [...points.values()].sort((a, b) => a.time - b.time)
}

export function executionHit(point, data, timeCoordinate, priceCoordinate, radius = 10) {
  if (!point) return null
  let best = null, distance = radius * radius
  for (const item of data) {
    const x = timeCoordinate(item.time), y = priceCoordinate(item.value)
    if (x == null || y == null) continue
    const squared = (x - point.x) ** 2 + (y - point.y) ** 2
    if (squared <= distance) { best = item; distance = squared }
  }
  return best
}

export function executionSide(side) {
  return ['buy', 'buy_to_cover'].includes(side) ? 'Acquisto' : ['sell', 'sell_short'].includes(side) ? 'Vendita' : side || 'Operazione non indicata'
}

export function marketSeries (rows) {
  const maps = { bid: new Map(), ask: new Map(), trades: new Map(), bars: new Map() }
  for (const row of rows) {
    if (isOutOfSequenceTrade(row)) continue
    const time = Number.isFinite(row.time) ? row.time : Date.parse(row.timestamp || row.ts) / 1000
    if (!Number.isFinite(time)) continue
    const kind = eventKind(row)
    if (kind === 'quote') {
      if (Number(row.bid_price) > 0) maps.bid.set(time, { time, value: Number(row.bid_price) })
      if (Number(row.ask_price) > 0) maps.ask.set(time, { time, value: Number(row.ask_price) })
    } else if (kind === 'trade' && Number(row.price) > 0) {
      maps.trades.set(time, { time, value: Number(row.price) })
    } else if (kind === 'bar' && ['open', 'high', 'low', 'close'].every(key => Number(row[key]) > 0)) {
      maps.bars.set(time, { time, open: Number(row.open), high: Number(row.high), low: Number(row.low), close: Number(row.close) })
    }
  }
  return Object.fromEntries(Object.entries(maps).map(([key, map]) => [key, [...map.values()].sort((a, b) => a.time - b.time)]))
}
