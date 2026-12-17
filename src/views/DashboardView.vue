<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { StarIcon as StarOutline } from '@heroicons/vue/24/outline'
import { StarIcon as StarSolid } from '@heroicons/vue/20/solid'
import LivePlayer from '@/components/live/LivePlayer.vue'
import { userKey } from '@/composables/useProfile'
import VodCarousel from '@/components/vod/VodCarousel.vue'
import type { Channel } from '@/types'
import { useChannels, channelMark } from '@/composables/useChannels'
import { fetchEpg, realProgrammes, onAir, hhmm } from '@/composables/useEpgApi'
import type { ApiChannel } from '@/composables/useEpgApi'

const FAV_KEY = 'itvt_fav_channels'
const route = useRoute()
const { channels, loading, reload, find } = useChannels()
const selected = ref((route.query.channel as string) || '')
const active = computed(() => find(selected.value) ?? channels.value[0])
const activeName = computed(() => active.value?.name ?? '')
const epgData = ref<ApiChannel[]>([])
const now = ref(new Date())
const favs = ref<string[]>([])

function loadFavs() {
  try { favs.value = JSON.parse(localStorage.getItem(userKey(FAV_KEY)) || '[]') } catch { favs.value = [] }
}
loadFavs()

function toggleFav(name: string) {
  let list = [...favs.value]
  if (list.includes(name)) list = list.filter(f => f !== name)
  else list.push(name)
  localStorage.setItem(userKey(FAV_KEY), JSON.stringify(list))
  favs.value = list
}

const isFav = computed(() => favs.value.includes(activeName.value))

let timer: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  timer = setInterval(() => { now.value = new Date() }, 30000)
  epgData.value = await fetchEpg()
})
onUnmounted(() => clearInterval(timer))

const epgOf = (name: string) => epgData.value.find(c => c.name === name)

function channelInfo(name: string): Channel {
  const live = onAir(epgOf(name), now.value)
  return {
    name,
    currentProgram: live?.title ?? 'Transmisja na żywo',
    timeRange: live ? `${hhmm(live.start)} - ${hhmm(live.end)}` : '',
  }
}

const currentChannel = computed(() => channelInfo(activeName.value))

const progress = computed(() => {
  const p = onAir(epgOf(activeName.value), now.value)
  if (!p) return null
  const start = new Date(p.start).getTime()
  return ((now.value.getTime() - start) / (new Date(p.end).getTime() - start)) * 100
})

const upcoming = computed(() =>
  realProgrammes(epgOf(activeName.value))
    .filter(p => new Date(p.start) > now.value)
    .slice(0, 4)
    .map(p => ({ time: hhmm(p.start), title: p.title }))
)
</script>

<template>
  <div class="dashboard">
    <div v-if="!active" class="no-channels">
      <template v-if="loading">Ładowanie kanałów...</template>
      <template v-else>Nie udało się pobrać listy kanałów. <button class="retry" @click="reload">Spróbuj ponownie</button></template>
    </div>
    <div v-else class="stage">
      <LivePlayer :channel="currentChannel" :progress="progress">
        <template #actions>
          <button class="fav-btn" :class="{ active: isFav }" @click="toggleFav(activeName)" :title="isFav ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'">
            <StarSolid v-if="isFav" class="fav-icon-solid" />
            <StarOutline v-else class="fav-icon-outline" />
          </button>
        </template>
      </LivePlayer>

      <aside class="rail">
        <h2 class="rail-title">Kanały</h2>
        <button v-for="ch in channels" :key="ch.id" class="channel-row" :class="{ active: activeName === ch.name }" :aria-pressed="activeName === ch.name" @click="selected = ch.name">
          <span class="channel-mark">{{ channelMark(ch.name) }}</span>
          <span class="channel-text">
            <span class="channel-title">{{ ch.name }}</span>
            <span class="channel-now">{{ channelInfo(ch.name).currentProgram }}</span>
          </span>
        </button>

        <h2 class="rail-title later">Później w programie</h2>
        <ol v-if="upcoming.length" class="later-list">
          <li v-for="item in upcoming" :key="item.time + item.title">
            <span class="later-time">{{ item.time }}</span>
            <span class="later-name">{{ item.title }}</span>
          </li>
        </ol>
        <p v-else class="later-empty">Brak zaplanowanych programów. <router-link to="/schedule">Sprawdź inne dni</router-link></p>
      </aside>
    </div>
    <VodCarousel />
  </div>
</template>

<style scoped>
.dashboard { display: flex; flex-direction: column; padding: 8px 32px 0; min-height: 100%; }
.no-channels { padding: 48px; text-align: center; color: var(--text-muted); }
.retry { margin-left: 8px; padding: 6px 14px; border: 1px solid var(--border-focus); border-radius: var(--radius-md); background: none; color: var(--text-main); cursor: pointer; }
.stage { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 24px; align-items: start; }
.rail { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.rail-title { font-size: 14px; font-weight: 700; color: var(--text-muted); }
.rail-title.later { margin-top: 16px; }
.channel-row { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px; border: 1px solid transparent; border-radius: var(--radius-md); background: var(--bg-card); color: var(--text-main); text-align: left; cursor: pointer; transition: border-color 0.2s, background 0.2s; }
.channel-row:hover { border-color: var(--border-focus); }
.channel-row.active { border-color: var(--accent-red); background: var(--accent-red-muted); }
.channel-mark { width: 56px; height: 36px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; border-radius: var(--radius-sm); background: linear-gradient(135deg, #a81414, #3d0a0a); color: #fff; font-family: var(--font-display); font-size: 13px; font-weight: 700; }
.channel-text { display: flex; flex-direction: column; min-width: 0; }
.channel-title { font-size: 14px; font-weight: 700; }
.channel-now { font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.later-list { list-style: none; display: flex; flex-direction: column; }
.later-list li { display: flex; gap: 12px; padding: 10px 2px; border-bottom: 1px solid var(--border-subtle); font-size: 13px; }
.later-time { width: 40px; flex-shrink: 0; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.later-name { font-weight: 600; min-width: 0; }
.later-empty { font-size: 13px; color: var(--text-muted); }
.later-empty a { color: var(--text-main); }
.fav-btn { display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; border: none; border-radius: var(--radius-md); background: transparent; color: var(--accent-red); cursor: pointer; flex-shrink: 0; }
.fav-btn:hover { background: var(--bg-hover); }
.fav-icon-solid, .fav-icon-outline { width: 26px; height: 26px; }
@media (max-width: 960px) { .stage { grid-template-columns: minmax(0, 1fr); } }
</style>
