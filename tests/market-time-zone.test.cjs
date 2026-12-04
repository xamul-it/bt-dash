const { test } = require('node:test')
const assert = require('node:assert/strict')

test('market chart supports browser local time, New York DST and GMT for the same instant', async () => {
  const { marketTimeZone, marketTime } = await import('../src/bt/utils/marketTimeZone.mjs')
  assert.equal(marketTimeZone('local', 'Asia/Tokyo'), 'Asia/Tokyo')
  assert.equal(marketTimeZone('market', 'Asia/Tokyo'), 'America/New_York')
  assert.equal(marketTimeZone('gmt', 'Asia/Tokyo'), 'UTC')
  const options = { hour: '2-digit', minute: '2-digit', second: '2-digit' }
  const stamp = Date.parse('2026-12-03T21:00:01Z')
  assert.equal(marketTime(stamp, marketTimeZone('local', 'Asia/Tokyo'), options), '06:00:01')
  assert.equal(marketTime(stamp, marketTimeZone('market'), options), '16:00:01')
  assert.equal(marketTime(stamp, marketTimeZone('gmt'), options), '21:00:01')
  assert.equal(marketTime(Date.parse('2026-07-03T21:00:01Z'), marketTimeZone('market'), options), '17:00:01')
  assert.match(marketTime(stamp, 'Asia/Tokyo'), /04\/12\/2026/)
})
