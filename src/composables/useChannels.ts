import { ref } from 'vue'
import { API_BASE } from '@/composables/useEpgApi'

export interface ChannelInfo {
  id: string
  name: string
  slug: string
}

export const liveUrl = (slug: string) => `https://player-itv.itvt.xyz/?channel=${encodeURIComponent(slug)}&accent=A81414`
export const hlsUrl = (slug: string) => `https://video-itv.itvt.xyz/live/${slug}/index.m3u8`

// Last answer from the API, so the list survives a short outage
const CACHE_KEY = 'itvt_channels_cache'

function cached(): ChannelInfo[] {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]') } catch { return [] }
}

const channels = ref<ChannelInfo[]>(cached())
const loading = ref(false)
let loaded = false

async function reload() {
  loading.value = true
  try {
    const res = await fetch(`${API_BASE}/api/channels`, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const list: any[] = (await res.json()).channels ?? []
    channels.value = list.map(c => ({ id: c.id, name: c.name, slug: c.slug || c.id }))
    localStorage.setItem(CACHE_KEY, JSON.stringify(channels.value))
    loaded = true
  } catch (e) {
    console.warn('Channels API failed:', e)
  }
  loading.value = false
}

/** Short label for the channel tile */
export const channelMark = (name: string) =>
  name.includes(' ') ? name.split(/\s+/).map(w => w.charAt(0)).join('').slice(0, 3).toUpperCase() : name.slice(0, 4)

export function useChannels() {
  if (!loaded && !loading.value) reload()

  /** Accepts a name, slug or id, as used in routes and saved favourites */
  function find(key: string) {
    const k = key.toLowerCase()
    return channels.value.find(c => [c.name, c.slug, c.id].some(v => v.toLowerCase() === k))
  }

  return { channels, loading, reload, find }
}
