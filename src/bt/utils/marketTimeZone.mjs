export function marketTimeZone(mode, localZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  return mode === 'market' ? 'America/New_York' : mode === 'gmt' ? 'UTC' : localZone
}

export function marketTime(stamp, zone, options = {}) {
  return new Date(stamp).toLocaleString('it-IT', { timeZone: zone, hour12: false, ...options })
}
