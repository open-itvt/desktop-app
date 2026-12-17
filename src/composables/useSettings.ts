import { userKey } from '@/composables/useProfile'

export interface Settings {
  notifications: boolean
  autoplay: boolean
}

const KEY = 'itvt_settings'

export function getSettings(): Settings {
  const defaults = { notifications: true, autoplay: true }
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(userKey(KEY)) || '{}') } } catch { return defaults }
}

export function saveSettings(settings: Settings) {
  localStorage.setItem(userKey(KEY), JSON.stringify(settings))
}
