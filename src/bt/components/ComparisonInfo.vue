<template>
  <button type="button" class="comparison-info-trigger" :aria-label="label">
    <slot />
    <q-menu max-width="min(560px, 90vw)" max-height="70vh" class="comparison-info-popup">
      <div class="row items-start no-wrap q-gutter-sm">
        <div class="col">{{ text }}</div>
        <q-btn v-close-popup flat round dense icon="close" aria-label="Chiudi informazioni" />
      </div>
    </q-menu>
  </button>
</template>
<script>
export default {
  name: 'ComparisonInfo',
  props: {
    text: { type: String, required: true },
    label: { type: String, default: 'Mostra informazioni' },
  },
}
</script>
<style>
.comparison-info-trigger { border: 0; padding: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.comparison-info-trigger:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
.comparison-info-popup { width: 560px; padding: 16px; white-space: normal; overflow-wrap: anywhere; font-size: 15px; line-height: 1.5; }
</style>
