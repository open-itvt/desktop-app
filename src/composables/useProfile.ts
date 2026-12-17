import { computed, ref } from 'vue'

export interface Profile {
  id: string
  nickname: string
  initial: string
  color: string
  // A local PIN only keeps housemates out; anyone with access to the files can read the data
  pin?: { salt: string; hash: string }
}

export const MAX_PROFILES = 4
export const COLORS = ['#a81414', '#b45309', '#0f7a4f', '#1d4ed8', '#7e22ce', '#475569']

const LIST_KEY = 'itvt_profiles'
const ACTIVE_KEY = 'itvt_active_profile'
const DATA_KEYS = ['ivod_bookmarks', 'ivod_watch_history', 'itvt_fav_channels', 'itvt_settings']

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

function persist(list: Profile[]) {
  localStorage.setItem(LIST_KEY, JSON.stringify(list))
}

function load(): Profile[] {
  try {
    const list = JSON.parse(localStorage.getItem(LIST_KEY) || '[]')
    if (list.length) return list
  } catch { /* ignore */ }

  // First run: turn the old single profile and its data into the first profile
  let old: Partial<Profile> = {}
  try { old = JSON.parse(localStorage.getItem('ivod_profile') || '{}') } catch { /* ignore */ }
  const nickname = old.nickname || 'Użytkownik'
  const first: Profile = { id: newId(), nickname, initial: old.initial || nickname.charAt(0).toUpperCase(), color: COLORS[0] }
  for (const key of DATA_KEYS) {
    const value = localStorage.getItem(key)
    if (value !== null) localStorage.setItem(`${key}:${first.id}`, value)
  }
  persist([first])
  return [first]
}

const profiles = ref<Profile[]>(load())
// sessionStorage: a reload keeps the profile, a fresh start asks again
const stored = sessionStorage.getItem(ACTIVE_KEY)
const activeId = ref<string | null>(profiles.value.some(p => p.id === stored) ? stored : null)

/** localStorage key for data that belongs to the signed-in profile */
export const userKey = (base: string) => `${base}:${activeId.value}`

async function digest(pin: string, salt: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pin))
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function checkPin(profile: Profile, pin: string) {
  return !profile.pin || (await digest(pin, profile.pin.salt)) === profile.pin.hash
}

export function useProfile() {
  const profile = computed(() => profiles.value.find(p => p.id === activeId.value) ?? profiles.value[0])

  function login(id: string) {
    activeId.value = id
    sessionStorage.setItem(ACTIVE_KEY, id)
  }

  function logout() {
    activeId.value = null
    sessionStorage.removeItem(ACTIVE_KEY)
    localStorage.removeItem('ivod_search_query')
  }

  /** pin: a string sets a new one, null removes it, undefined keeps it */
  async function saveProfile(id: string | null, nickname: string, color: string, pin?: string | null) {
    if (!id && profiles.value.length >= MAX_PROFILES) return
    const name = nickname.trim() || 'Użytkownik'
    const previous = profiles.value.find(p => p.id === id)
    const next: Profile = { id: previous?.id ?? newId(), nickname: name, initial: name.charAt(0).toUpperCase(), color, pin: previous?.pin }
    if (pin === null) delete next.pin
    else if (pin) {
      const salt = newId()
      next.pin = { salt, hash: await digest(pin, salt) }
    }
    profiles.value = previous ? profiles.value.map(p => (p.id === next.id ? next : p)) : [...profiles.value, next]
    persist(profiles.value)
  }

  function removeProfile(id: string) {
    if (profiles.value.length < 2) return
    for (const key of DATA_KEYS) localStorage.removeItem(`${key}:${id}`)
    profiles.value = profiles.value.filter(p => p.id !== id)
    persist(profiles.value)
    if (activeId.value === id) logout()
  }

  return { profiles, activeId, profile, login, logout, saveProfile, removeProfile }
}
