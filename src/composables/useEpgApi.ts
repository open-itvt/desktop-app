import { ref } from 'vue'
import type { VodItem } from '@/types'
import { isExclusive, isTauri } from '@/composables/useExclusive'

export const API_BASE = 'https://api.itvt.xyz'

export interface EpgProgram {
  id: string
  title: string
  description: string | null
  start: string
  end: string
  category: { id: string; name: string }
  _virtual?: boolean
}

export interface ApiChannel {
  id: string
  name: string
  epg: EpgProgram[]
}

const apiError = ref(false)
let errorTimeout: ReturnType<typeof setTimeout> | undefined

export function useApiError() {
  function showError() {
    apiError.value = true
    clearTimeout(errorTimeout)
    errorTimeout = setTimeout(() => { apiError.value = false }, 10000)
  }
  function hideError() { apiError.value = false; clearTimeout(errorTimeout) }
  return { apiError, showError, hideError }
}

export function filterEpgByDay(channels: ApiChannel[], dayOffset: number): ApiChannel[] {
  const target = new Date()
  target.setDate(target.getDate() + dayOffset)
  const ds = new Date(target.getFullYear(), target.getMonth(), target.getDate())
  const de = new Date(ds.getTime() + 86400000)
  return channels.map(ch => ({
    ...ch,
    epg: ch.epg.filter(p => { const s = new Date(p.start); return s >= ds && s < de }),
  })).filter(ch => ch.epg.length > 0)
}

// _virtual entries are all-day placeholders from the API, not real programmes
export function realProgrammes(channel: ApiChannel | undefined): EpgProgram[] {
  return (channel?.epg ?? [])
    .filter(p => !p._virtual)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
}

export function onAir(channel: ApiChannel | undefined, now = new Date()) {
  return realProgrammes(channel).find(p => now >= new Date(p.start) && now < new Date(p.end))
}

export const hhmm = (d: string) => new Date(d).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })

export async function fetchEpg(query?: string): Promise<ApiChannel[]> {
  try {
    const url = query ? `${API_BASE}/api/epg?q=${encodeURIComponent(query)}` : `${API_BASE}/api/epg`
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return (await res.json()).channels ?? []
  } catch (e) {
    console.warn('EPG API failed, using fallback:', e)
    useApiError().showError()
    return []
  }
}

/** Server clock minus this computer's clock */
export let serverSkewMs = 0

export async function fetchVod(query?: string): Promise<VodItem[]> {
  try {
    // v=4 lists Exclusive films too, as announcements without a playback address
    const url = `${API_BASE}/api/vod?v=4${query ? `&q=${encodeURIComponent(query)}` : ''}`
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = await res.json()
    if (typeof body.serverTime === 'number') serverSkewMs = body.serverTime * 1000 - Date.now()
    const items: VodItem[] = (body.items ?? []).map(mapApi)
    // outside the app (the website) Exclusive films are not shown at all
    return isTauri() ? items : items.filter(i => !isExclusive(i))
  } catch (e) {
    console.warn('VOD API failed, using fallback:', e)
    useApiError().showError()
    return []
  }
}

/** Odysee claim ids are hex; anything else gets a stable hash so saved items survive a restart */
export function vodId(claimId: string): number {
  const hex = parseInt(claimId.slice(0, 8), 16)
  if (hex) return hex
  let h = 0
  for (const c of claimId) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

function mapApi(api: any): VodItem {
  const ts = api.releaseTime || 0
  return {
    id: vodId(api.id || ''),
    title: api.title || '',
    programName: (api.title || '').replace(/#\d+\s*\|\s*.*$/, '').trim() || api.title || '',
    part: 0, programSlug: '',
    videoName: api.name || api.id || '',
    claimId: api.id || '',
    url: api.url || '',
    exclusive: api.exclusive,
    thumbnailUrl: api.thumbnail ? `${API_BASE}${api.thumbnail}` : '',
    date: ts ? new Date(ts * 1000).toISOString().split('T')[0] : undefined,
    releaseTime: ts, views: 0,
  }
}
