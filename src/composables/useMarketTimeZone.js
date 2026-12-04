import { computed, ref, watch } from 'vue'
import { marketTimeZone } from '../bt/utils/marketTimeZone.mjs'

const storageKey = 'market-chart-time-zone'
let saved
try { saved = localStorage.getItem(storageKey) } catch (_) { /* Storage can be disabled. */ }
const timeZoneMode = ref(['local', 'market', 'gmt'].includes(saved) ? saved : 'local')
watch(timeZoneMode, value => {
  try { localStorage.setItem(storageKey, value) } catch (_) { /* Keep the choice for this tab. */ }
})

export function useMarketTimeZone() {
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const timeZoneOptions = [
    { label: `Ora locale · ${localZone}`, value: 'local' },
    { label: 'Ora mercato · New York', value: 'market' },
    { label: 'GMT · UTC', value: 'gmt' }
  ]
  const timeZone = computed(() => marketTimeZone(timeZoneMode.value, localZone))
  return { timeZoneMode, timeZoneOptions, timeZone }
}
