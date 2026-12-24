<template>
  <q-page class="q-pa-md">
    <div class="row items-center q-col-gutter-md q-mb-md">
      <div class="col">
        <div class="text-h5">
          Watchtower — {{ selectedProfile || 'Profili Cron' }}
          <span v-if="profileTitleLabel">· {{ profileTitleLabel }}</span>
          <q-badge v-if="overview?.registry" :color="overview.registry.paper ? 'blue-grey' : 'deep-orange'" class="q-ml-sm" vertical-align="middle">
            {{ overview.registry.paper ? 'paper' : 'LIVE' }}
          </q-badge>
        </div>
        <div class="text-caption text-grey-7">
          <template v-if="overview?.registry">Strategia: {{ overview.registry.assigned_strategy }}</template>
          <template v-else>Strategie schedulate a barra daily (overnight_ah e simili)</template>
          <q-btn v-if="overview?.current_version" flat round dense icon="info" size="sm" class="q-ml-xs" @click="paramsDialog = true">
            <q-tooltip>Vedi e copia i parametri correnti</q-tooltip>
          </q-btn>
        </div>
      </div>
      <div class="col-auto row q-col-gutter-sm items-center">
        <DashboardFavorite kind="cron" :id="selectedProfile || ''" />
        <q-btn label="Recupera giornata" color="primary" outline no-caps
          :disable="!selectedProfile || calculationActive" @click="openBacktestRecovery()" />
        <div class="col-auto">
          <q-select
            v-model="selectedProfile"
            :options="profileOptions"
            label="Profilo"
            dense
            outlined
            emit-value
            map-options
            style="min-width: 220px"
            @update:model-value="loadOverview"
          />
        </div>
        <div class="col-auto">
          <q-btn
            flat
            round
            icon="refresh"
            :loading="loading"
            @click="loadOverview"
          />
        </div>
      </div>
    </div>

    <q-banner v-if="loadError" class="bg-red-1 text-red-9 q-mb-md" rounded>
      {{ loadError }}
    </q-banner>

    <q-dialog v-model="paramsDialog">
      <q-card style="min-width: 620px; max-width: 95vw">
        <q-card-section class="row items-center q-pb-none">
          <div class="text-h6">{{ paramsDialogTitle }}</div>
          <q-space />
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>
        <q-card-section>
          <div class="text-caption text-grey-7 q-mb-xs">Strategia</div>
          <pre class="stratargs-pre">{{ dialogParamsText }}</pre>
          <template v-if="paramsDialogBacktestVisible">
            <div class="text-caption text-grey-7 q-mb-xs">Replay Backtest</div>
            <pre class="stratargs-pre">{{ backtestParamsText }}</pre>
          </template>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat icon="content_copy" label="Copia" color="primary" @click="copyCurrentParams" />
          <q-btn flat label="Chiudi" v-close-popup />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <div v-if="!selectedProfile && !loading" class="text-grey-6 q-pa-lg text-center">
      Nessun profilo trovato nel registro. I profili appaiono qui appena hanno almeno un dato in una delle Fasi D/A/C/B.
    </div>

      <q-dialog v-model="recoveryDialog" persistent>
        <q-card style="min-width: 380px; max-width: 95vw">
          <q-card-section>
            <div class="text-h6">Riesegui Backtest</div>
            <div>Profilo {{ selectedProfile }}</div>
            <div class="text-caption q-mb-sm">Recupera una giornata con codice, configurazione e dati disponibili al rilancio. Può creare gli ingressi mancanti e recuperare le uscite. Usa il calendario condiviso.</div>
            <q-input v-model="recoveryDate" type="date" label="Giornata da recuperare *" stack-label :disable="recoverySaving" />
            <q-input v-model="recoveryCash" type="number" min="0" step="any" label="Capitale Backtest" hint="Obbligatorio se il run precedente non lo ha registrato." :disable="recoverySaving" />
            <q-input v-model="recoveryComment" type="textarea" label="Motivo del recupero *" :disable="recoverySaving" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat label="Indietro" :disable="recoverySaving" v-close-popup />
            <q-btn color="primary" label="Riesegui Backtest" :loading="recoverySaving" @click="confirmBacktestRecovery" />
          </q-card-actions>
        </q-card>
      </q-dialog>

    <template v-if="overview">
      <q-dialog v-model="manualCloseDialog">
        <q-card style="min-width: 360px; max-width: 95vw">
          <q-card-section>
            <div class="text-h6">Chiusura manuale Backtest</div>
            <div>{{ manualClosePosition?.symbol }} · ingresso {{ manualClosePosition?.entry_date }} · quantità {{ manualClosePosition?.qty }}</div>
            <div class="text-caption text-grey-7">Inserisci data e prezzo di uscita. Il prezzo sarà registrato come manuale.</div>
            <q-input v-model="manualCloseDate" type="date" label="Data di uscita" stack-label />
            <q-input v-model="manualClosePrice" type="number" min="0" step="any" label="Prezzo di uscita" />
            <q-input v-model="manualCloseComment" type="textarea" label="Motivo della forzatura *" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat label="Annulla" v-close-popup />
            <q-btn color="primary" label="Chiudi Backtest" :loading="manualCloseSaving" @click="confirmManualClose" />
          </q-card-actions>
        </q-card>
      </q-dialog>
      <q-dialog v-model="manualCancelDialog">
        <q-card style="min-width: 360px; max-width: 95vw">
          <q-card-section>
            <div class="text-h6">Annulla ordine Backtest</div>
            <div>{{ manualCancelPosition?.symbol }} · {{ manualCancelPosition?.trading_date }}</div>
            <div class="text-caption text-grey-7">L'ordine sarà escluso dai risultati Backtest e resterà visibile come annullato.</div>
            <q-input v-model="manualCancelComment" type="textarea" label="Motivo dell'annullamento *" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat label="Indietro" v-close-popup />
            <q-btn color="negative" label="Annulla ordine" :loading="manualCloseSaving" @click="confirmManualCancel" />
          </q-card-actions>
        </q-card>
      </q-dialog>
      <!-- Status banner: capire in 10 secondi se c'è un problema -->
      <q-banner :class="statusBannerClass" rounded class="q-mb-md text-white">
        <template #avatar>
          <q-icon :name="statusIcon" size="2rem" />
        </template>
        <template v-if="latestActivity">
          <div class="text-subtitle1">
            <b>{{ latestActivity.trading_date }}</b>
            — {{ latestActivity.detail || latestActivity.statusLabel }}
          </div>
          <div v-if="isExpandable(latestActivity)" class="text-caption">
            Apri la riga corrispondente qui sotto per vedere ordini, quantità e stato broker.
          </div>
        </template>
        <div v-else class="text-subtitle1">Nessun run o riconciliazione ancora registrato per questo profilo.</div>
      </q-banner>

      <!-- Performance vs storia -->
      <q-card flat bordered class="q-mb-md">
        <q-card-section>
          <div class="text-subtitle2 text-grey-8">Backtest recente rispetto alla baseline Backtrader</div>
        </q-card-section>
        <q-separator />
        <q-card-section>
            <q-card v-if="calculationJob" flat bordered class="q-mb-sm bg-grey-1">
              <q-card-section class="q-py-sm">
                <div class="row items-center q-col-gutter-sm">
                  <div class="col">
                    <b>{{ calculationJob.kind === 'backtest_recovery' ? 'Recupero Backtest' : 'Ricalcolo' }}:</b> {{ calculationStatusText }}
                    <div v-if="calculationJob.kind === 'backtest_recovery'" class="text-caption">{{ calculationJob.request_snapshot?.trading_date }} · Motivo: {{ calculationJob.request_snapshot?.comment }}</div>
                    <div v-if="calculationJob.kind === 'backtest_recovery' && calculationJob.result" class="text-caption">Ingressi creati: {{ (calculationJob.result.created || []).join(', ') || 'nessuno' }} · Chiuse: {{ (calculationJob.result.closed || []).join(', ') || 'nessuna' }} · Preservate: {{ (calculationJob.result.preserved || []).join(', ') || 'nessuna' }}</div>
                    <div class="text-caption text-grey-7">
                      Fase {{ calculationJob.phase || calculationJob.status }} ·
                      heartbeat {{ formatTimestamp(calculationJob.heartbeat_at || calculationJob.updated_at) }}
                    </div>
                    <div v-if="calculationPollingError" class="text-negative text-caption">
                      Errore di monitoraggio: {{ calculationPollingError }}
                    </div>
                  </div>
                  <div class="col-auto">
                    <q-btn flat dense no-caps color="primary" label="Log" @click="openCalculationLog" />
                  </div>
                </div>
                <q-linear-progress v-if="calculationJob.progress_total" class="q-mt-sm" rounded
                  :value="calculationJob.progress_done / calculationJob.progress_total" />
                <div v-if="calculationJob.error" class="text-negative text-caption q-mt-xs">{{ calculationJob.error }}</div>
              </q-card-section>
            </q-card>
          <q-expansion-item v-if="recoveryHistory.length" dense label="Tentativi di recupero Backtest" class="q-mb-sm">
            <q-list dense>
              <q-item v-for="job in recoveryHistory" :key="job.id">
                <q-item-section>
                  <q-item-label>{{ job.request_snapshot?.trading_date }} · {{ job.status }} · {{ formatTimestamp(job.created_at) }}</q-item-label>
                  <q-item-label caption>Motivo: {{ job.request_snapshot?.comment }}</q-item-label>
                </q-item-section>
                <q-item-section side><q-btn flat dense label="Log" @click="openCalculationLog(job.id)" /></q-item-section>
              </q-item>
            </q-list>
          </q-expansion-item>
          <div v-if="!selectedBaseline" class="text-grey-6">
            Crea e seleziona una baseline per confrontarla con la finestra recente.
          </div>
          <template v-else>
            <div class="row q-col-gutter-sm items-center q-mb-sm">
              <div class="col-12 col-md">
                <q-select v-model="selectedBaselineId" :options="baselineOptions" dense outlined emit-value map-options
                  label="Baseline" @update:model-value="loadOverview" />
              </div>
              <div class="col-auto">
                <q-btn flat no-caps color="primary" icon="description" label="stats.html"
                  :href="baselineStatsUrl(selectedBaseline) || undefined" target="_blank" rel="noopener noreferrer"
                  :disable="!baselineStatsUrl(selectedBaseline)" />
                <q-btn flat no-caps color="primary" icon="info" label="Parametri run"
                  @click="baselineDetail = selectedBaseline; baselineDetailDialog = true" />
              </div>
              <div class="col-auto">
                <q-btn color="primary" icon="refresh" label="Ricalcola ultime 25 giornate"
                  :loading="calculationActive" :disable="rebuildDisabled" @click="confirmBacktestRebuild">
                  <q-tooltip>{{ rebuildDisabledReason || 'Sostituisce soltanto le evidenze Backtest delle 25 sessioni mostrate nella conferma.' }}</q-tooltip>
                </q-btn>
              </div>
            </div>
            <div class="text-body1">Baseline Backtrader storica confrontata con i risultati Backtest recenti della riconciliazione giornaliera.</div>
            <q-banner v-if="differentComparisonDays.length" dense class="bg-orange-1 text-dark q-mt-sm">
              Le finestre Backtest e Alpaca non contengono sempre le stesse giornate: i valori delle due tabelle non sono direttamente confrontabili.
              <div class="text-caption">
                {{ differentComparisonDays[0].days }} giornate: solo Backtest {{ differentComparisonDays[0].backtestOnly.join(', ') || 'nessuna' }}; solo Alpaca {{ differentComparisonDays[0].alpacaOnly.join(', ') || 'nessuna' }}. Da questa finestra in poi il confronto tra le due tabelle non è affidabile.
              </div>
            </q-banner>
            <BaselineComparison :selected-baseline="selectedBaseline" :windows="comparisonWindows" show-empirical-cumulative
              daily-series-label="risultati giornalieri dei run"
              calendar-note="Le finestre contengono 3, 5…25 giornate valide, saltando quelle aperte o senza trade." />
          </template>
        </q-card-section>
      </q-card>

      <!-- Alpaca vs baseline Backtrader -->
      <q-card flat bordered class="q-mb-md">
        <q-card-section>
          <div class="text-subtitle2 text-grey-8">Alpaca recente rispetto alla baseline Backtrader</div>
        </q-card-section>
        <q-separator />
        <q-card-section>
          <div v-if="!selectedBaseline" class="text-grey-6">
            Crea e seleziona una baseline Backtrader per confrontarla con i risultati Alpaca recenti.
          </div>
          <template v-else>
            <div class="text-body1">
              Baseline Backtrader storica confrontata con gli eseguiti Alpaca recenti. Le giornate valide sono selezionate indipendentemente dal Backtest.
            </div>
            <div v-if="differentComparisonDays.length" class="text-warning text-weight-medium q-mt-xs">
              Le date differiscono tra le due tabelle: vedi il dettaglio sopra la tabella Backtest.
            </div>
            <BaselineComparison :selected-baseline="selectedBaseline" :windows="alpacaComparisonWindows" show-empirical-cumulative
              daily-series-label="risultati giornalieri dei run"
              calendar-note="I risultati Alpaca includono soltanto uscite eseguite; la baseline è Backtrader. Le finestre contengono 3, 5…25 giornate valide, saltando quelle aperte o senza trade." />
          </template>
        </q-card-section>
      </q-card>

      <!-- Storico riconciliazioni -->
      <q-card id="reconciliation-table" flat bordered class="q-mb-md">
        <q-card-section>
          <div class="row items-center q-col-gutter-sm">
            <div class="col text-subtitle2 text-grey-8">Riconciliazione giornaliera</div>
            <div class="col-auto"><q-select v-model="historyDays" dense outlined emit-value map-options :options="historyDayOptions" label="Mostra ultimi" style="min-width: 160px" /></div>
          </div>
        </q-card-section>
        <q-separator />
        <DailyReconciliationTable :rows="reconciliationRows" :columns="reconciliationColumns"
          :expanded="expandedDays" :expandable="isExpandable" @toggle="toggleDay">
          <template #summary="props">
              <q-td key="trading_date" :props="props">
                <strong v-if="props.row.change">{{ props.row.trading_date }}</strong>
                <span v-else>{{ props.row.trading_date }}</span>
                <q-icon
                  v-if="props.row.change"
                  :name="changeIcon(props.row.change.kind)"
                  color="primary"
                  size="16px"
                  class="q-ml-xs"
                >
                  <q-tooltip>{{ props.row.change.label }}</q-tooltip>
                </q-icon>
              </q-td>
              <q-td key="status" :props="props">
                <q-badge :color="props.row.badgeColor">{{ props.row.statusLabel }}</q-badge>
              </q-td>
              <q-td key="day_return" :props="props">
                <div class="day-return">
                  <span class="day-return__tag">BT</span>
                  <span class="day-return__val" :class="pctClass(originalDayReturn(props.row.settlements?.backtest))">
                    {{ fmtDayRet(originalDayReturn(props.row.settlements?.backtest)) }}
                  </span>
                  <span class="day-return__tag">Alpaca</span>
                  <span class="day-return__val" :class="pctClass(originalDayReturn(props.row.settlements?.alpaca))">
                    {{ fmtDayRet(originalDayReturn(props.row.settlements?.alpaca)) }}
                  </span>
                </div>
              </q-td>
              <q-td key="detail" :props="props">{{ props.row.detail }}</q-td>
          </template>
          <template #detail="props">
                <div class="q-pa-sm">
                  <q-btn label="Riesegui Backtest" color="primary" outline dense no-caps class="q-mb-sm"
                    :disable="calculationActive" @click="openBacktestRecovery(props.row.trading_date)" />
                  <template v-if="props.row.raw && !props.row.marketClosed && !props.row.verification && props.row.raw.status !== 'error'">
                    <ul class="q-my-xs q-pl-md">
                      <li
                        v-for="(line, i) in dayReading(props.row.raw)"
                        :key="`summary-${i}`"
                        class="text-body2"
                        :class="line.cls"
                      >{{ line.text }}</li>
                    </ul>
                    <q-separator class="q-my-sm" />
                  </template>
                  <template v-if="Object.keys(props.row.decisions || {}).length">
                    <div class="text-subtitle2 q-mb-xs">Decisioni di ingresso — {{ props.row.trading_date }}</div>
                    <div class="text-caption text-grey-8 q-mb-sm">
                      Stato immediato del run: gli ordini Alpaca sono quelli inviati/rilevati dal broker. Backtrader mostra il piano locale d'ingresso, non un trade completo già eseguito.
                    </div>
                    <div class="entry-receipts">
                      <div v-for="source in ['backtest', 'alpaca']" :key="source" class="entry-receipt">
                        <div class="row items-center q-gutter-sm q-mb-xs">
                          <b>{{ source === 'alpaca' ? 'Alpaca' : backtestReceiptTitle(props.row.settlements?.backtest) }}</b>
                          <q-badge :color="decisionColor(props.row.decisions?.[source])">
                            {{ decisionState(props.row.decisions?.[source]) }}
                          </q-badge>
                        </div>
                        <div v-if="!props.row.decisions?.[source]" class="text-grey-6 text-caption">Nessuna ricevuta del run.</div>
                        <template v-else>
                          <div v-if="props.row.decisions[source].error" class="text-negative text-caption">{{ decisionErrorText(props.row.decisions[source]) }}</div>
                          <div v-if="source === 'backtest' && props.row.decisions[source].payload?.recovery" class="text-caption text-primary">
                            Run recuperato · Motivo: {{ props.row.decisions[source].payload.recovery.recovery_comment }}
                          </div>
                          <div class="text-caption text-grey-8 q-mb-xs">Barra del segnale: {{ receiptSignalDate(props.row.decisions[source]) || 'non disponibile' }}</div>
                          <div v-if="!decisionDisplayOrders(props.row.decisions[source], props.row.settlements?.[source], source).length" class="text-caption text-grey-7">
                            Nessun ordine. {{ props.row.marketClosed ? 'Mercato chiuso secondo il calendario.' : decisionReasons(props.row.decisions[source]) }}
                          </div>
                          <q-list v-else dense bordered separator class="bg-white">
                              <q-item v-for="(order, index) in decisionDisplayOrders(props.row.decisions[source], props.row.settlements?.[source], source)" :key="`${source}-${index}`">
                                <q-item-section>
                                  <q-item-label>
                                    {{ orderText(order, source, props.row.settlements?.[source]) }}
                                    <q-icon v-if="orderBrokerDetail(order, source, props.row.settlements?.[source])" name="info_outline" size="15px" class="cursor-help q-ml-xs">
                                      <q-tooltip max-width="520px">{{ orderBrokerDetail(order, source, props.row.settlements?.[source]) }}</q-tooltip>
                                    </q-icon>
                                  </q-item-label>
                                  <q-item-label caption :class="orderSignalMismatch(props.row.decisions[source], order) ? 'text-negative' : 'text-grey-7'">
                                    Barra {{ order.symbol }}: {{ receiptOrderDate(props.row.decisions[source], order) || 'non disponibile' }}<template v-if="orderSignalMismatch(props.row.decisions[source], order)"> · diversa dalla barra del segnale</template>
                                  </q-item-label>
                                  <q-item-label
                                    v-if="source === 'backtest' && backtestOrderSettlement(order, props.row.settlements?.backtest)"
                                    caption
                                    :class="pctClass(backtestOrderSettlement(order, props.row.settlements?.backtest).pnl_pct)"
                                  >
                                    {{ backtestOrderSettlementText(order, props.row.settlements?.backtest, props.row.verification) }}
                                  </q-item-label>
                                  <q-item-label
                                    v-if="source === 'alpaca' && alpacaOrderSettlement(order, props.row.settlements?.alpaca)"
                                    caption
                                    :class="pctClass(alpacaOrderSettlement(order, props.row.settlements?.alpaca).pnl_pct)"
                                  >
                                    {{ alpacaOrderSettlementText(order, props.row.settlements?.alpaca) }}
                                  </q-item-label>
                                </q-item-section>
                                <q-item-section v-if="source === 'backtest' && backtestOrderSettlement(order, props.row.settlements?.backtest)?.status === 'pending'" side>
                                  <q-btn dense outline no-caps color="primary" label="Chiudi Backtest"
                                    :disable="!backtestOrderSettlement(order, props.row.settlements?.backtest)?.entry_price || !backtestOrderSettlement(order, props.row.settlements?.backtest)?.qty || !backtestOrderSettlement(order, props.row.settlements?.backtest)?.entry_date"
                                    @click="openManualClose(backtestOrderSettlement(order, props.row.settlements?.backtest))">
                                    <q-tooltip>Chiude soltanto questa posizione Backtest con data e prezzo manuali.</q-tooltip>
                                  </q-btn>
                                  <q-btn dense outline no-caps color="negative" label="Annulla ordine" class="q-mt-xs"
                                    @click="openManualCancel(backtestOrderSettlement(order, props.row.settlements?.backtest))" />
                                </q-item-section>
                              </q-item>
                          </q-list>
                          <div v-if="decisionReasons(props.row.decisions[source])" class="text-caption text-orange-9 q-mt-xs">
                            {{ decisionReasons(props.row.decisions[source]) }}
                          </div>
                          <div v-if="source === 'backtest'" class="text-caption text-grey-7 q-mt-xs">
                            {{ backtestSettlementExplanation(props.row.settlements?.backtest) }}
                          </div>
                        </template>
                      </div>
                    </div>
                  </template>

                  <template v-if="(props.row.alpacaActivity || []).length">
                    <q-expansion-item dense class="q-mt-md" :label="`Ordini Alpaca ricevuti dal broker — ${props.row.trading_date}`" header-class="text-primary text-weight-medium">
                      <div class="text-caption text-grey-8 q-mb-sm">
                        Include le chiusure OPG del mattino: sono eventi distinti dalla decisione CLS di ingresso mostrata sopra.
                      </div>
                      <q-list dense bordered separator class="bg-white">
                        <q-item v-for="order in props.row.alpacaActivity" :key="order.alpaca_order_id">
                          <q-item-section>
                            <q-item-label>{{ alpacaActivityText(order) }}</q-item-label>
                            <q-item-label caption>{{ alpacaActivityDetail(order) }}</q-item-label>
                          </q-item-section>
                        </q-item>
                      </q-list>
                    </q-expansion-item>
                  </template>

                  <div v-if="props.row.verification" class="q-mt-md">
                    <div class="text-subtitle2">Verifiche replay Backtest — separate dalle decisioni originali</div>
                    <div v-if="props.row.verification.status === 'failed'" class="text-negative">
                      Replay fallito: {{ props.row.verification.error || 'dettaglio non disponibile' }}
                    </div>
                    <template v-else>
                      <div v-for="check in props.row.verification.evidence?.checks || []" :key="check.symbol" class="text-caption q-mt-xs">
                        {{ replayCheckText(check) }}
                      </div>
                      <div v-if="!(props.row.verification.evidence?.checks || []).length" class="text-caption">
                        {{ replayVerificationText(props.row.verification) }}
                      </div>
                    </template>
                  </div>

                  <template v-if="props.row.raw && !props.row.verification">
                  <div class="text-caption text-grey-8 q-mb-xs">
                    Replay su commit <code>{{ (props.row.raw.core_commit || '—').slice(0, 10) }}</code>
                    <q-badge
                      v-if="props.row.raw.core_commit_resolution"
                      outline
                      :color="props.row.raw.core_commit_resolution === 'exact' ? 'positive' : 'orange'"
                      class="q-ml-xs"
                    >{{ props.row.raw.core_commit_resolution }}</q-badge>
                    <span v-if="daySummary(props.row.raw).cash_used">
                      — cash usato ${{ num(daySummary(props.row.raw).cash_used) }}</span>
                    <span v-if="daySummary(props.row.raw).bt_entry_count != null">
                      — {{ daySummary(props.row.raw).bt_entry_count }} ingressi attesi dal backtest</span>
                  </div>

                  <div v-if="commitCaveat(props.row.raw)" class="text-caption text-orange-9 q-mb-xs">
                    ⚠ {{ commitCaveat(props.row.raw) }}
                  </div>

                  <q-expansion-item dense label="Parametri Backtrader usati in questo replay" class="q-mb-xs">
                    <div class="text-caption text-grey-7 q-mb-xs">
                      Versione parametri #{{ props.row.raw.params_version_id || '—' }}; <code>auction: true</code> è la
                      traduzione di esecuzione documentata per il backtest.
                    </div>
                    <pre class="stratargs-pre">{{ JSON.stringify(backtestStratargs(replayParamsVersion(props.row.raw)), null, 2) }}</pre>
                  </q-expansion-item>

                  <div v-if="replayFailed(props.row.raw)" class="text-negative">
                    Replay del backtest fallito: {{ props.row.raw.error || 'errore sconosciuto' }}
                  </div>

                  <template v-else>
                    <div class="text-caption text-grey-6 q-mt-sm">
                      Risultato storico non migrato: nessun prezzo operativo viene ricavato da questo confronto.
                    </div>
                    <div v-if="props.row.raw.replay_outpath" class="text-caption text-grey-6">
                      Output replay: <code>{{ props.row.raw.replay_outpath }}</code>
                    </div>
                  </template>
                  </template>
                </div>
          </template>
        </DailyReconciliationTable>
      </q-card>

      <!-- Timeline parametri completa -->
      <q-card flat bordered>
        <q-card-section>
          <div class="text-subtitle2 text-grey-8">Cosa è cambiato nel tempo</div>
        </q-card-section>
        <q-separator />
        <q-card-section v-if="changeMarkers.length" class="q-py-sm">
          <div class="text-caption text-grey-7 q-mb-xs">Marcatori: <b>automatico</b> = cambio rilevato di parametri/codice; <b>manuale</b> = nota operativa.</div>
          <div class="row q-gutter-xs">
            <q-badge v-for="marker in changeMarkers" :key="marker.id" outline :color="marker.source === 'manuale' ? 'deep-purple' : 'primary'" class="q-pa-xs">
              {{ formatDate(marker.trading_date) }} · {{ marker.label }}
              <span v-if="marker.source === 'automatico' && (marker.code_git_ref || marker.core_commit)" class="q-ml-xs">{{ marker.code_git_ref || marker.core_commit.slice(0, 8) }}</span>
            </q-badge>
          </div>
        </q-card-section>
        <q-list separator>
          <q-item v-for="v in reversedTimeline" :key="v.id">
            <q-item-section>
              <q-item-label>
                {{ formatDate(v.effective_from_date) }} → {{ v.effective_to_date ? formatDate(v.effective_to_date) : 'oggi' }}
                <q-badge :color="v.source === 'observed_run' ? 'positive' : 'grey-6'" class="q-ml-sm">
                  {{ v.source === 'observed_run' ? 'osservato' : 'ricostruito' }}
                </q-badge>
              </q-item-label>
              <q-item-label caption>
                commit codice: {{ v.core_commit ? v.core_commit.slice(0, 10) : 'non registrato' }}
                —
                <q-btn flat dense no-caps color="primary" label="Parametri" @click="openParams(v)">
                  <q-tooltip>{{ JSON.stringify(v.stratargs || {}, null, 2) }}</q-tooltip>
                </q-btn>
              </q-item-label>
            </q-item-section>
          </q-item>
        </q-list>
      </q-card>
    </template>

    <q-dialog v-model="baselineDetailDialog" maximized>
      <q-card v-if="baselineDetail">
        <q-bar>
          <div>Parametri run baseline — {{ baselineDetail.label }} (#{{ baselineDetail.id }})</div>
          <q-space />
          <q-btn dense flat icon="close" v-close-popup />
        </q-bar>
        <q-card-section class="q-gutter-md">
          <div><b>Run ID:</b> <code>{{ baselineDetail.run_id || 'non disponibile' }}</code></div>
          <div>
            <b>Leva broker:</b> {{ baselineDetail.run_config?.margin_leverage ?? baselineDetail.result_snapshot?.input_margin_leverage ?? 'n/d' }}× ·
            <b>Esposizione massima:</b> {{ baselineDetail.effective_params?.max_exposure ?? baselineDetail.params?.max_exposure ?? 'n/d' }}×
          </div>
          <q-btn v-if="baselineStatsUrl(baselineDetail)" outline no-caps color="primary" icon="open_in_new"
            label="Apri stats.html" :href="baselineStatsUrl(baselineDetail)" target="_blank" rel="noopener noreferrer" />
          <div class="text-caption text-grey-7">Parametri salvati nel run della baseline selezionata; non sono la configurazione corrente del profilo.</div>
          <div class="text-subtitle2">Parametri strategia richiesti</div>
          <pre class="stratargs-pre">{{ JSON.stringify(baselineDetail.params || {}, null, 2) }}</pre>
          <div class="text-subtitle2">Parametri strategia effettivi (inclusi i default)</div>
          <pre class="stratargs-pre">{{ JSON.stringify(baselineDetail.effective_params || {}, null, 2) }}</pre>
          <div class="text-subtitle2">Configurazione del run</div>
          <pre class="stratargs-pre">{{ JSON.stringify(baselineDetail.run_config || {}, null, 2) }}</pre>
          <div><b>Commit applicazione:</b> <code>{{ baselineDetail.code_commit || 'non disponibile' }}</code></div>
          <div><b>Commit bt-core:</b> <code>{{ baselineDetail.core_commit || 'non disponibile' }}</code></div>
        </q-card-section>
      </q-card>
    </q-dialog>

    <q-dialog v-model="calculationLogDialog">
      <q-card style="min-width: 700px; max-width: 95vw">
        <q-card-section class="row items-center q-pb-none"><div class="text-h6">Log calcolo</div><q-space /><q-btn flat round dense icon="close" v-close-popup /></q-card-section>
        <q-card-section><pre class="stratargs-pre">{{ calculationLogText || 'Nessun output disponibile.' }}</pre></q-card-section>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script>
import BaselineComparison from '../components/BaselineComparison.vue'
import DashboardFavorite from '../components/DashboardFavorite.vue'
import DailyReconciliationTable from '../components/DailyReconciliationTable.vue'
import { api } from 'boot/axios'
import { constants } from 'boot/constants'
import { receiptSignalDate, receiptOrderDate, orderSignalMismatch } from '../utils/entryReceiptDates.mjs'
import { normalClosedMarketDay } from '../utils/watchtowerMarketClosure.mjs'

const CATEGORY_LABELS = {
  never_submitted: 'atteso dal backtest ma nessun ordine reale trovato',
  live_order_not_filled: 'ordine reale inviato ma non eseguito (rifiutato / annullato / in sospeso)',
  partial_fill: 'ordine reale eseguito solo parzialmente',
  extra_live_order: 'ordine reale senza corrispondenza nel backtest (possibile divergenza di segnale/dati)',
  matched: 'combacia con il backtest',
  exit_missing: 'posizione entrata ma mai chiusa: nessun ordine di uscita reale',
  exit_not_filled: 'ordine di uscita inviato ma non eseguito (scaduto / rifiutato / in sospeso)',
  exit_partial_fill: 'uscita eseguita solo in parte: posizione ancora parzialmente aperta',
}

const EXIT_ISSUE_LABELS = {
  missing: 'nessun ordine di uscita',
  partial_fill: 'uscita parziale',
}

export default {
  name: 'WatchtowerCronMonitoring',
  components: { BaselineComparison, DailyReconciliationTable, DashboardFavorite },
  data() {
    return {
      profiles: [],
      selectedProfile: null,
      overview: null,
      tradingCalendar: {},
      loading: false,
      loadError: '',
      expandedDays: [],
      selectedBaselineId: null,
      baselineDetail: null,
      baselineDetailDialog: false,
      markerDate: new Date().toISOString().slice(0, 10),
      markerLabel: '',
      markerSaving: false,
      paramsDialog: false,
      paramsDialogVersion: null,
      historyDays: 25,
      historyDayOptions: [10, 25, 50].map(value => ({ value, label: `${value} giornate` })),
      calculationJob: null,
      recoveryHistory: [],
      calculationTimer: null,
      calculationRequestVersion: 0,
      calculationPollingError: '',
      calculationLogDialog: false,
      calculationLogText: '',
      manualCloseDialog: false,
      manualClosePosition: null,
      manualCloseDate: '',
      manualClosePrice: '',
      manualCloseComment: '',
      manualCancelDialog: false,
      manualCancelPosition: null,
      manualCancelComment: '',
      recoveryDialog: false,
      recoveryDate: '',
      recoveryCash: '',
      recoveryComment: '',
      recoverySaving: false,
      recoveryProfile: null,
      manualCloseSaving: false,
    }
  },
  computed: {
    profileOptions() {
      return this.profiles.map((p) => ({
        label: `${p.profile} (${p.strategy || 'strategia sconosciuta'})`,
        value: p.profile,
      }))
    },
    profileTitleLabel() {
      const label = String(this.overview?.registry?.display_name || '').trim()
      return label && label.toLowerCase() !== String(this.selectedProfile || '').trim().toLowerCase()
        ? label
        : ''
    },
    latestResult() {
      const results = this.overview?.reconciliation_results || []
      return results.length ? results[0] : null
    },
    latestActivity() {
      return this.reconciliationRows[0] || null
    },
    latestEntryComparison() {
      const comparisons = this.overview?.entry_comparisons || []
      return comparisons.length ? comparisons[0] : null
    },
    historicalEntryIssues() {
      const latestDate = String(this.latestEntryComparison?.trading_date || '').slice(0, 10)
      if (!latestDate) return []
      return (this.overview?.entry_comparisons || []).filter((item) => {
        const day = String(item.trading_date || '').slice(0, 10)
        return day < latestDate && ['diverged', 'error'].includes(item.status) &&
          !this.reconciliationRows.some(row => row.sortDate === day && row.marketClosed)
      }).slice(0, 10).map((item) => {
        const day = String(item.trading_date).slice(0, 10)
        const diffs = item.diffs || []
        const first = diffs[0] || {}
        return {
          day,
          label: this.formatDate(day),
          status: item.status,
          kind: item.status === 'error' ? 'run fallito' : 'ingressi divergenti',
          detail: first.error || first.category || first.kind || this.entryComparisonLabel(item),
        }
      })
    },
    pendingCount() {
      return this.pendingDates.length
    },
    pendingDates() {
      const today = new Date().toISOString().slice(0, 10)
      return (this.overview?.pending_queue || []).filter((pending) => String(pending.trading_date).slice(0, 10) < today).map((pending) => {
        const day = String(pending.trading_date).slice(0, 10)
        return {
          day,
          label: this.formatDate(day),
          detail: pending.reason === 'no_exit_leg_evidence_yet'
            ? 'in attesa dell’evidenza di chiusura'
            : (pending.reason || 'in attesa di elaborazione'),
        }
      })
    },
    currentParamsEqual() {
      const version = this.overview?.current_version
      if (!version) return true
      return JSON.stringify(version.stratargs || {}) === JSON.stringify(this.backtestStratargs(version))
    },
    currentParamsText() {
      return JSON.stringify(this.overview?.current_version?.stratargs || {}, null, 2)
    },
    backtestParamsText() {
      return JSON.stringify(this.backtestStratargs(this.overview?.current_version), null, 2)
    },
    dialogParamsVersion() { return this.paramsDialogVersion || this.overview?.current_version || null },
    dialogParamsText() { return JSON.stringify(this.dialogParamsVersion?.stratargs || {}, null, 2) },
    paramsDialogTitle() { return this.paramsDialogVersion ? 'Parametri della versione storica' : 'Parametri correnti' },
    paramsDialogBacktestVisible() {
      const version = this.dialogParamsVersion
      return version && JSON.stringify(version.stratargs || {}) !== JSON.stringify(this.backtestStratargs(version))
    },
    baselineOptions() { return (this.overview?.baselines || []).map((b) => ({ label: `${b.label} (${this.dateRange(b)})`, value: b.id })) },
    selectedBaseline() {
      const rows = this.overview?.baselines || []
      return rows.find((b) => b.id === this.selectedBaselineId) || rows[0] || null
    },
    calculationActive() { return ['queued', 'running'].includes(this.calculationJob?.status) },
    rebuildDisabled() { return !this.selectedBaseline || this.calculationActive },
    rebuildDisabledReason() {
      if (!this.selectedBaseline) return 'Seleziona una baseline completa.'
      if (this.calculationActive) return 'È già attivo un calcolo pesante per questo profilo.'
      return ''
    },
    calculationStatusText() {
      const job = this.calculationJob
      if (!job) return ''
      if (job.status === 'running' && job.progress_total) return `${job.progress_done}/${job.progress_total} giornate`
      if (job.status === 'completed') return `completato (${job.progress_done}/${job.progress_total || 25})`
      if (job.status === 'failed') return `fallito dopo ${job.progress_done}/${job.progress_total || 25} giornate`
      if (job.status === 'interrupted') return 'interrotto al riavvio; non rilanciato automaticamente'
      return job.status
    },
    comparisonWindows() {
      return [3, 5, 10, 15, 20, 25].map((days) => ({
        days,
        comparison: this.referenceMatchesSelection ? this.overview?.reconciliation_statistics?.backtest?.[String(days)] || null : null,
      }))
    },
    alpacaComparisonWindows() {
      return [3, 5, 10, 15, 20, 25].map((days) => ({
        days,
        comparison: this.referenceMatchesSelection ? this.overview?.reconciliation_statistics?.alpaca?.[String(days)] || null : null,
      }))
    },
    differentComparisonDays() {
      return this.comparisonWindows.map((window, index) => {
        const backtest = window.comparison?.recent?.daily_series
        const alpaca = this.alpacaComparisonWindows[index]?.comparison?.recent?.daily_series
        if (!Array.isArray(backtest) || !Array.isArray(alpaca) || !backtest.length || !alpaca.length) return null
        const btDays = new Set(backtest.filter(([, value]) => value != null).map(([day]) => day))
        const alpacaDays = new Set(alpaca.filter(([, value]) => value != null).map(([day]) => day))
        const backtestOnly = [...btDays].filter(day => !alpacaDays.has(day))
        const alpacaOnly = [...alpacaDays].filter(day => !btDays.has(day))
        return backtestOnly.length || alpacaOnly.length ? { days: window.days, backtestOnly, alpacaOnly } : null
      }).filter(Boolean)
    },
    replayParamsVersion() {
      return (result) => {
        const id = result?.params_version_id
        const versions = this.overview?.timeline || []
        return versions.find((version) => version.id === id) || this.overview?.current_version || null
      }
    },
    referenceMatchesSelection() {
      return this.overview?.reconciliation_statistics?.baseline_id === this.selectedBaselineId
    },
    reversedTimeline() {
      return [...(this.overview?.timeline || [])].reverse()
    },
    changeMarkers() {
      return [...(this.overview?.change_markers || [])].sort((a, b) => String(b.trading_date).localeCompare(String(a.trading_date)))
    },
    automaticChangesByDate() {
      const changes = {}
      for (const marker of this.overview?.change_markers || []) {
        if (marker.source !== 'automatico' || !['params', 'code', 'both'].includes(marker.change_kind)) continue
        changes[String(marker.trading_date).slice(0, 10)] = {
          kind: marker.change_kind,
          label: marker.label,
        }
      }
      return changes
    },
    reconciliationColumns() {
      return [
        { name: 'expand', label: '', field: 'expand', align: 'left' },
        { name: 'trading_date', label: 'Giorno', field: 'trading_date', align: 'left' },
        { name: 'status', label: 'Esito', field: 'statusLabel', align: 'left' },
        { name: 'day_return', label: 'Guadagno giorno', field: 'day_return', align: 'left' },
        { name: 'detail', label: 'Dettaglio', field: 'detail', align: 'left' },
      ]
    },
    reconciliationRows() {
      const results = this.overview?.reconciliation_results || []
      const decisions = this.overview?.entry_decisions || []
      const settlements = this.overview?.entry_settlements || []
      const comparisons = this.overview?.entry_comparisons || []
      const alpacaActivity = this.overview?.alpaca_order_activity || []
      const byDate = new Map()
      results.forEach((r) => {
        const day = String(r.trading_date).slice(0, 10)
        byDate.set(day, { result: r, decisions: {}, settlements: {} })
      })
      decisions.forEach((d) => {
        const day = String(d.trading_date).slice(0, 10)
        if (!byDate.has(day)) byDate.set(day, { result: null, decisions: {}, settlements: {} })
        byDate.get(day).decisions[d.source] = d
      })
      settlements.forEach((s) => {
        const day = String(s.trading_date).slice(0, 10)
        if (!byDate.has(day)) byDate.set(day, { result: null, decisions: {}, settlements: {} })
        const bySource = byDate.get(day).settlements
        if (!bySource[s.source]) bySource[s.source] = []
        bySource[s.source].push(s)
      })
      comparisons.forEach((comparison) => {
        const day = String(comparison.trading_date).slice(0, 10)
        if (!byDate.has(day)) byDate.set(day, { result: null, decisions: {}, settlements: {} })
        byDate.get(day).comparison = comparison
      })
      alpacaActivity.forEach((order) => {
        const day = String(order.window_open).slice(0, 10)
        if (!byDate.has(day)) byDate.set(day, { result: null, decisions: {}, settlements: {} })
        const item = byDate.get(day)
        if (!item.alpacaActivity) item.alpacaActivity = []
        item.alpacaActivity.push(order)
      })
      ;(this.overview?.replay_verifications || []).forEach((verification) => {
        const day = String(verification.trading_date).slice(0, 10)
        if (!byDate.has(day)) byDate.set(day, { result: null, decisions: {}, settlements: {} })
        const item = byDate.get(day)
        const original = item.decisions.backtest
        const missingOriginal = original?.run_status === 'failed' && String(original.error || '').includes('watchdog deadline')
        item.verification = missingOriginal
          ? { ...verification, evidence: { ...verification.evidence, original_history_missing: true } }
          : verification
      })
      const rows = [...byDate.entries()].map(([day, item]) => ({
        key: `day-${day}`,
        sortDate: day,
        trading_date: this.formatDate(day),
        marketClosed: normalClosedMarketDay(day, item, this.tradingCalendar),
        statusLabel: normalClosedMarketDay(day, item, this.tradingCalendar) ? 'mercato chiuso' : this.brokerActivityOverridesWatchdog(item)
          ? this.brokerTelemetryLabel(item)
          : (item.comparison ? this.entryComparisonLabel(item.comparison) : (item.result ? this.rowStatusLabel(item.result) : this.entryStatusLabel(item.decisions))),
        badgeColor: normalClosedMarketDay(day, item, this.tradingCalendar) ? 'positive' : this.brokerActivityOverridesWatchdog(item)
          ? 'dark'
          : (item.comparison ? this.entryComparisonColor(item.comparison) : (item.result ? this.rowBadgeColor(item.result) : this.entryStatusColor(item.decisions))),
        detail: normalClosedMarketDay(day, item, this.tradingCalendar) ? 'Mercato chiuso da calendario · nessun ordine atteso' : this.brokerActivityOverridesWatchdog(item) ? this.brokerTelemetryDetail(item) : [
          this.entryHeadline(item.decisions, item.settlements),
          this.alpacaActivityHeadline(item.alpacaActivity),
          item.verification ? this.replayVerificationStatus(item.verification) : '',
        ].filter(Boolean).join(' · '),
        change: item.result?.change || this.automaticChangesByDate[day] || null,
        raw: item.result,
        decisions: item.decisions,
        settlements: item.settlements,
        alpacaActivity: item.alpacaActivity || [],
        verification: item.verification || null,
      }))
      const pendingRows = (this.overview?.pending_queue || [])
        .filter((p) => !byDate.has(String(p.trading_date).slice(0, 10)))
        .slice(0, 15).map((p) => ({
        key: `pend-${p.trading_date}`,
        sortDate: String(p.trading_date).slice(0, 10),
        trading_date: this.formatDate(p.trading_date),
        statusLabel: p.status === 'blocked_missing_params' ? 'parametri sconosciuti' : 'in coda',
        badgeColor: p.status === 'blocked_missing_params' ? 'grey-7' : 'orange',
        detail: p.reason === 'open_day' ? 'giorno ancora aperto / non settled' : 'in attesa di elaborazione',
        raw: null,
      }))
      return [...pendingRows, ...rows]
        .sort((a, b) => b.sortDate.localeCompare(a.sortDate))
        .slice(0, this.historyDays)
    },
    statusHeadline() {
      if (!this.overview) return ''
      if ((this.overview.open_guardrail_alerts || []).length) {
        return 'Attenzione: possibile contaminazione tra strategie sullo stesso account'
      }
      if (this.latestActivity?.marketClosed) return 'Mercato chiuso · nessun ordine atteso'
      // The banner answers one question only: did the latest scheduled entry
      // agree? Older telemetry/replay failures remain visible below, but must
      // not make a successful current run look failed.
      if (this.latestEntryComparison?.status === 'matched') {
        return this.pendingCount
          ? 'Ultimo ingresso coerente · arretrati da recuperare'
          : 'Ultimo ingresso coerente'
      }
      if (['diverged', 'error'].includes(this.latestEntryComparison?.status)) {
        return 'Divergenza rilevata nell\'ultimo ingresso'
      }
      const latestEntryDay = String(this.latestEntryComparison?.trading_date || '').slice(0, 10)
      const latestResultDay = String(this.latestResult?.trading_date || '').slice(0, 10)
      const hardIssue = latestResultDay >= latestEntryDay && this.latestResult?.summary?.counts &&
        Object.keys(this.latestResult.summary.counts).some((k) => k !== 'matched' && k !== 'sizing_divergence')
      if (hardIssue) return 'Divergenza rilevata nell\'ultima riconciliazione completa'
      if (this.overview.latest_drift_check?.status === 'warning') return 'Possibile cambio di regime nella strategia'
      return 'Tutto nella norma'
    },
    statusSubline() {
      if (!this.overview) return ''
      const parts = []
      if (this.latestActivity) parts.push(`Ultima attività: ${this.latestActivity.trading_date}`)
      if (this.latestResult) {
        const currentEntryDay = String(this.latestEntryComparison?.trading_date || '').slice(0, 10)
        const resultDay = String(this.latestResult.trading_date || '').slice(0, 10)
        parts.push(`${resultDay < currentEntryDay ? 'Ultima riconciliazione completa (storica)' : 'Ultima riconciliazione completa'}: ${this.formatDate(this.latestResult.trading_date)}`)
      }
      if (this.pendingCount) parts.push(`${this.pendingCount} giornate storiche da recuperare`)
      return parts.join(' — ') || 'Nessun dato di riconciliazione ancora disponibile'
    },
    statusIcon() {
      const color = this.latestActivity?.badgeColor
      if (['positive', 'green'].includes(color)) return 'check_circle'
      if (['negative', 'red'].includes(color)) return 'error'
      if (['orange', 'warning'].includes(color)) return 'warning'
      return 'info'
    },
    statusBannerClass() {
      // Same row and same status as the summary and the table badge.
      // Historical queues and unrelated checks must not recolor this KPI.
      const color = this.latestActivity?.badgeColor || 'grey-7'
      return `bg-${color}${['orange', 'warning'].includes(color) ? ' text-dark' : ''}`
    },
  },
  async mounted() {
    await this.loadProfiles()
  },
  beforeUnmount() {
    this.stopCalculationPolling()
  },
  methods: {
    receiptSignalDate,
    receiptOrderDate,
    orderSignalMismatch,
    openBacktestRecovery(day = '') {
      this.recoveryDate = day
      this.recoveryCash = ''
      this.recoveryComment = ''
      this.recoveryProfile = this.selectedProfile
      this.recoveryDialog = true
    },
    async confirmBacktestRecovery() {
      const profile = this.recoveryProfile
      const tradingDate = this.recoveryDate
      const comment = this.recoveryComment.trim()
      const cash = this.recoveryCash === '' ? null : Number(this.recoveryCash)
      if (!profile || profile !== this.selectedProfile || !tradingDate || !comment || (cash !== null && (!Number.isFinite(cash) || cash <= 0))) {
        this.$q.notify({ color: 'negative', message: 'Indica giornata, motivo e un capitale positivo, se inserito.' })
        return
      }
      this.recoverySaving = true
      try {
        const { data } = await api.post(`/dyn/obs/watchtower/cron/${encodeURIComponent(profile)}/backtest-reruns`, { trading_date: tradingDate, cash, comment })
        this.recoveryDialog = false
        if (profile === this.selectedProfile) {
          this.calculationJob = data
          this.startCalculationPolling(data.id, profile)
        }
        this.$q.notify({ color: 'positive', message: 'Recupero Backtest accodato.' })
      } catch (error) {
        this.$q.notify({ color: 'negative', message: error?.response?.data?.error || error?.message || 'Recupero non avviato' })
      } finally {
        this.recoverySaving = false
      }
    },
    openManualClose(position) {
      this.manualClosePosition = position
      this.manualCloseDate = ''
      this.manualClosePrice = ''
      this.manualCloseComment = ''
      this.manualCloseDialog = true
    },
    confirmManualClose() {
      const position = this.manualClosePosition
      const profile = this.selectedProfile
      const price = Number(this.manualClosePrice)
      const exitDate = this.manualCloseDate
      const comment = this.manualCloseComment.trim()
      if (!position || !profile || !exitDate || !Number.isFinite(price) || price <= 0 || exitDate < position.entry_date || !comment) {
        this.$q.notify({ color: 'negative', message: 'Inserisci data, prezzo positivo e motivo della forzatura.' })
        return
      }
      this.$q.dialog({
        title: 'Conferma chiusura Backtest',
        message: `Profilo ${profile}: chiudere ${position.symbol}, quantità ${position.qty}, il ${exitDate} al prezzo manuale ${price}?`,
        ok: { label: 'Conferma', color: 'primary' }, cancel: { label: 'Annulla', flat: true },
      }).onOk(async () => {
        this.manualCloseSaving = true
        try {
          await api.post(`/dyn/obs/watchtower/cron/${encodeURIComponent(profile)}/backtest-settlements/${position.id}/close`, { exit_date: exitDate, exit_price: price, comment })
          this.manualCloseDialog = false
          if (profile === this.selectedProfile) await this.loadOverview()
          this.$q.notify({ color: 'positive', message: 'Posizione Backtest chiusa con prezzo manuale.' })
        } catch (error) {
          this.$q.notify({ color: 'negative', message: error?.response?.data?.error || error?.message || 'Chiusura non riuscita' })
        } finally {
          this.manualCloseSaving = false
        }
      })
    },
    openManualCancel(position) {
      this.manualCancelPosition = position
      this.manualCancelComment = ''
      this.manualCancelDialog = true
    },
    confirmManualCancel() {
      const position = this.manualCancelPosition
      const profile = this.selectedProfile
      const comment = this.manualCancelComment.trim()
      if (!position || !profile || !comment) {
        this.$q.notify({ color: 'negative', message: 'Inserisci il motivo dell’annullamento.' })
        return
      }
      this.$q.dialog({
        title: 'Conferma annullamento Backtest',
        message: `Profilo ${profile}: annullare l'ordine Backtest ${position.symbol} del ${position.trading_date}?`,
        ok: { label: 'Conferma', color: 'negative' }, cancel: { label: 'Indietro', flat: true },
      }).onOk(async () => {
        this.manualCloseSaving = true
        try {
          await api.post(`/dyn/obs/watchtower/cron/${encodeURIComponent(profile)}/backtest-settlements/${position.id}/cancel`, { comment })
          this.manualCancelDialog = false
          if (profile === this.selectedProfile) await this.loadOverview()
          this.$q.notify({ color: 'positive', message: 'Ordine Backtest annullato.' })
        } catch (error) {
          this.$q.notify({ color: 'negative', message: error?.response?.data?.error || error?.message || 'Annullamento non riuscito' })
        } finally {
          this.manualCloseSaving = false
        }
      })
    },
    baselineStatsUrl(baseline) {
      if (!baseline?.id || !baseline?.profile || !baseline?.run_id) return ''
      return `${constants.API_BASE_URL.replace(/\/$/, '')}/dyn/obs/watchtower/cron/${encodeURIComponent(baseline.profile)}/baselines/${encodeURIComponent(baseline.id)}/stats.html`
    },
    formatTimestamp(value) {
      if (!value) return '—'
      return new Date(value).toLocaleString('it-IT')
    },
    stopCalculationPolling() {
      if (this.calculationTimer) window.clearInterval(this.calculationTimer)
      this.calculationTimer = null
    },
    async recoverCalculation(profile = this.selectedProfile) {
      const version = ++this.calculationRequestVersion
      this.stopCalculationPolling()
      this.calculationPollingError = ''
      if (!profile) { this.calculationJob = null; this.recoveryHistory = []; return }
      try {
        const { data } = await api.get('/dyn/sc/calculations', { params: { profile, limit: 20, _ts: Date.now() } })
        if (version !== this.calculationRequestVersion || profile !== this.selectedProfile) return
        this.recoveryHistory = (data || []).filter(job => job.kind === 'backtest_recovery')
        this.calculationJob = (data || []).find(job => ['backtest_rebuild', 'backtest_recovery'].includes(job.kind)) || null
        if (this.calculationActive) this.startCalculationPolling(this.calculationJob.id, profile)
      } catch (error) {
        if (version === this.calculationRequestVersion) this.calculationPollingError = error?.message || String(error)
      }
    },
    startCalculationPolling(jobId, profile) {
      this.stopCalculationPolling()
      const poll = async () => {
        try {
          const { data } = await api.get(`/dyn/sc/calculations/${encodeURIComponent(jobId)}`, { params: { _ts: Date.now() } })
          if (profile !== this.selectedProfile || jobId !== this.calculationJob?.id) return
          const wasActive = this.calculationActive
          this.calculationJob = data
          this.calculationPollingError = ''
          if (data.done) {
            this.stopCalculationPolling()
            if (wasActive && data.status === 'completed') await this.loadOverview()
          }
        } catch (error) {
          if (profile === this.selectedProfile && jobId === this.calculationJob?.id) {
            this.calculationPollingError = error?.message || String(error)
          }
        }
      }
      this.calculationTimer = window.setInterval(poll, 3000)
    },
    async confirmBacktestRebuild() {
      const profile = this.selectedProfile
      const baseline = this.selectedBaseline
      if (!profile || !baseline) return
      try {
        const { data: preview } = await api.get(`/dyn/obs/watchtower/cron/${encodeURIComponent(profile)}/backtest-rebuild/preview`, {
          params: { baseline_id: baseline.id, window: 25 },
        })
        this.$q.dialog({
          title: 'Conferma ricalcolo Backtest',
          message: `Profilo ${profile}, baseline "${baseline.label}" (#${baseline.id}). Saranno sostituite soltanto le evidenze Backtest per queste 25 sessioni: ${preview.dates.join(', ')}. Le evidenze Alpaca restano intatte.`,
          ok: { label: 'Ricalcola', color: 'primary' }, cancel: { label: 'Annulla', flat: true },
        }).onOk(async () => {
          try {
            const { data } = await api.post(`/dyn/obs/watchtower/cron/${encodeURIComponent(profile)}/backtest-rebuild`, {
              baseline_id: baseline.id, window: 25, replace_backtest: true, preview_dates: preview.dates,
            })
            if (profile !== this.selectedProfile) return
            this.calculationJob = data
            this.startCalculationPolling(data.id, profile)
          } catch (error) {
            this.$q.notify({ color: 'negative', message: error?.response?.data?.error || error?.message || 'Avvio non riuscito' })
          }
        })
      } catch (error) {
        this.$q.notify({ color: 'negative', message: error?.response?.data?.error || error?.message || 'Preview non disponibile' })
      }
    },
    async openCalculationLog(jobId = null) {
      const id = typeof jobId === 'string' ? jobId : this.calculationJob?.id
      if (!id) return
      try {
        const { data } = await api.get(`/dyn/sc/calculations/${encodeURIComponent(id)}/log`)
        this.calculationLogText = data.output || ''
        this.calculationLogDialog = true
      } catch (error) {
        this.$q.notify({ color: 'negative', message: error?.message || 'Log non disponibile' })
      }
    },
    openParams(version) {
      this.paramsDialogVersion = version || null
      this.paramsDialog = true
    },
    async copyCurrentParams() {
      const version = this.dialogParamsVersion
      const same = JSON.stringify(version?.stratargs || {}) === JSON.stringify(this.backtestStratargs(version))
      const text = same ? this.dialogParamsText : `Strategia:\n${this.dialogParamsText}\n\nReplay Backtest:\n${JSON.stringify(this.backtestStratargs(version), null, 2)}`
      try {
        await navigator.clipboard.writeText(text)
        this.$q.notify({ color: 'positive', message: 'Parametri copiati' })
      } catch (error) {
        this.$q.notify({ color: 'negative', message: 'Copia non disponibile nel browser' })
      }
    },
    settlementLabel(settlements) {
      if (!settlements?.length) return 'chiusura pending'
      const pending = settlements.filter((s) => s.status === 'pending').length
      const closed = settlements.filter((s) => s.status === 'closed')
      const parts = []
      const cancelled = settlements.filter(s => s.source === 'backtest' && s.detail?.manual_cancelled)
      if (cancelled.length) parts.push(`${cancelled.length} annullata/e manualmente`)
      if (pending) parts.push(`${pending} chiusura/e pending`)
      if (closed.length) {
        const pnl = closed.reduce((sum, s) => sum + Number(s.pnl || 0), 0)
        const complete = closed.every(s => s.entry_price != null && s.pnl != null)
        parts.push(`${closed.length} chiusa/e · ${complete ? `gain ${pnl > 0 ? '+' : ''}${pnl.toFixed(2)}` : 'P&L non disponibile'}`)
      }
      return parts.join(' · ') || 'chiusura non comunicata'
    },
    originalDayReturn(settlements) {
      const executed = (settlements || []).filter(s => !(s.source === 'backtest' && s.detail?.manual_cancelled) && !(s.source === 'alpaca'
        && s.detail?.pending_reason === 'entry_not_filled' && Number(s.detail?.entry_filled_qty) === 0))
      if (!executed.length || executed.some(s => s.status !== 'closed' || s.entry_price == null || s.pnl == null)) return null
      const capital = executed.reduce((sum, s) => sum + Number(s.entry_price) * Number(s.qty), 0)
      const pnl = executed.reduce((sum, s) => sum + Number(s.pnl), 0)
      return Number.isFinite(capital) && capital > 0 && Number.isFinite(pnl) ? pnl / capital * 100 : null
    },
    entryDecisionLabel(decision, settlements) {
      if (!decision) return 'ricevuta originale non disponibile'
      if (String(decision.error || '').includes('watchdog deadline')) return 'ricevuta mancante'
      if (decision.run_status === 'running') return 'in esecuzione'
      if (decision.run_status === 'failed') return `errore run: ${decision.error || 'errore sconosciuto'}`
      if (!decision.outcome) return 'strategia eseguita · causale non comunicata'
      const reasons = (decision.reasons || []).map((r) => r?.code || r?.detail).filter(Boolean)
      if (decision.outcome === 'no_orders') return `nessun ordine · ${reasons.join(' | ') || 'causale non comunicata'}`
      return `${(decision.orders || []).length} ordini · ${this.settlementLabel(settlements)}`
    },
    entryHeadline(decisions, settlements = {}) {
      if (!decisions || (!decisions.backtest && !decisions.alpaca)) return ''
      return `Backtest: ${this.entryDecisionLabel(decisions.backtest, settlements.backtest)} · Alpaca: ${this.entryDecisionLabel(decisions.alpaca, settlements.alpaca)}`
    },
    alpacaActivityHeadline(orders) {
      const closes = (orders || []).filter((order) => order.intent === 'CLOSE')
      if (!closes.length) return ''
      const failed = closes.filter((order) => ['rejected', 'canceled', 'expired', 'failed'].includes(String(order.status || '').toLowerCase()))
      const filled = closes.filter((order) => String(order.status || '').toLowerCase() === 'filled')
      const parts = []
      if (failed.length) parts.push(`${failed.length} chiusura/e Alpaca non eseguita/e`)
      if (filled.length) parts.push(`${filled.length} chiusura/e Alpaca eseguita/e`)
      return parts.join(', ')
    },
    entryStatusLabel(decisions) {
      if (Object.values(decisions || {}).some((d) => d?.run_status === 'failed')) return 'errore run'
      if (Object.values(decisions || {}).some((d) => d?.run_status === 'running')) return 'in esecuzione'
      return 'decisioni ingresso'
    },
    entryStatusColor(decisions) {
      if (Object.values(decisions || {}).some((d) => d?.run_status === 'failed')) return 'negative'
      if (Object.values(decisions || {}).some((d) => d?.run_status === 'running')) return 'orange'
      return 'primary'
    },
    brokerActivityOverridesWatchdog(item) {
      if (!item?.alpacaActivity?.length) return false
      const errors = Object.values(item.decisions || {})
        .filter((decision) => decision?.run_status === 'failed')
        .map((decision) => String(decision.error || ''))
      return errors.length > 0 && errors.every((error) => error.includes('watchdog deadline'))
    },
    watchdogMissingSources(item) {
      return Object.entries(item?.decisions || {})
        .filter(([, decision]) => decision?.run_status === 'failed' && String(decision.error || '').includes('watchdog deadline'))
        .map(([source]) => source === 'backtest' ? 'Backtest' : 'Alpaca')
    },
    brokerTelemetryLabel(item) {
      return 'ricevute mancanti'
    },
    brokerTelemetryDetail(item) {
      const orders = item?.alpacaActivity?.length || 0
      const missing = this.watchdogMissingSources(item)
      return `Ricevute mancanti: ${missing.join(' / ') || 'il run'} · ${orders} ordini Alpaca rilevati`
    },
    isExpandable(row) {
      return Boolean(row?.raw || row?.verification || Object.keys(row?.decisions || {}).length || Object.keys(row?.settlements || {}).length || row?.alpacaActivity?.length)
    },
    decisionState(decision) {
      if (!decision) return 'non ricevuto'
      if (String(decision.error || '').includes('watchdog deadline')) return 'ricevuta mancante'
      if (decision.run_status === 'failed') return 'errore'
      if (decision.run_status === 'running') return 'in esecuzione'
      if (decision.outcome === 'no_orders') return 'nessun ordine'
      return decision.outcome === 'orders' ? 'ordini' : 'completato'
    },
    decisionColor(decision) {
      if (!decision) return 'grey-6'
      if (String(decision.error || '').includes('watchdog deadline')) return 'orange'
      if (decision.run_status === 'failed') return 'negative'
      if (decision.run_status === 'running') return 'orange'
      if (decision.outcome === 'no_orders') return 'blue-grey'
      return 'primary'
    },
    decisionErrorText(decision) {
      return String(decision?.error || '').includes('watchdog deadline')
        ? 'Ricevuta originale non registrata. Il watchdog non dimostra che la strategia sia fallita.'
        : decision?.error || ''
    },
    brokerDisplayStatus(status, filledQty, requestedQty) {
      if (Number(filledQty) > 0 && Number(requestedQty) > 0) {
        return Number(filledQty) < Number(requestedQty) ? 'partial fill' : 'filled'
      }
      return status === 'partially_filled' ? 'partial fill' : (status || 'stato sconosciuto')
    },
    alpacaActivityText(order) {
      const intent = order.intent === 'CLOSE' ? 'CHIUSURA' : (order.intent === 'OPEN' ? 'APERTURA' : 'ORDINE')
      return `${intent} ${order.symbol || '—'} · ${(order.side || '—').toUpperCase()} · ${this.brokerDisplayStatus(order.status, order.filled_qty, order.qty)}`
    },
    alpacaActivityDetail(order) {
      const parts = []
      if (order.time_in_force) parts.push(String(order.time_in_force).toUpperCase())
      if (order.qty !== null && order.qty !== undefined) parts.push(`qty ${this.qty(order.filled_qty || 0)} / ${this.qty(order.qty)}`)
      if (Number(order.filled_qty || 0) > 0 && order.filled_avg_price) parts.push(`prezzo ${this.num(order.filled_avg_price)}`)
      if (order.position_intent) parts.push(order.position_intent)
      return parts.join(' · ') || 'Nessun dettaglio broker disponibile'
    },
    decisionReasons(decision) {
      return (decision?.reasons || [])
        .map((reason) => reason?.label || reason?.detail || reason?.code || String(reason))
        .filter(Boolean)
        .join(' · ')
    },
    decisionDisplayOrders(decision, settlements, source) {
      const orders = [...(decision?.orders || [])]
      if (source !== 'backtest') return orders
      for (const position of settlements || []) {
        if (!orders.some(order => order.symbol === position.symbol && order.side === position.side)) {
          orders.push({ symbol: position.symbol, side: position.side, qty: position.qty, reference_price: position.entry_price, feed_date: position.detail?.feed_date })
        }
      }
      return orders
    },
    backtestReceiptTitle(settlements) {
      return 'Backtest — ordini registrati'
    },
    backtestOrderSettlement(order, settlements) {
      const symbol = String(order?.symbol || '').toUpperCase()
      return (settlements || []).find((item) => item.symbol === symbol && item.side === String(order?.side || 'buy').toLowerCase()) || null
    },
    backtestOrderSettlementText(order, settlements, verification = null) {
      const settled = this.backtestOrderSettlement(order, settlements)
      if (!settled) return ''
      if (settled.detail?.manual_cancelled) return `ANNULLATO manualmente · Motivo: ${settled.detail.manual_comment}`
      if (settled.status !== 'closed') {
        const check = (verification?.evidence?.checks || []).find(c => c.symbol === settled.symbol)
        const reasons = (check?.reasons || []).filter(reason => reason.code !== 'reason_unavailable').map(reason => reason.label || reason.code)
        if (reasons.length) return `CHIUSURA non recuperata · ${settled.symbol} · Divergenza ingresso originale/replay: ${reasons.join(' | ')}`
        if (settled.detail?.pending_reason === 'replay_closed_trade_missing') return `CHIUSURA non recuperata · ${settled.symbol} · trade non ritrovato nel replay, causale non disponibile`
        return 'CHIUSURA in attesa del replay'
      }
      const gain = settled.pnl == null || settled.entry_price == null
        ? 'P&L non disponibile: prezzo di esecuzione ingresso non disponibile'
        : `P&L ${settled.pnl >= 0 ? '+' : ''}${this.num(settled.pnl)}${settled.pnl_pct != null ? ` (${this.signedPct(settled.pnl_pct)})` : ''}`
      return `CHIUSURA · ${settled.side === 'sell' ? 'BUY' : 'SELL'} ${settled.symbol} · ${this.qty(settled.qty)} @ ${this.num(settled.exit_price)} · ${this.formatDate(settled.exit_date)} · ${gain}${settled.detail?.exit_price_source === 'manual' ? ` · Manuale${settled.detail?.manual_comment ? ` · Motivo: ${settled.detail.manual_comment}` : ''}` : ''}`
    },
    alpacaOrderSettlement(order, settlements) {
      const symbol = String(order?.symbol || '').toUpperCase()
      const settled = (settlements || []).find((item) => item.symbol === symbol && item.side === 'buy')
      return settled?.status === 'closed' && settled.entry_price != null ? settled : null
    },
    alpacaOrderSettlementText(order, settlements) {
      const settled = this.alpacaOrderSettlement(order, settlements)
      if (!settled) return ''
      const pnl = Number(settled.pnl || 0)
      const marker = settled.detail?.exit_execution
      return `CHIUSURA · SELL ${settled.symbol} · ${this.qty(settled.qty)} @ ${this.num(settled.exit_price)} · ${this.formatDate(settled.exit_date)}${marker ? ` · ${marker}` : ''} · P&L ${pnl >= 0 ? '+' : ''}${this.num(pnl)} (${this.signedPct(settled.pnl_pct)})`
    },
    orderText(order, source, settlements) {
      if (!order) return 'Ordine non disponibile'
      const symbol = order.symbol || '—'
      const side = String(order.side || '').toUpperCase() || 'ORDINE'
      const qty = order.filled_qty ?? order.qty
      if (source === 'backtest') {
        const settled = this.backtestOrderSettlement(order, settlements)
        const price = settled?.entry_price ?? (Number(order.filled_qty || 0) > 0 ? order.filled_avg_price : null)
        return `${side} ${symbol} · ${this.qty(qty)}${price != null ? ` @ ${this.num(price)} · APERTURA eseguita` : ' · prezzo di esecuzione non disponibile'}`
      }
      const entry = (settlements || []).find(s => s.symbol === symbol && s.side === String(order.side || '').toLowerCase())
      const verifiedEntry = entry?.entry_price != null && Number(entry.detail?.entry_filled_qty || 0) > 0
      const price = verifiedEntry ? entry.entry_price : (Number(order.filled_qty || 0) > 0 ? order.filled_avg_price : null)
      const status = String(order.broker_status || order.status || '').toLowerCase()
      const filledQty = verifiedEntry ? Number(entry.detail.entry_filled_qty) : Number(order.filled_qty || 0)
      const partial = filledQty > 0 && filledQty < Number(order.qty)
      const execution = this.brokerDisplayStatus(status, filledQty, order.qty)
      const settled = this.alpacaOrderSettlement(order, settlements)
      const marker = entry?.detail?.entry_execution || settled?.detail?.entry_execution
      const quantity = partial ? `${this.qty(filledQty)}/${this.qty(order.qty)} eseguite` : this.qty(verifiedEntry ? filledQty : qty)
      return `${side} ${symbol} · ${quantity}${price != null ? ` @ ${this.num(price)}` : status === 'expired' && filledQty === 0 ? '' : ' · prezzo di esecuzione non disponibile'} · ${execution}${marker ? ` · ${marker}` : ''}`
    },
    replayCheckText(check) {
      const labels = {
        original_position_missing: 'Disallineamento: il replay produce una chiusura per una posizione assente nello storico originale; nessuna posizione aggiunta',
        closure_not_recovered: 'Chiusura originale non recuperata nel replay',
        closure_recovered: 'Chiusura ritrovata nel replay',
      }
      const reasons = (check.reasons || []).filter(r => r.code !== 'reason_unavailable').map(r => r.label || r.code).filter(Boolean)
      return `${check.symbol}: ${labels[check.code] || check.code}${reasons.length ? ` · Causale replay: ${reasons.join(' | ')}` : ''}`
    },
    replayVerificationStatus(verification) {
      if (verification.evidence?.original_history_missing) return "Manca l'esecuzione di backtest!"
      if (verification.status === 'failed') return 'Verifica replay: fallita'
      if (verification.evidence?.historical_association_pending) return 'Verifica replay: storico da verificare'
      const checks = verification.evidence?.checks || []
      const missing = checks.filter(c => c.code === 'original_position_missing').length
      const notRecovered = checks.filter(c => c.code === 'closure_not_recovered').length
      return `Verifica replay: ${[missing ? `${missing} chiusura/e senza posizione originale` : '', notRecovered ? `${notRecovered} chiusura/e non recuperata/e` : ''].filter(Boolean).join(', ') || 'completata'}`
    },
    replayVerificationText(verification) {
      if (verification.evidence?.original_history_missing) return "Manca l'esecuzione di backtest!"
      if (verification.evidence?.historical_association_pending) return 'Replay completato; associazione storica da verificare. Nessuna modifica agli ingressi.'
      const reasons = (verification.evidence?.replay_reasons || [])
        .filter(r => r.code !== 'reason_unavailable')
        .map(r => r.label || r.code).filter(Boolean)
      return `Replay completato senza chiusure${reasons.length ? ` · Causale replay: ${reasons.join(' | ')}` : ''}`
    },
    orderBrokerDetail(order, source, settlements = []) {
      if (!order) return ''
      const parts = []
      if (source === 'backtest') {
        if (order.client_order_id) parts.push(`id tecnico locale ${order.client_order_id}`)
        return parts.join(' · ') || 'Nessun identificativo locale disponibile'
      }
      if (order.client_order_id) parts.push(`client id ${order.client_order_id}`)
      if (order.alpaca_order_id || order.id) parts.push(`broker id ${order.alpaca_order_id || order.id}`)
      const fill = (settlements || []).find(s => s.symbol === order.symbol && s.side === order.side)
      if (order.execution_effective === false && Number(fill?.detail?.entry_filled_qty || order.filled_qty || 0) === 0) parts.push('non conta come esecuzione effettiva')
      return parts.join(' · ') || 'Dettaglio broker non ancora disponibile'
    },
    backtestSettlementExplanation(settlements) {
      const label = this.settlementLabel(settlements)
      const missing = (settlements || []).filter((item) => ['replay_closed_trade_missing', 'replay_decision_divergence'].includes(item.detail?.pending_reason))
      if (missing.length) {
        return `Chiusura non recuperata nel replay per ${missing.map((item) => item.symbol).join(', ')}: verificare disponibilità della barra d'uscita e riproducibilità del trade originale. La decisione originale resta invariata.`
      }
      if (!settlements?.length || settlements.every((item) => item.status === 'pending')) {
        return `Chiusura simulata: ${label}. Prezzi mostrati solo quando disponibili come prezzi di esecuzione.`
      }
      return `Chiusure delle posizioni originali: ${label}. Le verifiche del replay sono riportate separatamente.`
    },
    entryComparisonLabel(comparison) {
      return ({ matched: 'ingressi originali allineati', diverged: 'divergenza ingressi originali', incomplete: 'riconciliazione incompleta', error: 'errore riconciliazione' })[comparison?.status] || 'riconciliazione ingressi'
    },
    entryComparisonColor(comparison) {
      return ({ matched: 'positive', diverged: 'negative', incomplete: 'orange', error: 'negative' })[comparison?.status] || 'primary'
    },
    async loadProfiles() {
      this.loading = true
      this.loadError = ''
      try {
        const { data } = await api.get('/dyn/obs/watchtower/cron/profiles', {
          params: { _ts: Date.now() },
          headers: { 'Cache-Control': 'no-cache' },
        })
        this.profiles = data || []
        if (this.profiles.length && !this.selectedProfile) {
          // L'ordine restituito dall'API non è una preferenza utente: il
          // monitor deve aprirsi sul profilo operativo, quando disponibile.
          this.selectedProfile = this.profiles.find(p => p.profile === this.$route?.query?.profile)?.profile || this.profiles.find((profile) =>
            String(profile?.profile || '').trim().toLowerCase() === 'live'
          )?.profile || this.profiles[0].profile
        }
        if (this.selectedProfile) await this.loadOverview()
      } catch (err) {
        this.loadError = `Impossibile caricare i profili: ${err?.message || err}`
      } finally {
        this.loading = false
      }
    },
    async loadOverview() {
      if (!this.selectedProfile) return
      const profile = this.selectedProfile
      this.calculationRequestVersion = (this.calculationRequestVersion || 0) + 1
      const requestVersion = this.calculationRequestVersion
      if (this.stopCalculationPolling) this.stopCalculationPolling()
      this.loading = true
      this.loadError = ''
      this.tradingCalendar = {}
      try {
        const { data } = await api.get(`/dyn/obs/watchtower/cron/${profile}/overview`, {
          params: { _ts: Date.now(), ...(this.overview?.profile === profile && this.selectedBaselineId
            ? { baseline_id: this.selectedBaselineId } : {}) },
          headers: { 'Cache-Control': 'no-cache' },
        })
        if (profile !== this.selectedProfile || requestVersion !== this.calculationRequestVersion) return
        this.overview = data
        const dates = ['reconciliation_results', 'entry_decisions', 'entry_comparisons', 'entry_settlements', 'replay_verifications']
          .flatMap(key => (data?.[key] || []).map(row => String(row.trading_date || '').slice(0, 10)))
          .filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day)).sort()
        if (dates.length) {
          try {
            const calendar = await api.get('/dyn/al/trading-calendar', { params: { start: dates[0], end: dates[dates.length - 1] } })
            if (profile !== this.selectedProfile || requestVersion !== this.calculationRequestVersion) return
            this.tradingCalendar = calendar.data || {}
          } catch (_) {
            // Leave classification unchanged when the calendar is unavailable.
          }
        }
        if (profile !== this.selectedProfile || requestVersion !== this.calculationRequestVersion) return
        const baselines = data?.baselines || []
        if (!baselines.some((baseline) => baseline.id === this.selectedBaselineId)) {
          this.selectedBaselineId = baselines[0]?.id ?? null
        }
        if (requestVersion === this.calculationRequestVersion && this.recoverCalculation) {
          await this.recoverCalculation(profile)
        }
      } catch (err) {
        if (profile === this.selectedProfile && requestVersion === this.calculationRequestVersion) {
          this.loadError = `Impossibile caricare il profilo ${profile}: ${err?.message || err}`
          this.overview = null
        }
      } finally {
        if (requestVersion === this.calculationRequestVersion) this.loading = false
      }
    },
    async createChangeMarker() {
      if (!this.markerDate || !this.markerLabel.trim() || !this.selectedProfile) return
      this.markerSaving = true
      this.loadError = ''
      try {
        await api.post(`/dyn/obs/watchtower/cron/${this.selectedProfile}/change-markers`, {
          trading_date: this.markerDate,
          label: this.markerLabel.trim(),
        })
        this.markerLabel = ''
        await this.loadOverview()
      } catch (err) {
        this.loadError = `Impossibile salvare l'etichetta: ${err?.response?.data?.error || err?.message || err}`
      } finally {
        this.markerSaving = false
      }
    },
    formatDate(value) {
      if (!value) return '—'
      return String(value).slice(0, 10)
    },
    changeIcon(kind) {
      if (kind === 'params') return 'tune'
      if (kind === 'code') return 'code'
      return 'published_with_changes'
    },
    dateRange(footprint) {
      if (!footprint) return '—'
      const range = `${this.formatDate(footprint.window_start)} → ${this.formatDate(footprint.window_end)}`
      if (Number.isFinite(Number(footprint.observed_day_count))) {
        const expected = Number(footprint.observed_day_count) + Number(footprint.missing_day_count || 0)
        return `${range} · ${footprint.observed_day_count}/${expected} replay`
      }
      return range
    },
    pct(value) {
      if (value === null || value === undefined) return '—'
      return `${(Number(value) * 100).toFixed(1)}%`
    },
    backtestStratargs(version) {
      if (!version?.stratargs) return {}
      return { ...version.stratargs, auction: true }
    },
    pctSigned(value) {
      if (value === null || value === undefined) return '—'
      const v = Number(value)
      return `${v >= 0 ? '+' : ''}${v.toFixed(3)}%`
    },
    rowBadgeColor(result) {
      if (this.replayFailed(result)) return 'grey-8'
      if (result.summary?.historical_association_pending) return 'orange'
      if (result.summary?.bt_settlement_pending) return 'orange'
      const counts = result.summary?.counts || {}
      const hard = Object.keys(counts).some((k) => k !== 'matched' && k !== 'sizing_divergence')
      return hard ? 'negative' : 'positive'
    },
    rowStatusLabel(result) {
      if (this.replayFailed(result)) return 'errore replay'
      if (result.summary?.historical_association_pending) return 'associazione storica da verificare'
      if (result.summary?.bt_settlement_pending) return 'chiusure non recuperate'
      const counts = result.summary?.counts || {}
      const hard = Object.keys(counts).some((k) => k !== 'matched' && k !== 'sizing_divergence')
      return hard ? 'divergenza' : 'pulito'
    },
    replayFailed(result) {
      if (result?.summary?.replay_execution_status === 'failed') return true
      return result?.status === 'error' && !result.summary?.bt_settlement_pending
    },
    resultHeadline(result) {
      if (!result) return ''
      if (this.replayFailed(result)) return `Errore di esecuzione del replay: ${result.error || 'dettaglio non disponibile'}`
      if (result.summary?.historical_association_pending) {
        const reasons = (result.summary.bt_no_trade_reasons || []).map(reason => reason.label || reason.code)
        const outcome = result.summary.bt_no_trade
          ? `nessun ordine — ${reasons.join(' | ') || 'causale non disponibile'}`
          : `${result.summary.bt_entry_count || 0} ordine/i`
        return `Replay completato: ${outcome} · associazione del risultato storico da verificare; confronto non validato.`
      }
      if (result.summary?.bt_settlement_pending) {
        const reasons = (result.summary.bt_replay_reasons || []).map(reason => reason.label || reason.code)
        return reasons.length
          ? `Replay completato: nessun trade da chiudere per gli ingressi originali · ${reasons.join(' | ')} · disallineamento ingresso originale/replay`
          : 'Replay completato: chiusure non ancora disponibili per gli ingressi originali; causale non disponibile.'
      }
      if (result.summary?.bt_no_trade || result.summary?.live_no_trade) {
        const side = (name, noTrade, reasons, count) => {
          if (!noTrade) return `${name}: ${count || 0} ordine/i`
          const labels = (reasons || []).map((r) => r?.label || r?.detail || String(r))
          return `${name}: nessun ordine — ${labels.join(' | ') || 'causale non disponibile'}`
        }
        return [
          side('Backtest', result.summary?.bt_no_trade, result.summary?.bt_no_trade_reasons, result.summary?.bt_entry_count),
          side('Alpaca', result.summary?.live_no_trade, result.summary?.live_no_trade_reasons, result.summary?.live_entry_count),
        ].join(' · ')
      }
      const counts = result.summary?.counts || {}
      const total = Object.values(counts).reduce((a, b) => a + b, 0)
      const matched = counts.matched || 0
      const hardKeys = Object.keys(counts).filter((k) => k !== 'matched' && k !== 'sizing_divergence')
      if (!hardKeys.length) {
        return `${matched} di ${total} ordini combaciano con il backtest, nessun problema.`
      }
      return `${hardKeys.length} tipo/i di divergenza su ${total} ordini confrontati.`
    },
    resultDetail(result) {
      if (!result || this.replayFailed(result)) return result?.error || ''
      if (result.summary?.historical_association_pending) return this.resultHeadline(result)
      if (result.summary?.bt_settlement_pending) return this.resultHeadline(result)
      const sizing = (result.summary?.counts || {}).sizing_divergence
      if (sizing) {
        return 'Le quantità differiscono leggermente dal backtest: atteso, l\'equity simulata nel backtest diverge da quella reale su una finestra lunga — non è un errore di esecuzione.'
      }
      return ''
    },
    humanDiffs(result) {
      if (!result || !result.diffs) return []
      const hardDiffs = result.diffs.filter((d) => d.category !== 'matched')
      return hardDiffs.slice(0, 8).map((d) => {
        const label = CATEGORY_LABELS[d.category] || CATEGORY_LABELS[(d.category || '').split(':')[0]] || d.category
        return `${d.symbol}: ${label}`
      })
    },
    guardrailAlertText(alert) {
      const map = {
        multiple_source_accounts: 'Ordini con etichette account diverse sullo stesso account reale.',
        source_account_registry_mismatch: 'L\'account reale non corrisponde al profilo registrato.',
        multiple_client_order_id_run_tags: 'Ordini di più strategie diverse rilevati sullo stesso account.',
        client_order_id_run_tag_mismatch: 'Un ordine porta l\'identificativo di un\'altra strategia.',
        unregistered_account: 'Account non ancora registrato nel sistema.',
      }
      return map[alert.alert_type] || alert.alert_type
    },

    // ----- Drill-down per-giorno della riconciliazione (punto C) -----
    toggleDay(key) {
      const i = this.expandedDays.indexOf(key)
      if (i >= 0) this.expandedDays.splice(i, 1)
      else this.expandedDays.push(key)
    },
    goToDay(day) {
      const key = `day-${day}`
      const index = this.reconciliationRows.findIndex((row) => row.key === key || row.key === `pend-${day}`)
      if (index >= 0) {
        if (!this.expandedDays.includes(key)) this.expandedDays.push(key)
      }
      this.$nextTick(() => document.getElementById('reconciliation-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    },
    daySummary(result) {
      return result?.summary || {}
    },
    num(value) {
      if (value === null || value === undefined || value === '') return '—'
      return Number(value).toLocaleString('it-IT', { maximumFractionDigits: 2 })
    },
    qty(value) {
      if (value === null || value === undefined || value === '') return '—'
      return Number(value).toLocaleString('it-IT', { maximumFractionDigits: 4 })
    },
    bps(value) {
      if (value === null || value === undefined) return '—'
      const n = Number(value)
      return `${n >= 0 ? '+' : ''}${n.toFixed(1)} bps`
    },
    diffCategoryLabel(category) {
      const cat = String(category || '')
      if (cat.startsWith('live_order_not_filled:')) {
        const st = cat.split(':')[1] || 'sconosciuto'
        const map = {
          rejected: 'rifiutato', canceled: 'annullato', cancelled: 'annullato',
          expired: 'scaduto', pending: 'in sospeso', new: 'in sospeso',
          accepted: 'in sospeso', done_for_day: 'chiuso a fine giornata',
        }
        return `ordine inviato ma non eseguito — ${map[st] || st}`
      }
      return CATEGORY_LABELS[cat] || cat
    },
    signedPct(value) {
      if (value === null || value === undefined) return ''
      const n = Number(value)
      return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`
    },
    executionText(value, codes) {
      if (!value || value === '—' || !Array.isArray(codes) || !codes.length) return value || '—'
      return `${value} [${codes.join('/')}]`
    },
    fmtDayRet(value) {
      if (value === null || value === undefined) return '—'
      return this.signedPct(value)
    },
    pctClass(value) {
      if (value === null || value === undefined || value === '') return 'text-grey-6'
      return Number(value) >= 0 ? 'text-positive' : 'text-negative'
    },
    symbolCards(result) {
      const diffs = result?.diffs || []
      const order = { never_submitted: 0, partial_fill: 1, extra_live_order: 2, matched: 4 }
      const rank = (c) => (c && c.startsWith('live_order_not_filled') ? 3 : (order[c] ?? 5))
      const qp = (q, p) => (q == null && p == null ? '—' : `${this.qty(q)} @ ${this.num(p)}`)
      return [...diffs]
        .sort((a, b) => rank(a.category) - rank(b.category))
        .map((d) => {
          const cat = d.category || ''
          const bt = d.bt || {}
          const live = d.live && !Array.isArray(d.live) ? d.live : {}
          const btPctRaw = d.bt_pnl_pct != null ? d.bt_pnl_pct : (bt.bt_pnl_pct != null ? bt.bt_pnl_pct : null)
          // A fresh reconcile record always carries the exit_issue key
          // (null when the exit filled fine). Its absence = an old record
          // written before exit reconciliation -> show "n/d", not an alarm.
          const exitReconciled = Object.prototype.hasOwnProperty.call(d, 'exit_issue')
          const exitIssue = d.exit_issue || null
          const card = {
            symbol: d.symbol || '—',
            category: cat,
            categoryLabel: this.diffCategoryLabel(cat),
            cls: cat !== 'matched'
              ? 'card-hard'
              : (exitIssue ? 'card-hard' : (d.sizing_divergence ? 'card-soft' : 'card-ok')),
            btEntry: bt.bt_entry_price != null ? qp(bt.bt_qty, bt.bt_entry_price) : '—',
            btExit: bt.bt_exit_price != null ? qp(bt.bt_exit_qty != null ? bt.bt_exit_qty : bt.bt_qty, bt.bt_exit_price) : '—',
            liveEntry: '—',
            liveExit: '—',
            liveEntryCodes: d.live_entry_execution_codes || live.execution_codes || [],
            liveExitCodes: d.live_exit_execution_codes || [],
            exitBad: false,
            exitStale: false,
            btPctRaw,
            btPct: this.signedPct(btPctRaw),
            livePctRaw: d.live_pnl_pct != null ? d.live_pnl_pct : null,
            livePct: this.signedPct(d.live_pnl_pct),
            footer: '',
          }
          if (cat === 'matched' || cat === 'partial_fill' || cat === 'extra_live_order') {
            card.liveEntry = qp(live.filled_qty != null ? live.filled_qty : live.qty, live.filled_avg_price)
            if (!exitReconciled && cat === 'matched') {
              card.liveExit = 'n/d (record precedente)'
              card.exitStale = true
            } else if (exitIssue === 'missing') {
              card.liveExit = 'nessun ordine di uscita'
              card.exitBad = true
            } else if (typeof exitIssue === 'string' && exitIssue.startsWith('not_filled:')) {
              card.liveExit = `uscita ${exitIssue.split(':')[1] || 'non eseguita'} — non eseguita`
              card.exitBad = true
            } else if (exitIssue === 'partial_fill') {
              card.liveExit = `${qp(d.live_exit_qty, d.live_exit_price)} ⚠ parziale`
              card.exitBad = true
            } else if (d.live_exit_price != null) {
              card.liveExit = qp(d.live_exit_qty != null ? d.live_exit_qty : live.filled_qty, d.live_exit_price)
            } else if (d.live_exit_status) {
              card.liveExit = `uscita ${d.live_exit_status}`
            } else {
              card.liveExit = '—'
            }
          } else if (cat === 'never_submitted') {
            card.liveEntry = 'nessun ordine reale'
          } else if (cat.startsWith('live_order_not_filled')) {
            const orders = Array.isArray(d.live) ? d.live : (d.live ? [d.live] : [])
            const st = orders.map((o) => o.status).filter(Boolean).join(', ') || (cat.split(':')[1] || '—')
            card.liveEntry = `non eseguito (${st})`
          }
          const bits = []
          if (cat !== 'matched') bits.push(this.diffCategoryLabel(cat))
          if (exitIssue === 'missing') bits.push('posizione entrata ma mai chiusa')
          else if (typeof exitIssue === 'string' && exitIssue.startsWith('not_filled:')) bits.push('ordine di uscita non eseguito')
          else if (exitIssue === 'partial_fill') bits.push('uscita solo parziale')
          if (d.entry_edge_bps != null) bits.push(`slippage ingresso ${this.bps(d.entry_edge_bps)}`)
          if (d.sizing_ratio_live_over_bt != null) {
            bits.push(`qty reale/BT ${d.sizing_ratio_live_over_bt}×${d.sizing_divergence ? ' ⚠ fuori banda' : ''}`)
          }
          card.footer = bits.join(' · ')
          return card
        })
    },
    dayReading(result) {
      const counts = (result?.summary && result.summary.counts) || {}
      const lines = []
      const missing = counts.never_submitted || 0
      const notFilledEntries = Object.entries(counts).filter(([k]) => k.startsWith('live_order_not_filled:'))
      const notFilled = notFilledEntries.reduce((a, [, n]) => a + n, 0)
      const extra = counts.extra_live_order || 0
      const partial = counts.partial_fill || 0
      const sizing = counts.sizing_divergence || 0
      const exitMissing = counts.exit_missing || 0
      const exitNotFilled = counts.exit_not_filled || 0
      const exitPartial = counts.exit_partial_fill || 0

      const addNoTradeReason = (name, enabled, reasons) => {
        if (!enabled) return
        const text = (reasons || []).map((r) => {
          const label = r?.label || 'Causale non disponibile'
          return r?.detail ? `${label} (${r.detail})` : label
        }).join(' | ')
        lines.push({ cls: 'text-orange-9', text: `${name}: nessun ordine — ${text || 'causale non disponibile'}.` })
      }
      addNoTradeReason('Backtest', result?.summary?.bt_no_trade, result?.summary?.bt_no_trade_reasons)
      addNoTradeReason('Alpaca', result?.summary?.live_no_trade, result?.summary?.live_no_trade_reasons)

      if (missing) {
        lines.push({ cls: 'text-negative', text: `${missing} ordine/i previsti dal backtest e mai inviati nel reale (ingresso mancato).` })
      }
      if (exitMissing || exitNotFilled || exitPartial) {
        const parts = []
        if (exitMissing) parts.push(`${exitMissing} senza alcun ordine di uscita`)
        if (exitNotFilled) parts.push(`${exitNotFilled} con uscita inviata ma non eseguita`)
        if (exitPartial) parts.push(`${exitPartial} con uscita solo parziale`)
        lines.push({ cls: 'text-negative', text: `Posizioni entrate ma non chiuse come nel backtest: ${parts.join(', ')}. La strategia esce sempre in pieno alla sessione successiva.` })
      }
      if (notFilled) {
        const byStatus = notFilledEntries
          .map(([k, n]) => `${n} ${this.diffCategoryLabel(k).replace('ordine inviato ma non eseguito — ', '')}`)
          .join(', ')
        lines.push({ cls: 'text-negative', text: `${notFilled} ordine/i inviati ma non eseguiti (${byStatus}).` })
      }
      if (partial) {
        lines.push({ cls: 'text-negative', text: `${partial} ordine/i eseguiti solo in parte (fill parziale broker-side).` })
      }
      if (extra) {
        lines.push({ cls: 'text-negative', text: `${extra} ordine/i reali su titoli non previsti dal backtest — selezione/segnale divergente, oppure contaminazione da un'altra strategia sullo stesso conto.` })
      }
      if (sizing) {
        lines.push({ cls: 'text-grey-8', text: `${sizing} titolo/i con quantità reale/backtest fuori banda 0.85–1.15: atteso, l'equity simulata del replay diverge da quella reale del conto — non è un errore di esecuzione.` })
      }

      const edges = (result?.diffs || [])
        .filter((d) => d.category === 'matched' && d.entry_edge_bps != null)
        .map((d) => Number(d.entry_edge_bps))
      if (edges.length) {
        const avg = edges.reduce((a, b) => a + b, 0) / edges.length
        const worst = edges.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a))
        lines.push({
          cls: Math.abs(avg) >= 15 ? 'text-orange-9' : 'text-grey-8',
          text: `Slippage prezzo di ingresso: media ${this.bps(avg)}, max ${this.bps(worst)} su ${edges.length} ordini combacianti.`,
        })
      }

      if (!lines.length) {
        lines.push({ cls: 'text-positive', text: 'Nessuna divergenza: tutti gli ordini reali combaciano con il backtest.' })
      }
      return lines
    },
    commitCaveat(result) {
      const res = result?.core_commit_resolution
      if (res && res !== 'exact') {
        return `Il replay non ha usato il commit esatto di quel giorno (${res}): parte delle divergenze di selezione titoli può essere artefatto del commit, non un problema reale.`
      }
      return ''
    },
  },
}
</script>

<style scoped>
.footprint-table {
  width: 100%;
  border-collapse: collapse;
}
.footprint-table th, .footprint-table td {
  text-align: right;
  padding: 2px 8px;
}
.footprint-table th:first-child, .footprint-table td:first-child {
  text-align: left;
}
.stratargs-pre {
  font-size: 0.75rem;
  max-height: 300px;
  overflow: auto;
  background: rgba(0, 0, 0, 0.04);
  padding: 8px;
  border-radius: 4px;
}
.full-height {
  height: 100%;
}

/* Guadagno giorno — cella di riga: due valori etichettati, a colpo d'occhio */
.day-return {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 8px;
  row-gap: 1px;
  align-items: baseline;
  min-width: 120px;
}
.day-return__tag {
  font-size: 0.68rem;
  letter-spacing: 0.04em;
  color: #888;
  text-transform: uppercase;
}
.day-return__val {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

/* Spaccato per simbolo: card con griglia ingresso/uscita/guadagno */
.sym-cards {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.entry-receipts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 10px;
}
.entry-receipt {
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 6px;
  background: #fff;
  padding: 8px;
}
.sym-card {
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-left-width: 4px;
  border-radius: 6px;
  padding: 8px 10px;
  background: #fff;
  min-width: 300px;
  flex: 1 1 340px;
}
.sym-card.card-hard { border-left-color: #c10015; }
.sym-card.card-soft { border-left-color: #f57c00; }
.sym-card.card-ok   { border-left-color: #21ba45; }
.sym-card__head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 6px;
}
.sym-card__symbol {
  font-weight: 700;
  font-size: 0.95rem;
}
.sym-card__cat {
  font-size: 0.75rem;
  color: #666;
  text-align: right;
}
.sym-grid {
  display: grid;
  grid-template-columns: 4.5rem 1fr 1fr 4.5rem;
  gap: 2px 8px;
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
  align-items: baseline;
}
.sym-grid__corner { }
.sym-grid__col {
  font-size: 0.66rem;
  letter-spacing: 0.05em;
  color: #999;
  text-align: right;
}
.sym-grid__row {
  font-size: 0.72rem;
  color: #888;
  text-transform: uppercase;
}
.sym-grid > span:not(.sym-grid__row):not(.sym-grid__col):not(.sym-grid__corner) {
  text-align: right;
}
.sym-card__foot {
  margin-top: 6px;
  padding-top: 5px;
  border-top: 1px solid rgba(0, 0, 0, 0.08);
  font-size: 0.72rem;
  color: #777;
}
</style>
