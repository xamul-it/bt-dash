const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  try {
    const page = await browser.newPage({ timezoneId: 'Europe/Rome', ignoreHTTPSErrors: true, serviceWorkers: 'block', viewport: { width: 1440, height: 1100 } })
    const errors = [], base = Date.parse('2026-11-11T20:59:00Z') / 1000
    page.on('pageerror', e => errors.push(e.message))
    const fills = [
      { id: 'buy', symbol: 'MU', side: 'buy', price: 811.3, qty: 8, timestamp: '2026-11-11T21:00:01.390Z' },
      { id: 'sell', symbol: 'MU', side: 'sell', price: 813, qty: 8, timestamp: '2026-11-11T21:02:01Z' }
    ]
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url()), path = url.pathname
      let data = []
      if (path.endsWith('/auth/status')) data = { authed: true }
      else if (path.endsWith('/al/contexts')) data = [{ portfolio_key_id: 'live', paper: false, display_name: 'Live' }]
      else if (path.endsWith('/al/portfolio')) data = { positions: [{ symbol: 'MU', qty: 7, side: 'long', avg_entry_price: 761.1 }] }
      else if (path.endsWith('/al/activities')) data = { activities: fills, cache: { mode: 'remote+cached' } }
      else if (path.endsWith('/quote-monitor/archives')) data = { rows: [{ symbol: 'MU', bytes: 10000, modified_at: base }] }
      else if (path.endsWith('/archives/MU/index')) data = { state: 'READY', windows: [{ id: 1, start_ns: base * 1e9, end_ns: (base + 300) * 1e9, date: '2026-11-11', session: 'After-hours', event_count: 100 }] }
      else if (path.endsWith('/archives/MU/chart')) {
        const bars = url.searchParams.get('mode') === 'bars'
        const rows = Array.from({ length: 6 }, (_, i) => ({ time: base + i * 60, timestamp: new Date((base + i * 60) * 1000).toISOString(), event_type: bars ? 'bar' : 'quote', open: 812, high: 814.24, low: 810.77, close: 812.14, volume: 100, bid_price: 812, ask_price: 812.2 }))
        data = { rows, start: base, end: base + 300, visible_events: rows.length, events: 100, sampled: false }
      }
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) })
    })
    await page.goto(process.env.RECORDED_MARKET_URL || 'https://bt-dash.ilz.it/dash/#/Zmq/History?symbol=MU')
    const bars = page.getByRole('img', { name: 'Grafico barre native', exact: true })
    await bars.waitFor()
    await page.getByLabel('Fuso orario grafici', { exact: true }).waitFor()
    await page.getByText('PMC 761,1', { exact: false }).first().waitFor()
    await page.getByText('Periodo delle registrazioni mostrate:', { exact: false }).waitFor()
    await page.waitForTimeout(500)
    async function markerLocations() {
      // Locate the actual purple pixels rendered by the chart, not a projected test marker.
      const png = await bars.screenshot()
      return page.evaluate(async data => {
        const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode()
        const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height
        const context = canvas.getContext('2d'); context.drawImage(image, 0, 0)
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data, points = []
        for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
          const i = (y * canvas.width + x) * 4
          if (pixels[i] === 123 && pixels[i + 1] === 31 && pixels[i + 2] === 162) {
            let group = points.find(p => Math.abs(p.x / p.count - x) < 12 && Math.abs(p.y / p.count - y) < 12)
            if (!group) { group = { x: 0, y: 0, count: 0 }; points.push(group) }
            group.x += x; group.y += y; group.count++
          }
        }
        return points.map(p => ({ x: p.x / p.count, y: p.y / p.count })).sort((a, b) => a.x - b.x)
      }, png.toString('base64'))
    }
    async function hover(index, expected) {
      const points = await markerLocations(); assert.equal(points.length, 2)
      const bounds = await bars.boundingBox()
      await page.mouse.move(bounds.x + points[index].x, bounds.y + points[index].y)
      const tooltip = page.getByRole('tooltip', { name: 'Dettagli eseguito' }).first()
      await tooltip.waitFor(); assert.match(await tooltip.innerText(), expected)
      return tooltip
    }
    const buy = await hover(0, /Acquisto · Prezzo 811,3/)
    assert.match(await buy.innerText(), /11\/11\/2026, 22:00:01/)
    assert.match(await buy.innerText(), /Quantità 8/)
    await page.screenshot({ path: '/tmp/market-execution-tooltip-desktop.png', fullPage: true })
    await page.mouse.move(0, 0)
    await hover(1, /Vendita · Prezzo 813/)
    await page.mouse.move(0, 0)
    await page.getByLabel('Fuso orario grafici', { exact: true }).click()
    await page.getByRole('option').filter({ hasText: 'Ora mercato' }).click()
    const ny = await hover(0, /Acquisto · Prezzo 811,3/)
    assert.match(await ny.innerText(), /11\/11\/2026, 16:00:01/)
    assert.match(await ny.innerText(), /America\/New_York/)
    await page.mouse.move(0, 0)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2), false)
    await page.getByLabel('Fuso orario grafici', { exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: '/tmp/market-execution-tooltip-mobile.png', fullPage: true })
    assert.deepEqual(errors, [])
    console.log('PASS actual rendered buy/sell markers, execution prices, historical fill vs current cost, shared time zone and mobile; fixture API data')
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
