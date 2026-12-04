const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  try {
    const base = Date.parse('2026-12-03T21:00:00Z') / 1000
    const fallback = {
      index: { windows: [{ id: 1, start_ns: base * 1e9, end_ns: (base + 180) * 1e9, date: '2026-12-03', session: 'After-hours', event_count: 8 }] },
      bars: { rows: Array.from({ length: 4 }, (_, i) => ({ time: base + i * 60, timestamp: new Date((base + i * 60) * 1000).toISOString(), event_type: 'bar', open: 761, high: 764, low: 760, close: 762, volume: 100 })), start: base, end: base + 180 },
      ticks: { rows: Array.from({ length: 4 }, (_, i) => ({ time: base + i * 60, timestamp: new Date((base + i * 60) * 1000).toISOString(), event_type: 'quote', bid_price: 761, ask_price: 762 })), start: base, end: base + 180 }
    }
    const fixture = process.env.ARCHIVE_FIXTURE ? JSON.parse(readFileSync(process.env.ARCHIVE_FIXTURE)) : fallback
    const page = await browser.newPage({ ignoreHTTPSErrors: true, serviceWorkers: 'block', viewport: { width: 1440, height: 1100 } })
    let state = 'INDEXING'
    const errors = [], chartRequests = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url()), path = url.pathname
      let data = []
      if (path.endsWith('/auth/status')) data = { authed: true }
      else if (path.endsWith('/al/contexts')) data = []
      else if (path.endsWith('/quote-monitor/archives')) data = { rows: [{ symbol: 'MU', bytes: 10000, modified_at: base }] }
      else if (path.endsWith('/archives/MU/index')) data = { ...fixture.index, state, progress: .8 }
      else if (path.endsWith('/archives/MU/chart')) {
        const mode = url.searchParams.get('mode'); chartRequests.push({ mode, state })
        data = mode === 'bars' ? fixture.bars : fixture.ticks
      }
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) })
    })
    const url = process.env.RECORDED_MARKET_URL || 'https://bt-dash.ilz.it/dash/#/Zmq/History?symbol=MU'
    await page.goto(url)
    await page.waitForFunction(() => document.querySelector('[aria-label="Grafico barre native"][data-range-from]'), null, { timeout: 6000 })
    await page.getByText('Aggiornamento in corso: il grafico mostra', { exact: false }).waitFor({ timeout: 6000 })
    assert.ok(chartRequests.some(r => r.mode === 'bars' && r.state === 'INDEXING'))
    assert.ok(chartRequests.some(r => r.mode === 'ticks' && r.state === 'INDEXING'))
    const bars = page.getByRole('img', { name: 'Grafico barre native', exact: true })
    const png = await bars.screenshot()
    const candlePixels = await page.evaluate(async data => {
      const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode()
      const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height
      const context = canvas.getContext('2d'); context.drawImage(image, 0, 0)
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
      let count = 0
      for (let i = 0; i < pixels.length; i += 4) if ((pixels[i] === 38 && pixels[i + 1] === 166 && pixels[i + 2] === 154) || (pixels[i] === 239 && pixels[i + 1] === 83 && pixels[i + 2] === 80)) count++
      return count
    }, png.toString('base64'))
    assert.ok(candlePixels > 10, 'Native candles must actually be painted during index rebuilding')
    await page.screenshot({ path: '/tmp/recorded-index-refresh.png', fullPage: true })
    const beforeReady = chartRequests.length
    state = 'READY'
    await page.getByText('Aggiornamento in corso: il grafico mostra', { exact: false }).waitFor({ state: 'hidden' })
    await page.waitForTimeout(300)
    assert.ok(chartRequests.length > beforeReady, 'Completion refreshes the available chart data')
    assert.ok(await bars.getAttribute('data-range-from'))
    state = 'INDEXING'
    await page.reload()
    await page.getByText('Aggiornamento in corso: il grafico mostra', { exact: false }).waitFor()
    await page.getByRole('button', { name: 'Deseleziona tutte', exact: true }).click()
    const beforeDeselected = chartRequests.length
    state = 'READY'
    await page.waitForTimeout(2200)
    assert.equal(chartRequests.length, beforeDeselected, 'Completion must respect explicit deselection')
    await page.getByText(/^0 finestre selezionate su /).waitFor()
    assert.deepEqual(errors, [])
    console.log(`PASS cached chart painted during INDEXING, READY refresh and intentional deselection; ${fixture.bars.rows.length} native bars, ${fixture.ticks.rows.length} ticks`)
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
