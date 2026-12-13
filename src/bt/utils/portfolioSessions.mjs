const nyClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
})

const nyDay = time => {
  const p = Object.fromEntries(nyClock.formatToParts(new Date(time * 1000)).map(part => [part.type, part.value]))
  return `${p.year}-${p.month}-${p.day}`
}

const nextDay = date => {
  const day = new Date(`${date}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() + 1)
  return day.toISOString().slice(0, 10)
}

export function portfolioSession(time, calendar = {}) {
  const date = nyDay(time)
  if (!calendar.covered_months?.includes(date.slice(0, 7))) return 'UNKNOWN'
  const day = calendar.days?.[date]
  if (day && time >= day.pm && time < day.close) {
    return time < day.rth ? 'PM' : time < day.ah ? 'RTH' : 'AH'
  }
  // Overnight belongs to the following trading day. Its start is always
  // 20:00 New York, even when the preceding day closed early.
  if (day && time < day.pm && time >= day.pm - 8 * 3600) return 'ON'
  const tomorrow = nextDay(date)
  if (!calendar.covered_months?.includes(tomorrow.slice(0, 7))) return 'UNKNOWN'
  const next = calendar.days?.[tomorrow]
  if (next && time >= next.pm - 8 * 3600 && time < next.pm) return 'ON'
  return 'C'
}

export function standardPortfolioPoints(points, timeframe, calendar = {}) {
  if (!/^(\d+)(Min|H)$/i.test(timeframe || '')) return points
  return points.filter(point => {
    const time = typeof point.timestamp === 'number' ? point.timestamp : Date.parse(point.timestamp) / 1000
    return !Number.isFinite(time) || portfolioSession(time, calendar) !== 'C'
  })
}

export function closedMarketEquity(points, timeframe, session, calendar, now, bounds) {
  if (session !== 'standard' || !/^(\d+)(Min|H)$/i.test(timeframe || '') ||
      !bounds || Date.parse(bounds.until) < now * 1000 || Date.parse(bounds.after) > now * 1000 ||
      portfolioSession(now, calendar) !== 'C') return null
  const valid = points.filter(point => Number.isFinite(Date.parse(point.timestamp)) &&
    Date.parse(point.timestamp) <= now * 1000 && point.equity != null && point.equity !== '' &&
    Number.isFinite(Number(point.equity)))
  return valid.reduce((latest, point) => !latest || Date.parse(point.timestamp) > Date.parse(latest.timestamp) ? point : latest, null)
}

// The broker can reset its position marks to the regular close in C. Only
// estimate from trades belonging to the most recent completed AH session.
export function closedMarketPositionPnl(positions, calendar, now) {
  if (portfolioSession(now, calendar) !== 'C') return { status: 'inactive' }
  const days = Object.values(calendar.days || {}).filter(day => Number.isFinite(day.ah) && Number.isFinite(day.close) && day.close <= now)
  const last = days.sort((a, b) => b.close - a.close)[0]
  if (!last || !positions.length) return { status: positions.length ? 'unavailable' : 'empty' }
  for (let cursor = last.close; cursor <= now; cursor += 86400) {
    if (!calendar.covered_months?.includes(nyDay(cursor).slice(0, 7))) return { status: 'unavailable' }
  }
  const values = []
  for (const position of positions) {
    const time = Date.parse(position.market_trade_at) / 1000
    const price = Number(position.market_trade_price), entry = Number(position.avg_entry_price), qty = Number(position.qty)
    if (!Number.isFinite(time) || time < last.ah || time >= last.close ||
        !position.market_trade_price || !Number.isFinite(price) || price <= 0 ||
        !position.avg_entry_price || !Number.isFinite(entry) || entry <= 0 ||
        !position.qty || !Number.isFinite(qty) || qty === 0 || !['long', 'short'].includes(position.side)) return { status: 'unavailable' }
    values.push({ pnl: Math.abs(qty) * (price - entry) * (position.side === 'short' ? -1 : 1), time })
  }
  return { status: 'estimated', pnl: values.reduce((sum, row) => sum + row.pnl, 0), oldest: Math.min(...values.map(row => row.time)) }
}

export function sessionBoundaries(series, timeframe, calendar = {}) {
  const match = /^(\d+)(Min|H)$/i.exec(timeframe || '')
  if (!match) return []
  const step = Number(match[1]) * (match[2].toLowerCase() === 'h' ? 3600 : 60)
  const result = []
  for (let i = 1; i < series.length; i++) {
    const prev = series[i - 1], next = series[i]
    const current = portfolioSession(next.time, calendar)
    const previous = portfolioSession(prev.time, calendar)
    if (current === 'UNKNOWN' || current === previous || next.time <= prev.time) continue
    if (next.time - prev.time > step * 2) {
      // Do not invent a boundary across a compressed interval.
      const day = calendar.days?.[nyDay(next.time)]
      if (day && [day.pm, day.rth, day.ah, day.pm - 8 * 3600].includes(next.time) && current !== 'C') {
        result.push({ logical: i, label: current })
      }
      continue
    }
    if (current === 'C' && series[i + 1] && series[i + 1].time - next.time > step * 2) continue
    result.push({ logical: i, label: current })
  }
  return result
}

export function sessionShading(series, timeframe, calendar = {}) {
  if (!/^(\d+)(Min|H)$/i.test(timeframe || '')) return []
  return series.map(point => portfolioSession(point.time, calendar))
}

export function sessionLines(chart, boundaries, labels = false, sessions = []) {
  const colors = { PM: 'rgba(234, 179, 8, 0.045)', AH: 'rgba(139, 92, 246, 0.045)', ON: 'rgba(59, 130, 246, 0.06)', C: 'rgba(100, 116, 139, 0.07)' }
  const view = {
    zOrder: () => 'bottom',
    renderer: () => ({
      draw(target) {
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          context.save()
          context.strokeStyle = 'rgba(100, 116, 139, 0.55)'
          context.fillStyle = '#64748b'
          context.lineWidth = 1
          context.setLineDash([4, 4])
          context.font = '11px sans-serif'
          for (let i = 0; i < sessions.length; i++) {
            const color = colors[sessions[i]]
            if (!color) continue
            const left = chart.timeScale().logicalToCoordinate(i)
            const right = chart.timeScale().logicalToCoordinate(i + 1)
            if (left == null || right == null || right < 0 || left > mediaSize.width) continue
            context.fillStyle = color
            context.fillRect(left, 0, right - left, mediaSize.height)
          }
          context.fillStyle = '#64748b'
          for (const boundary of boundaries) {
            const x = chart.timeScale().logicalToCoordinate(boundary.logical)
            if (x == null || x < 0 || x > mediaSize.width) continue
            context.beginPath()
            context.moveTo(x, 0)
            context.lineTo(x, mediaSize.height)
            context.stroke()
            if (labels) context.fillText(boundary.label, x + 4, 13)
          }
          context.restore()
        })
      }
    })
  }
  const views = [view]
  return { paneViews: () => views }
}
