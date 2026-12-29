// A missing calendar month is unknown, never evidence of a market holiday.
export function normalClosedMarketDay(day, item, calendar) {
  if (calendar?.days?.[day]) return false
  const receipts = [item?.decisions?.backtest, item?.decisions?.alpaca]
  if (!receipts.every(d => d?.run_status === 'completed' && !d.error &&
    (!d.outcome || d.outcome === 'no_orders') && !(d.orders || []).length)) return false
  if (Object.values(item.settlements || {}).some(rows => rows?.length)) return false
  const comparison = item.comparison
  const declared = receipts.every(d => d.outcome === 'no_orders' &&
    d.reasons?.length === 1 && d.reasons[0]?.code === 'market_closed')
  if (declared) {
    if (comparison?.status !== 'matched' || comparison.diffs?.length) return false
    // A repaired holiday can retain canceled exit orders in the broker audit.
    if (item.alpacaActivity?.some(o => o.intent !== 'CLOSE' || o.status !== 'canceled' ||
      o.filled_qty == null || Number(o.filled_qty) !== 0)) return false
  } else {
    if (!calendar?.covered_months?.includes(day.slice(0, 7)) || item.alpacaActivity?.length ||
      receipts.some(d => (d.reasons || []).some(r => r?.code !== 'reason_unavailable'))) return false
    if (comparison && (comparison.status !== 'error' || !(comparison.diffs || []).length ||
      !comparison.diffs.every(d => d.kind === 'decision_not_communicated'))) return false
  }
  const summary = item.result?.summary || {}
  if (item.result?.status === 'error' || summary.bt_settlement_pending || summary.historical_association_pending ||
    Object.entries(summary.counts || {}).some(([key, count]) => key !== 'matched' && Number(count) > 0)) return false
  return !item.verification
}
