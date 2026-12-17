<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { fetchEpg, filterEpgByDay, useApiError } from '@/composables/useEpgApi'
import type { ApiChannel, EpgProgram } from '@/composables/useEpgApi'
import ApiErrorBanner from '@/components/ui/ApiErrorBanner.vue'
import { useChannels, channelMark } from '@/composables/useChannels'
import { useRoute } from 'vue-router'

const { apiError, showError } = useApiError()
const route = useRoute()
const { channels } = useChannels()
const epg = ref<ApiChannel[]>([])
const loading = ref(true)
const selectedDay = ref(Number(route.query.day) || 0) // 0=today, 1=tomorrow, …
const searchHighlight = computed(() => (route.query.q as string) || '')
watch(() => route.query.day, d => { selectedDay.value = Number(d) || 0 })
const now = ref(Date.now())

const days = Array.from({ length: 7 }, (_, offset) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return {
    offset,
    name: offset === 0 ? 'Dziś' : offset === 1 ? 'Jutro' : d.toLocaleDateString('pl-PL', { weekday: 'long' }),
    date: d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' }),
  }
})

const hhmm = (t: string) => new Date(t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })

function row(p: EpgProgram) {
  const start = new Date(p.start).getTime()
  const end = new Date(p.end).getTime()
  const live = now.value >= start && now.value < end
  return {
    id: p.id,
    time: hhmm(p.start),
    end: hhmm(p.end),
    title: p.title,
    category: p.category?.name || 'Inne',
    live,
    past: now.value >= end,
    progress: live ? ((now.value - start) / (end - start)) * 100 : 0,
  }
}

// Every channel keeps its column, also on days with nothing planned
const columns = computed(() => {
  const day = filterEpgByDay(epg.value, selectedDay.value)
  return channels.value.map(ch => {
    const all = day.find(d => d.name === ch.name)?.epg ?? []
    return {
      name: ch.name,
      icon: channelMark(ch.name),
      programs: all.filter(p => !p._virtual).map(row),
      allDay: all.some(p => p._virtual),
    }
  })
})

let timer: ReturnType<typeof setInterval> | undefined

onMounted(async () => {
  timer = setInterval(() => { now.value = Date.now() }, 30000)
  try {
    epg.value = await fetchEpg()
  } catch {
    showError()
  }
  loading.value = false
})
onUnmounted(() => clearInterval(timer))

function isHighlighted(title: string): boolean {
  return searchHighlight.value.length > 0 && title.toLowerCase().includes(searchHighlight.value.toLowerCase())
}
</script>

<template>
  <div class="schedule">
    <ApiErrorBanner :visible="apiError" @close="apiError = false" />
    <h1 class="page-heading">Harmonogram</h1>

    <div class="days" role="group" aria-label="Dzień">
      <button v-for="d in days" :key="d.offset" class="day" :class="{ active: selectedDay === d.offset }" :aria-pressed="selectedDay === d.offset" @click="selectedDay = d.offset">
        <span class="day-name">{{ d.name }}</span>
        <span class="day-date">{{ d.date }}</span>
      </button>
    </div>

    <p v-if="loading" class="state">Ładowanie harmonogramu...</p>
    <p v-else-if="!columns.length" class="state">Nie udało się pobrać programu. Spróbuj ponownie za chwilę.</p>

    <div v-else class="grid">
      <section v-for="ch in columns" :key="ch.name" class="column">
        <header class="channel-header">
          <span class="channel-icon">{{ ch.icon }}</span>
          <h2 class="channel-name">{{ ch.name }}</h2>
          <router-link class="watch" :to="`/live/${encodeURIComponent(ch.name)}`">Oglądaj</router-link>
        </header>
        <ol v-if="ch.programs.length" class="list">
          <li v-for="p in ch.programs" :key="p.id" class="prog" :class="{ live: p.live, past: p.past, highlighted: isHighlighted(p.title) }">
            <span class="time">{{ p.time }}<small>{{ p.end }}</small></span>
            <span class="text">
              <span class="title">{{ p.title }}</span>
              <span class="category">{{ p.category }}</span>
              <span v-if="p.live" class="bar"><i :style="{ width: p.progress + '%' }" /></span>
            </span>
            <span v-if="p.live" class="live-tag">Na żywo</span>
          </li>
        </ol>
        <p v-else class="empty">{{ ch.allDay ? 'Transmisja całodobowa, bez rozpisanych programów.' : 'Brak programów tego dnia.' }}</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.schedule { padding: 16px 32px 32px; display: flex; flex-direction: column; gap: 20px; }
.page-heading { font-size: 28px; font-weight: 700; color: var(--text-main); }
.days { display: flex; gap: 8px; overflow-x: auto; flex-shrink: 0; padding-bottom: 2px; }
.day { flex: 1 0 96px; max-width: 140px; display: flex; flex-direction: column; align-items: center; padding: 8px; border: none; border-radius: var(--radius-md); background: var(--bg-card); color: var(--text-muted); cursor: pointer; }
.day:hover { color: var(--text-main); }
.day.active { background: var(--accent-red); color: #fff; }
.day-name { font-size: 14px; font-weight: 700; text-transform: capitalize; }
.day-date { font-size: 12px; opacity: 0.8; }
.state { padding: 48px; text-align: center; color: var(--text-muted); }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 24px; align-items: start; }
.column { min-width: 0; }
.channel-header { display: flex; align-items: center; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--border-subtle); }
.channel-icon { width: 56px; height: 36px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; border-radius: var(--radius-sm); background: linear-gradient(135deg, #a81414, #3d0a0a); color: #fff; font-family: var(--font-display); font-size: 12px; font-weight: 700; }
.channel-name { flex: 1; font-size: 18px; font-weight: 700; color: var(--text-main); }
.watch { padding: 6px 14px; border: 1px solid var(--border-focus); border-radius: var(--radius-md); color: var(--text-main); font-size: 13px; font-weight: 600; text-decoration: none; }
.watch:hover { background: var(--bg-hover); }
.list { list-style: none; }
.prog { display: flex; align-items: flex-start; gap: 16px; padding: 14px 12px; border-bottom: 1px solid var(--border-subtle); }
.prog.past { opacity: 0.45; }
.prog.live { background: var(--accent-red-muted); border-radius: var(--radius-md); border-bottom-color: transparent; }
.prog.highlighted { box-shadow: inset 0 0 0 2px var(--accent-red); border-radius: var(--radius-md); }
.time { width: 44px; flex-shrink: 0; display: flex; flex-direction: column; font-size: 14px; font-weight: 700; color: var(--text-main); font-variant-numeric: tabular-nums; }
.time small { font-size: 12px; font-weight: 400; color: var(--text-muted); }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.title { font-size: 15px; font-weight: 600; color: var(--text-main); }
.category { font-size: 12px; color: var(--text-muted); }
.bar { height: 3px; margin-top: 8px; border-radius: 2px; background: var(--border-focus); overflow: hidden; }
.bar i { display: block; height: 100%; background: var(--accent-red); }
.live-tag { flex-shrink: 0; padding: 2px 8px; border-radius: 6px; background: var(--accent-red); color: #fff; font-size: 11px; font-weight: 700; }
.empty { padding: 24px 12px; font-size: 13px; color: var(--text-muted); }
</style>
