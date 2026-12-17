<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MagnifyingGlassIcon, BellIcon, XMarkIcon, ArrowLeftIcon, TvIcon, UserIcon, Cog6ToothIcon, ArrowRightStartOnRectangleIcon, SunIcon, MoonIcon, ArrowsPointingOutIcon, ArrowsPointingInIcon, ArrowUpIcon, ArrowDownIcon, FilmIcon, ClockIcon } from '@heroicons/vue/24/outline'
import { useChannels } from '@/composables/useChannels'
import { fetchEpg, realProgrammes, onAir, hhmm } from '@/composables/useEpgApi'
import { useNotifications } from '@/composables/useNotifications'
import { searchVideos } from '@/composables/useOdysee'
import { useTheme } from '@/composables/useTheme'
import { useProfile, userKey } from '@/composables/useProfile'
import { getWatchCount } from '@/composables/useWatchHistory'
import { useFullscreen } from '@/composables/useFullscreen'
import type { VodItem } from '@/types'

interface ChannelResult {
  type: 'channel'
  name: string
  slug: string
}

interface EpgProgramResult {
  type: 'epg'
  title: string
  channel: string
  time: string
  day: number
  live: boolean
}

type SearchResult = VodItem | ChannelResult | EpgProgramResult

const route = useRoute()
const router = useRouter()
const { channels } = useChannels()
const { notices, enabled: noticesEnabled, refresh: refreshNotices } = useNotifications()
const { profile, logout } = useProfile()
const { theme, toggle: toggleTheme } = useTheme()

const clock = ref('')
let intervalId: ReturnType<typeof setInterval> | undefined
const { isFullscreen, toggle: toggleFullscreen } = useFullscreen()
const isMac = navigator.userAgent.indexOf('Mac') !== -1

function updateClock() {
  const now = new Date()
  clock.value = now.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })
}

onMounted(() => {
  updateClock()
  intervalId = setInterval(updateClock, 10000)
  window.addEventListener('open-search', openSearch)
  document.addEventListener('click', closeProfileOnOutside)
})

onUnmounted(() => {
  if (intervalId) clearInterval(intervalId)
  window.removeEventListener('open-search', openSearch)
  document.removeEventListener('click', closeProfileOnOutside)
})

const showSearch = ref(false)
const showNotifications = ref(false)
const showProfile = ref(false)
const searchQuery = ref('')
const searchResults = ref<SearchResult[]>([])
const searching = ref(false)
const searched = ref(false)

// Profile stats
const watchCount = ref(0)
const favCount = ref(0)

function loadProfileStats() {
  watchCount.value = getWatchCount()
  try {
    const raw = localStorage.getItem(userKey('ivod_bookmarks'))
    if (raw) { const ids = JSON.parse(raw); favCount.value = ids.length }
  } catch { /* ignore */ }
}

const active = ref(0)
const searchInput = ref<HTMLInputElement>()
let debounce: ReturnType<typeof setTimeout> | undefined
let runId = 0

function openSearch() {
  showSearch.value = true
  searchResults.value = []
  searched.value = false
  searchQuery.value = ''
  active.value = 0
  doSearch()
  nextTick(() => searchInput.value?.focus())
}

function closeSearch() {
  showSearch.value = false
  clearTimeout(debounce)
  runId++
  searching.value = false
  searchResults.value = []
  searched.value = false
  searchQuery.value = ''
}

// Results appear while typing; an empty box suggests the channels
watch(searchQuery, (q) => {
  clearTimeout(debounce)
  active.value = 0
  if (!showSearch.value) return
  if (!q.trim()) doSearch()
  else debounce = setTimeout(doSearch, 300)
})

function onSearchKeydown(e: KeyboardEvent) {
  const n = searchResults.value.length
  if (e.key === 'Escape') closeSearch()
  else if (e.key === 'ArrowDown' && n) { e.preventDefault(); active.value = (active.value + 1) % n; scrollActive() }
  else if (e.key === 'ArrowUp' && n) { e.preventDefault(); active.value = (active.value - 1 + n) % n; scrollActive() }
  else if (e.key === 'Enter') {
    clearTimeout(debounce)
    if (searchResults.value[active.value] && !searching.value) goToResult(searchResults.value[active.value])
    else doSearch()
  }
}

function scrollActive() {
  nextTick(() => document.querySelector('.result-row.active')?.scrollIntoView({ block: 'nearest' }))
}

async function doSearch() {
  const q = searchQuery.value.trim()
  const run = ++runId
  const ql = q.toLowerCase()
  searching.value = !!q
  searched.value = !!q

  const channelResults: ChannelResult[] = channels.value
    .filter(ch => ch.name.toLowerCase().includes(ql))
    .map(ch => ({ type: 'channel' as const, name: ch.name, slug: ch.slug }))

  if (!q) {
    searchResults.value = channelResults
    return
  }

  // Programmes that have not ended yet
  const epgResults: EpgProgramResult[] = []
  const today = new Date().setHours(0, 0, 0, 0)
  for (const ch of await fetchEpg()) {
    const live = onAir(ch)
    for (const p of realProgrammes(ch)) {
      if (new Date(p.end) < new Date() || !p.title.toLowerCase().includes(ql)) continue
      const day = Math.max(0, Math.round((new Date(p.start).setHours(0, 0, 0, 0) - today) / 86400000))
      epgResults.push({ type: 'epg', title: p.title, channel: ch.name, time: hhmm(p.start), day, live: live?.id === p.id })
    }
  }

  let vodResults: VodItem[] = []
  try {
    vodResults = await searchVideos(q)
  } catch { /* ignore */ }

  if (run !== runId) return // a newer search replaced this one
  searchResults.value = [...channelResults, ...epgResults, ...vodResults]
  searching.value = false
}

const groups = computed(() => {
  const list = searchResults.value.map((r, index) => ({ r, index }))
  return [
    { title: searched.value ? 'Kanały' : 'Kanały na żywo', items: list.filter(x => isChannel(x.r)) },
    { title: 'W programie', items: list.filter(x => isEpg(x.r)) },
    { title: 'Biblioteka VOD', items: list.filter(x => isVod(x.r)) },
  ].filter(g => g.items.length)
})

function isVod(r: SearchResult): r is VodItem { return 'videoName' in r }
function isChannel(r: SearchResult): r is ChannelResult { return !isVod(r) && (r as any).type === 'channel' }
function isEpg(r: SearchResult): r is EpgProgramResult { return !isVod(r) && (r as any).type === 'epg' }

function resultTitle(r: SearchResult): string {
  if (isVod(r)) return r.title
  if (isChannel(r)) return r.name
  return r.title
}

function resultMeta(r: SearchResult): string {
  if (isVod(r)) return r.date || ''
  if (isChannel(r)) return 'Oglądaj na żywo'
  const when = r.live ? 'teraz' : r.day === 0 ? `dziś ${r.time}` : r.day === 1 ? `jutro ${r.time}` : `za ${r.day} dni, ${r.time}`
  return `${r.channel}, ${when}`
}

function goToResult(r: SearchResult) {
  closeSearch()
  if ('videoName' in r) {
    router.push(`/watch/${encodeURIComponent(r.videoName)}/${encodeURIComponent(r.claimId)}`)
  } else if (r.type === 'channel') {
    router.push(`/live/${r.slug}`)
  } else if (r.live) {
    router.push(`/live/${encodeURIComponent(r.channel)}`)
  } else {
    router.push({ path: '/schedule', query: { day: r.day, q: r.title } })
  }
}

function toggleNotifications() {
  showNotifications.value = !showNotifications.value
  if (showNotifications.value) refreshNotices()
  showProfile.value = false
}

function toggleProfile() {
  showProfile.value = !showProfile.value
  if (showProfile.value) loadProfileStats()
  showNotifications.value = false
}

function closeProfileOnOutside(e: MouseEvent) {
  const target = e.target as HTMLElement
  if (showProfile.value && !target.closest('.avatar-wrapper')) {
    showProfile.value = false
  }
}

function openNotice(n: { channel: string; live: boolean }) {
  showNotifications.value = false
  router.push(n.live ? `/live/${encodeURIComponent(n.channel)}` : '/schedule')
}

function goTo(path: string) {
  showProfile.value = false
  router.push(path)
}

function switchProfile() {
  router.push('/')
  logout()
}

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/')
}
</script>

<template>
  <div>
    <header class="topbar">
      <div class="topbar-left">
        <button v-if="route.path !== '/'" class="back-btn" @click="goBack">
          <ArrowLeftIcon class="back-icon" />
        </button>
        <span class="logo" @click="router.push('/')">iTVT</span>
      </div>
      <div class="topbar-center">
        <div class="search-wrapper" @click="openSearch">
          <MagnifyingGlassIcon class="search-icon" />
          <input type="text" class="search-input" placeholder="Szukaj..." readonly />
        </div>
      </div>
      <div class="topbar-right">
        <span class="clock">{{ clock }}</span>
        <button v-if="!isMac" class="icon-btn" @click="toggleFullscreen" :title="isFullscreen ? 'Pełny ekran (F11)' : 'Pełny ekran (F11)'">
          <ArrowsPointingOutIcon v-if="!isFullscreen" class="icon" />
          <ArrowsPointingInIcon v-else class="icon" />
        </button>
        <button class="icon-btn bell" aria-label="Powiadomienia" @click="toggleNotifications">
          <BellIcon class="icon" />
          <span v-if="notices.length" class="bell-dot" />
        </button>
        <div class="avatar-wrapper">
          <div class="avatar" :style="{ background: profile.color }" @click="toggleProfile">{{ profile.initial }}</div>

          <Transition name="ctx">
            <div v-if="showProfile" class="profile-dropdown">
              <div class="pd-header">
                <div class="pd-avatar" :style="{ background: profile.color }">{{ profile.initial }}</div>
                <div class="pd-id">
                  <span class="pd-name">{{ profile.nickname }}</span>
                  <span class="pd-sub">Obejrzane: {{ watchCount }}, zapisane: {{ favCount }}</span>
                </div>
              </div>
              <button class="pd-item" @click="goTo('/profile')"><UserIcon class="pd-icon" />Mój profil</button>
              <button class="pd-item" @click="goTo('/settings')"><Cog6ToothIcon class="pd-icon" />Ustawienia</button>
              <button class="pd-item" @click="toggleTheme">
                <SunIcon v-if="theme === 'dark'" class="pd-icon" />
                <MoonIcon v-else class="pd-icon" />
                {{ theme === 'dark' ? 'Włącz jasny motyw' : 'Włącz ciemny motyw' }}
              </button>
              <button class="pd-item pd-logout" @click="switchProfile"><ArrowRightStartOnRectangleIcon class="pd-icon" />Wyloguj / zmień profil</button>
            </div>
          </Transition>
        </div>
      </div>
    </header>

    <Teleport to="body">
      <Transition name="modal">
        <div v-if="showSearch" class="search-overlay" @click.self="closeSearch">
          <div class="palette" role="dialog" aria-label="Wyszukiwarka">
            <div class="palette-field">
              <MagnifyingGlassIcon class="palette-icon" />
              <input
                ref="searchInput"
                v-model="searchQuery"
                type="text"
                class="search-modal-input"
                placeholder="Szukaj kanałów, programów i filmów"
                autocomplete="off"
                spellcheck="false"
                @keydown="onSearchKeydown"
              />
              <button class="palette-esc" aria-label="Zamknij wyszukiwarkę" @click="closeSearch">Esc</button>
              <span v-if="searching" class="palette-bar" />
            </div>

            <div v-if="groups.length" class="palette-results" :class="{ stale: searching }">
              <section v-for="g in groups" :key="g.title" class="result-group">
                <h3 class="group-title">{{ g.title }}</h3>
                <button
                  v-for="{ r, index } in g.items"
                  :key="index"
                  class="result-row"
                  :class="{ active: index === active }"
                  @mousemove="active = index"
                  @click="goToResult(r)"
                >
                  <span v-if="isVod(r)" class="result-icon vod">
                    <img :src="r.thumbnailUrl" class="result-thumb" alt="" />
                    <FilmIcon class="r-icon thumb-fallback" />
                  </span>
                  <span v-else-if="isEpg(r)" class="result-icon epg" :class="{ live: r.live }">
                    <span v-if="r.live" class="live-dot" />
                    <ClockIcon v-else class="r-icon" />
                  </span>
                  <span v-else class="result-icon channel"><TvIcon class="r-icon" /></span>
                  <span class="result-info">
                    <span class="result-title">{{ resultTitle(r) }}</span>
                    <span class="result-meta">{{ resultMeta(r) }}</span>
                  </span>
                  <span v-if="index === active" class="result-enter">Enter</span>
                </button>
              </section>
            </div>

            <p v-else-if="searching" class="palette-note">Szukam…</p>
            <p v-else-if="searched" class="palette-note">
              Nic nie znaleziono dla „{{ searchQuery.trim() }}”.<br />Spróbuj krótszej frazy albo innej nazwy.
            </p>
            <p v-else class="palette-note">Nie udało się pobrać listy kanałów. Wpisz nazwę programu lub filmu.</p>

            <footer class="palette-keys">
              <span><ArrowUpIcon class="key-icon" /><ArrowDownIcon class="key-icon" /> wybierz</span>
              <span><kbd>Enter</kbd> otwórz</span>
              <span><kbd>Esc</kbd> zamknij</span>
            </footer>
          </div>
        </div>
      </Transition>
    </Teleport>

    <Teleport to="body">
      <Transition name="modal">
        <div v-if="showNotifications" class="modal-overlay" @click.self="toggleNotifications">
          <div class="modal-card">
            <div class="modal-header">
              <h2 class="modal-title">Powiadomienia</h2>
              <button class="modal-close" @click="toggleNotifications">
                <XMarkIcon class="close-icon" />
              </button>
            </div>
            <p v-if="!noticesEnabled" class="hint-text">Powiadomienia są wyłączone. Włączysz je w Ustawieniach.</p>
            <p v-else-if="!notices.length" class="hint-text">Brak powiadomień. Pojawią się, gdy w programie będzie coś w ciągu najbliższych 3 godzin.</p>
            <div v-else class="notif-list">
              <div v-for="n in notices" :key="n.id" class="notif-item" @click="openNotice(n)">
                <div class="notif-dot" :class="{ muted: !n.live }" />
                <div class="notif-content">
                  <span class="notif-title">{{ n.title }}</span>
                  <span class="notif-desc">{{ n.desc }}</span>
                  <span class="notif-time">{{ n.time }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.topbar { display: flex; align-items: center; height: var(--topbar-height); padding: 0 32px 0 24px; background: var(--bg-sidebar); gap: 16px; }

.topbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 200px;
}

.logo { font-size: 20px; font-weight: 700; color: var(--text-main); cursor: pointer; transition: color 0.2s; }

.logo:hover { color: var(--text-muted); }

.back-btn { display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border: none; border-radius: var(--radius-md); background: transparent; color: var(--text-main); cursor: pointer; transition: background 0.2s; flex-shrink: 0; }

.back-btn:hover { background: var(--bg-hover); }

.back-icon { width: 18px; height: 18px; }

.topbar-center { flex: 1; display: flex; justify-content: center; }

.search-wrapper {
  position: relative;
  width: 100%;
  max-width: 400px;
  cursor: text;
}

.search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%) scaleX(-1);
  width: 18px; height: 18px;
  color: var(--text-muted);
  opacity: 0.55;
  pointer-events: none;
}

.search-input { width: 100%; height: 40px; padding: 0 12px 0 36px; border: none; border-radius: var(--radius-md); background: var(--bg-card); color: var(--text-main); font-family: var(--font-family); font-size: 14px; outline: none; cursor: text; }

.search-input::placeholder { color: var(--text-muted); }

.topbar-right { display: flex; align-items: center; gap: 8px; flex: 0 0 200px; justify-content: flex-end; }

.clock { font-size: 14px; font-weight: 600; color: var(--text-muted); font-variant-numeric: tabular-nums; margin-right: 4px; }

.icon-btn { display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border: none; border-radius: var(--radius-md); background: transparent; color: var(--text-main); cursor: pointer; transition: background 0.2s; }

.icon-btn:hover { background: var(--bg-hover); }

.icon { width: 20px; height: 20px; }
.bell { position: relative; }
.bell-dot { position: absolute; top: 9px; right: 10px; width: 8px; height: 8px; border-radius: 50%; background: var(--accent-red); }

.avatar {
  width: 32px; height: 32px;
  border-radius: 50%;
  background: var(--accent-red);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: filter 0.2s;
}

.avatar:hover { filter: brightness(1.1); }

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  background: rgba(0,0,0,0.7);
  display: flex;
  justify-content: center;
  padding-top: 60px;
}

.modal-card {
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  width: 90%;
  max-width: 560px;
  height: fit-content;
  max-height: 80vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 24px;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  flex-shrink: 0;
}

.modal-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-main);
}

.modal-close {
  width: 32px; height: 32px;
  border: 1px solid var(--border-subtle);
  border-radius: 50%;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: filter 0.2s;
}

.modal-close:hover { filter: brightness(1.1); }

.close-icon { width: 18px; height: 18px; }

.search-overlay {
  position: fixed; inset: 0; z-index: 10000;
  display: flex; justify-content: center; align-items: flex-start;
  padding: 12vh 16px 0;
  background: rgba(8, 6, 8, 0.62);
  backdrop-filter: blur(6px);
}

.palette {
  width: 100%; max-width: 660px; max-height: 70vh;
  display: flex; flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--border-subtle);
  border-radius: 14px;
  background: var(--bg-card);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
}

.palette-field {
  position: relative;
  display: flex; align-items: center; gap: 12px;
  padding: 0 16px;
  border-bottom: 1px solid var(--border-subtle);
  flex-shrink: 0;
}

.palette-icon { width: 22px; height: 22px; color: var(--accent-red); flex-shrink: 0; transform: scaleX(-1); }

.search-modal-input {
  flex: 1; min-width: 0; height: 64px;
  border: none; outline: none; background: transparent;
  color: var(--text-main);
  font-family: var(--font-family);
  font-size: 18px; font-weight: 500; letter-spacing: -0.01em;
}

.search-modal-input::placeholder { color: var(--text-muted); font-weight: 400; }

.palette-esc {
  padding: 4px 8px;
  border: 1px solid var(--border-subtle); border-radius: 6px;
  background: transparent; color: var(--text-muted);
  font-size: 11px; font-weight: 600; cursor: pointer;
}

.palette-esc:hover { color: var(--text-main); background: var(--bg-hover); }

.palette-bar {
  position: absolute; left: 0; bottom: -1px; height: 2px; width: 30%;
  background: var(--accent-red);
  animation: palette-slide 1s ease-in-out infinite;
}

@keyframes palette-slide { from { left: -30%; } to { left: 100%; } }

.palette-results { overflow-y: auto; padding: 6px 8px 8px; transition: opacity 0.15s; }
.palette-results.stale { opacity: 0.55; }

.group-title {
  padding: 12px 10px 6px;
  font-size: 12px; font-weight: 600; color: var(--text-muted);
}

.result-row {
  display: flex; align-items: center; gap: 12px;
  width: 100%; padding: 8px 10px;
  border: none; border-radius: var(--radius-md);
  background: transparent; text-align: left; cursor: pointer;
  font-family: inherit; color: inherit;
}

.result-row.active { background: var(--accent-red-muted); }

.result-icon {
  position: relative;
  display: flex; align-items: center; justify-content: center;
  width: 56px; height: 36px; flex-shrink: 0;
  border-radius: 6px; overflow: hidden;
  background: var(--bg-main);
}

.result-icon.channel { background: var(--accent-red); color: #fff; }
.result-icon.channel .r-icon { color: #fff; }
.result-icon.epg.live { background: var(--accent-red-muted); }

.r-icon { width: 18px; height: 18px; color: var(--text-muted); }
.live-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--accent-red); box-shadow: 0 0 0 4px var(--accent-red-muted); }

.result-thumb { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: 1; }
.thumb-fallback { position: absolute; }

.result-info { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }

.result-title {
  font-size: 14px; font-weight: 600; color: var(--text-main);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}

.result-meta { font-size: 12px; color: var(--text-muted); }

.result-enter { font-size: 11px; font-weight: 600; color: var(--text-muted); flex-shrink: 0; }

.palette-note { padding: 32px 24px; text-align: center; font-size: 14px; line-height: 1.5; color: var(--text-muted); }

.palette-keys {
  display: flex; gap: 20px; padding: 10px 16px;
  border-top: 1px solid var(--border-subtle);
  font-size: 12px; color: var(--text-muted); flex-shrink: 0;
}

.palette-keys span { display: inline-flex; align-items: center; gap: 6px; }
.key-icon { width: 14px; height: 14px; }
.palette-keys kbd {
  padding: 1px 6px; border: 1px solid var(--border-subtle); border-radius: 4px;
  font-family: inherit; font-size: 11px; font-weight: 600;
}

@media (prefers-reduced-motion: reduce) { .palette-bar { animation: none; width: 100%; } }
@media (max-width: 640px) { .palette-keys { display: none; } .search-overlay { padding-top: 8vh; } }

.hint-text {
  font-size: 13px;
  color: var(--text-muted);
  text-align: center;
  padding: 16px 0;
  flex-shrink: 0;
}

.notif-list { display: flex; flex-direction: column; gap: 4px; }

.notif-item {
  display: flex;
  gap: 12px;
  padding: 12px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: filter 0.2s;
}

.notif-item:hover { background: var(--bg-hover); }

.notif-dot {
  width: 10px; height: 10px;
  border-radius: 50%;
  background: var(--accent-red);
  margin-top: 5px;
  flex-shrink: 0;
}

.notif-dot.muted { background: var(--text-dark); }

.notif-content { display: flex; flex-direction: column; gap: 2px; }

.notif-title { font-size: 14px; font-weight: 600; color: var(--text-main); }
.notif-desc { font-size: 12px; color: var(--text-muted); }
.notif-time { font-size: 11px; color: var(--text-dark); }

/* Profile dropdown */
.avatar-wrapper { position: relative; }

.profile-dropdown { position: absolute; top: calc(100% + 8px); right: 0; z-index: 10000; width: 272px; background: var(--bg-card); border: 1px solid var(--border-focus); border-radius: var(--radius-md); padding: 6px; box-shadow: 0 12px 40px rgba(0,0,0,0.45); display: flex; flex-direction: column; gap: 2px; }
.pd-header { display: flex; align-items: center; gap: 12px; padding: 10px 10px 12px; margin-bottom: 4px; border-bottom: 1px solid var(--border-subtle); }
.pd-avatar { width: 40px; height: 40px; flex-shrink: 0; border-radius: var(--radius-md); background: var(--accent-red); color: #fff; font-size: 18px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
.pd-id { display: flex; flex-direction: column; min-width: 0; }
.pd-name { font-size: 14px; font-weight: 700; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pd-sub { font-size: 12px; color: var(--text-muted); }
.pd-item { display: flex; align-items: center; gap: 12px; height: 40px; padding: 0 10px; border: none; border-radius: var(--radius-sm); background: transparent; color: var(--text-main); font-size: 14px; text-align: left; cursor: pointer; }
.pd-item:hover { background: var(--bg-hover); }
.pd-logout { border-top: 1px solid var(--border-subtle); border-radius: 0 0 var(--radius-sm) var(--radius-sm); margin-top: 4px; }
.pd-icon { width: 18px; height: 18px; color: var(--text-muted); }

.ctx-enter-active { transition: opacity 0.15s ease, transform 0.12s ease; }
.ctx-leave-active { transition: opacity 0.1s ease; }
.ctx-enter-from { opacity: 0; transform: translateY(-6px) scale(0.95); }
.ctx-leave-to { opacity: 0; transform: translateY(-4px) scale(0.95); }

.modal-enter-active, .modal-leave-active { transition: opacity 0.2s ease; }
.modal-enter-from, .modal-leave-to { opacity: 0; }
</style>
