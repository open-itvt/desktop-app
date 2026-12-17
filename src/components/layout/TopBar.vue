<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MagnifyingGlassIcon, BellIcon, XMarkIcon, ArrowLeftIcon, TvIcon, UserIcon, Cog6ToothIcon, ArrowRightStartOnRectangleIcon, SunIcon, MoonIcon, ArrowsPointingOutIcon, ArrowsPointingInIcon } from '@heroicons/vue/24/outline'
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

function openSearch() {
  showSearch.value = true
  searchResults.value = []
  searched.value = false
  searchQuery.value = ''
}

function closeSearch() {
  showSearch.value = false
  searchResults.value = []
  searched.value = false
  searchQuery.value = ''
}

function onSearchKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter') doSearch()
}

async function doSearch() {
  const q = searchQuery.value.trim()
  if (!q) return
  searching.value = true
  searched.value = true

  const ql = q.toLowerCase()

  // Search channels
  const channelResults: ChannelResult[] = channels.value
    .filter(ch => ch.name.toLowerCase().includes(ql))
    .map(ch => ({ type: 'channel' as const, name: ch.name, slug: ch.slug }))

  // Search programmes that have not ended yet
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

  // Search VOD via Odysee API
  let vodResults: VodItem[] = []
  try {
    vodResults = await searchVideos(q)
  } catch { /* ignore */ }

  searchResults.value = [...channelResults, ...epgResults, ...vodResults]

  searching.value = false
}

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
  if (isChannel(r)) return 'Kanał'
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
        <div v-if="showSearch" class="modal-overlay" @click.self="closeSearch">
          <div class="modal-card search-card">
            <div class="modal-header">
              <h2 class="modal-title">Szukaj</h2>
              <button class="modal-close" @click="closeSearch">
                <XMarkIcon class="close-icon" />
              </button>
            </div>
            <div class="search-input-wrap">
              <MagnifyingGlassIcon class="search-input-icon" />
              <input
                v-model="searchQuery"
                type="text"
                class="search-modal-input"
                placeholder="Szukaj programów, kanałów..."
                autofocus
                @keydown="onSearchKeydown"
              />
              <button class="search-go-btn" @click="doSearch">Szukaj</button>
            </div>

            <div v-if="searching" class="search-status">Szukanie...</div>

            <div v-else-if="searched && searchResults.length === 0" class="search-status">
              Brak wyników
            </div>

            <div v-else-if="searchResults.length > 0" class="search-results">
              <div
                v-for="(r, i) in searchResults"
                :key="i"
                class="result-row"
                @click="goToResult(r)"
              >
                <div v-if="isVod(r)" class="result-icon channel">
                  <img :src="r.thumbnailUrl" class="result-thumb" alt="" />
                </div>
                <div v-else-if="isEpg(r)" class="result-icon epg">
                  <span class="r-epg-time">{{ r.time }}</span>
                </div>
                <div v-else class="result-icon channel">
                  <TvIcon class="r-icon" />
                </div>
                <div class="result-info">
                  <span class="result-title">{{ resultTitle(r) }}</span>
                  <span class="result-meta">{{ resultMeta(r) }}</span>
                </div>
              </div>
            </div>

            <p v-else class="hint-text">
              Wpisz nazwę i naciśnij Enter, albo kliknij Szukaj
            </p>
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

.search-input-wrap {
  position: relative;
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
  flex-shrink: 0;
}

.search-input-icon {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%) scaleX(-1);
  width: 20px; height: 20px;
  color: var(--text-muted);
  opacity: 0.55;
  pointer-events: none;
}

.search-modal-input {
  flex: 1;
  padding: 12px 14px 12px 42px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--bg-main);
  color: var(--text-main);
  font-family: var(--font-family);
  font-size: 15px;
  outline: none;
}

.search-modal-input:focus { border-color: var(--border-focus); }
.search-modal-input::placeholder { color: var(--text-muted); }

.search-go-btn {
  padding: 12px 20px;
  border: none;
  border-radius: var(--radius-md);
  background: var(--accent-red);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: filter 0.2s;
  flex-shrink: 0;
}

.search-go-btn:hover { filter: brightness(0.85); }

.search-status {
  text-align: center;
  padding: 24px 0;
  color: var(--text-muted);
  font-size: 13px;
  flex-shrink: 0;
}

.search-results {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.result-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: filter 0.2s;
}

.result-row:hover { background: var(--bg-hover); }

.result-icon.channel {
  width: 44px; height: 32px;
  border-radius: 4px;
  background: var(--accent-red-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.r-icon { width: 18px; height: 18px; color: var(--accent-red); }

.r-epg-time {
  font-size: 11px;
  font-weight: 700;
  color: var(--accent-red);
}

.result-thumb {
  width: 44px; height: 32px;
  border-radius: 4px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--bg-main);
}

.result-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.result-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.result-meta {
  font-size: 11px;
  color: var(--text-dark);
}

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
