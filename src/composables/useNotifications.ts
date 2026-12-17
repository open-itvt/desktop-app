import { ref, onMounted, onUnmounted } from 'vue'
import { fetchEpg, realProgrammes, hhmm } from '@/composables/useEpgApi'
import { getSettings } from '@/composables/useSettings'
import { userKey } from '@/composables/useProfile'

export interface Notice {
  id: string
  channel: string
  title: string
  desc: string
  time: string
  live: boolean
}

const AHEAD = 3 * 3600_000

/** Notices come straight from the EPG: what is on now and what starts in the next three hours */
export function useNotifications() {
  const notices = ref<Notice[]>([])
  const enabled = ref(true)

  async function refresh() {
    enabled.value = getSettings().notifications
    if (!enabled.value) { notices.value = []; return }
    let favs: string[] = []
    try { favs = JSON.parse(localStorage.getItem(userKey('itvt_fav_channels')) || '[]') } catch { /* ignore */ }

    const now = Date.now()
    const found: (Notice & { start: number })[] = []
    for (const ch of await fetchEpg()) {
      for (const p of realProgrammes(ch)) {
        const start = new Date(p.start).getTime()
        if (new Date(p.end).getTime() <= now || start - now > AHEAD) continue
        const live = start <= now
        found.push({
          id: p.id, channel: ch.name, live, start,
          title: live ? `Teraz na ${ch.name}` : `Za ${Math.max(1, Math.round((start - now) / 60000))} min na ${ch.name}`,
          desc: p.title,
          time: hhmm(p.start),
        })
      }
    }
    notices.value = found.sort((a, b) => Number(favs.includes(b.channel)) - Number(favs.includes(a.channel)) || a.start - b.start)
  }

  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    refresh()
    timer = setInterval(refresh, 5 * 60_000)
  })
  onUnmounted(() => clearInterval(timer))

  return { notices, enabled, refresh }
}
