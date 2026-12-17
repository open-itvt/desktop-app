import { userKey } from '@/composables/useProfile'

const KEY = 'ivod_watch_history'

function read(): string[] {
  try {
    const raw = localStorage.getItem(userKey(KEY))
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}

function write(ids: string[]) {
  try { localStorage.setItem(userKey(KEY), JSON.stringify(ids)) } catch { /* ignore */ }
}

export function recordWatch(id: string) {
  write([...read().filter(x => x !== id), id])
}

export function getWatchCount(): number {
  return read().length
}

/** Ids of watched VOD items, oldest first */
export function getWatchedVodIds(): number[] {
  return read().filter(x => x.startsWith('vod:')).map(x => Number(x.slice(4)))
}
