const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH })
  try {
    const snapshot = process.env.PORTFOLIO_FIXTURE ? JSON.parse(readFileSync(process.env.PORTFOLIO_FIXTURE)) : {
      account: { equity: '7190.11', cash: '-8019.31', buying_power: '10509.14', currency: 'USD' },
      positions: [{ symbol: 'MU', side: 'long', qty: '7', avg_entry_price: '761.1', current_price: '730', market_value: '5110', unrealized_pl: '-217.7' }]
    }
    assert.ok(snapshot.positions.length)
    const money = value => new Intl.NumberFormat('it-IT', { style: 'currency', currency: snapshot.account.currency || 'USD' }).format(Number(value))
    const page = await browser.newPage({ ignoreHTTPSErrors: true, serviceWorkers: 'block', viewport: { width: 1440, height: 1100 } })
    const errors = [], requests = []
    let scenario = 'conflicting-sip'
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname
      requests.push(path)
      let data = [], status = 200
      if (path.endsWith('/auth/status')) data = { authed: true }
      else if (path.endsWith('/al/contexts')) data = [{ portfolio_key_id: 'live', profile: 'live', display_name: 'Live', paper: false }]
      else if (path.endsWith('/al/portfolio')) {
        data = { account: snapshot.account, positions: scenario === 'flat' ? [] : snapshot.positions.map((position, i) => {
          const row = { ...position }
          if (scenario !== 'no-sip') { row.market_trade_price = Number(position.avg_entry_price) + 100; row.market_trade_at = '2026-12-04T00:59:59Z' }
          if (scenario === 'missing-pnl' && i === 0) delete row.unrealized_pl
          return row
        }) }
        if (scenario === 'broker-unavailable') { status = 503; data = { error: 'Broker non disponibile' } }
      } else if (path.endsWith('/al/portfolio-history')) data = { timeframe: '5Min', cache: { mode: 'remote+cached' }, points: [600000, 300000, 0].map(offset => ({ timestamp: new Date(Date.now() - offset).toISOString(), equity: Number(snapshot.account.equity) })) }
      else if (path.endsWith('/al/orders')) data = { orders: [] }
      else if (path.endsWith('/al/activities')) data = { activities: [], cache: { mode: 'remote+cached' }, truncated: false }
      else if (path.endsWith('/al/trading-calendar')) data = { days: {}, covered_months: [], missing_months: [] }
      await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    })
    await page.goto(`${process.env.DASH_PREVIEW_URL || 'https://bt-dash.ilz.it'}/dash/#/Alpaca`)
    const metric = page.locator('.text-caption').filter({ hasText: /^P&L aperto Alpaca$/ }).locator('..').locator('.text-h6')
    const total = snapshot.positions.reduce((sum, p) => sum + Number(p.unrealized_pl), 0)
    await metric.getByText(money(total), { exact: true }).waitFor()
    for (const p of snapshot.positions) {
      const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name: p.symbol, exact: true }) })
      for (const field of ['current_price', 'market_value', 'unrealized_pl']) await row.getByRole('cell', { name: money(p[field]), exact: true }).first().waitFor()
    }
    assert.equal(await page.getByRole('columnheader', { name: 'Ultimo trade SIP', exact: true }).count(), 0)
    assert.equal(await page.getByRole('columnheader', { name: 'Prezzo Alpaca', exact: true }).count(), 1)
    await page.screenshot({ path: '/tmp/portfolio-broker-valuation-desktop.png', fullPage: true })
    async function refresh(next) {
      scenario = next
      const response = page.waitForResponse(r => r.url().includes('/al/portfolio?'))
      await page.getByRole('button', { name: 'Aggiorna', exact: true }).click()
      await response
      await page.waitForFunction(() => !document.querySelector('.q-btn--loading'))
    }
    await refresh('no-sip')
    assert.equal(await metric.innerText(), money(total))
    await refresh('missing-pnl')
    assert.equal(await metric.innerText(), '—')
    await refresh('flat')
    assert.equal(await metric.innerText(), money(0))
    await refresh('broker-unavailable')
    assert.equal(await metric.innerText(), '—')
    await page.getByText('Conto / posizioni: Broker non disponibile', { exact: true }).waitFor()
    await refresh('no-sip')
    assert.equal(await metric.innerText(), money(total))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: '/tmp/portfolio-broker-valuation-mobile.png', fullPage: true })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2), false)
    assert.ok(requests.some(p => p.endsWith('/al/portfolio')))
    assert.deepEqual(errors, [])
    console.log(`PASS broker prices/values/P&L, conflicting or missing SIP, missing broker P&L, flat portfolio, API error and recovery, mobile; ${snapshot.positions.length} position responses`)
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
