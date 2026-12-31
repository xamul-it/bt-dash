<template>
  <q-expansion-item v-model="open" class="q-mb-md rounded-borders" :class="{ 'backtest-open': open }"
    icon="science" label="Laboratorio · Confronto storico"
    caption="Simulazioni giornaliere con benchmark salvato" @before-show="loadRuns">
    <q-card flat bordered>
      <q-card-section>
        <div class="row items-center q-col-gutter-sm">
          <q-select class="col" outlined dense emit-value map-options v-model="selected"
            label="Simulazione" :options="options" :loading="loading" @update:model-value="loadSeries" />
          <q-btn flat round icon="refresh" aria-label="Aggiorna confronti" :disable="loading" @click="loadRuns" />
        </div>
        <div v-if="error" role="alert" class="text-negative q-mt-sm">{{ error }}</div>
        <div v-else-if="!loading && !options.length" class="q-mt-sm">Nessun confronto giornaliero salvato.</div>
        <template v-if="comparison">
          <div class="text-caption q-my-sm">
            {{ comparison.start }} → {{ comparison.end }} · {{ comparison.sessions }} sedute · Backtest indipendente dal portafoglio Alpaca
          </div>
          <div class="row q-col-gutter-md q-mb-sm">
            <div v-for="side in sides" :key="side.key" class="col-12 col-md-6">
              <div class="text-subtitle2">{{ side.label }}</div>
              <div class="row q-gutter-x-md">
                <div v-for="metric in metrics" :key="metric.key">
                  <div class="text-caption">{{ metric.label }}</div>
                  <strong>{{ format(comparison[side.key][metric.key], metric.key) }}</strong>
                </div>
              </div>
              <q-btn v-if="side.id" flat dense no-caps color="primary" icon="tune" label="Parametri e risultati"
                :to="{ path: '/ExecuteStrategy', query: { run: side.id } }" />
            </div>
          </div>
          <equity-curve :points="comparison.run.points" :comparison-points="comparison.benchmark.points"
            :drawdown-points="comparison.run.drawdown" />
          <div class="text-caption">Benchmark tratteggiato · Drawdown della simulazione · Sharpe annualizzato su 252 sedute a tasso zero</div>
          <div v-if="current?.archive?.notes" class="q-mt-sm text-body2">{{ current.archive.notes }}</div>
        </template>
      </q-card-section>
    </q-card>
  </q-expansion-item>
</template>

<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useRoute } from 'vue-router'
import { api } from 'boot/axios'
import EquityCurve from './EquityCurve.vue'
import { compareDaily, comparisonRuns } from '../utils/watchtowerBacktest.mjs'

const route = useRoute()
const open = ref(false)
const selected = ref(route.query.run || null)
const rows = shallowRef([])
const sources = shallowRef([])
const comparison = shallowRef(null)
const loading = ref(false)
const error = ref('')
const metrics = [{ key: 'cagr', label: 'CAGR' }, { key: 'dd', label: 'Max DD' }, { key: 'sharpe', label: 'Sharpe' }]
const label = row => row.archive?.label || row.request_snapshot.configuration.label || row.result.strategy
const options = computed(() => rows.value.map(row => ({ value: row.id, label: label(row) })))
const current = computed(() => rows.value.find(r => r.id === selected.value))
const sides = computed(() => {
  const name = current.value.result.benchmark?.source_name
  const source = sources.value.find(b => b.name === name)
  return [
    { key: 'run', label: label(current.value), id: selected.value },
    { key: 'benchmark', label: source?.label || name || 'Benchmark', id: source?.source_job_id },
  ]
})
function format(value, key) {
  return value == null ? '—' : value.toLocaleString('it-IT', {
    style: key === 'sharpe' ? 'decimal' : 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2,
  })
}
const endpoint = '/dyn/simulations'
let request = 0
async function loadRuns() {
  const token = ++request
  loading.value = true
  comparison.value = null
  error.value = ''
  try {
    const [jobs, benchmarks] = await Promise.all([api.get(endpoint + '/jobs'), api.get(endpoint + '/benchmarks')])
    if (token !== request) return
    rows.value = comparisonRuns(jobs.data)
    sources.value = benchmarks.data
    selected.value ||= rows.value[0]?.id
    if (current.value) await loadSeries()
    else if (selected.value) {
      selected.value = null
      error.value = 'Confronto non disponibile. Seleziona un altro run.'
    }
  } catch {
    if (token === request) error.value = 'Impossibile caricare i confronti del Laboratorio.'
  } finally {
    if (token === request) loading.value = false
  }
}
async function loadSeries() {
  const token = ++request
  loading.value = true
  error.value = ''
  comparison.value = null
  try {
    const path = endpoint + '/jobs/' + selected.value + '/artifacts/'
    const [run, benchmark] = await Promise.all(['returns.csv', 'benchmark.csv'].map(file =>
      api.get(path + file, { responseType: 'text' })))
    if (token === request) comparison.value = compareDaily(run.data, benchmark.data)
  } catch (e) {
    if (token === request) error.value = e.isAxiosError ? 'Serie non disponibili.' : e.message
  } finally {
    if (token === request) loading.value = false
  }
}
onMounted(() => { if (selected.value) open.value = true })
</script>
