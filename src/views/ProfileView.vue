<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { PlayCircleIcon, PencilSquareIcon, TvIcon, StarIcon } from '@heroicons/vue/24/outline'
import VodCard from '@/components/vod/VodCard.vue'
import { fetchVod } from '@/composables/useEpgApi'
import ProfileEditor from '@/components/profile/ProfileEditor.vue'
import PinPrompt from '@/components/profile/PinPrompt.vue'
import { useProfile, userKey } from '@/composables/useProfile'
import { getWatchCount } from '@/composables/useWatchHistory'
import type { VodItem } from '@/types'

const router = useRouter()
const { profile } = useProfile()
const BKS_KEY = 'ivod_bookmarks'
const FAV_KEY = 'itvt_fav_channels'

let allVods: VodItem[] = []
const editMode = ref(false)
const askPin = ref(false)
const bookmarkedVods = ref<VodItem[]>([])
const watchCount = ref(0)
const favCount = ref(0)
const watchedItems = ref<{ id: string; title: string; type: string }[]>([])
const favChannels = ref<string[]>([])

onMounted(async () => {
  loadHistory()
  loadFavChannels()
  window.addEventListener('bookmark-changed', loadBookmarks)
  allVods = await fetchVod()
  loadBookmarks()
  loadWatched()
})
onUnmounted(() => window.removeEventListener('bookmark-changed', loadBookmarks))

// A locked profile asks for its PIN before it can be changed
function openEdit() { if (profile.value.pin) askPin.value = true; else editMode.value = true }
function unlocked() { askPin.value = false; editMode.value = true }

function loadBookmarks() {
  try {
    const ids: number[] = JSON.parse(localStorage.getItem(userKey(BKS_KEY)) || '[]')
    favCount.value = ids.length
    bookmarkedVods.value = allVods.filter(v => ids.includes(v.id))
  } catch { /* ignore */ }
}

function loadHistory() { watchCount.value = getWatchCount() }

function loadWatched() {
  try {
    const raw = localStorage.getItem(userKey('ivod_watch_history')); if (!raw) return
    const ids: string[] = JSON.parse(raw)
    watchedItems.value = ids.slice(-10).reverse().map(id => {
      if (id.startsWith('live:')) return { id, title: id.replace('live:', ''), type: 'live' }
      return { id, title: allVods.find(v => `vod:${v.id}` === id)?.title ?? 'Film VOD', type: 'vod' }
    })
  } catch { /* ignore */ }
}

function loadFavChannels() {
  try { favChannels.value = JSON.parse(localStorage.getItem(userKey(FAV_KEY)) || '[]') } catch { favChannels.value = [] }
}

function goToChannel(name: string) { router.push('/?channel=' + encodeURIComponent(name)) }
function goToVod() { router.push('/vod') }
function openWatched(item: { id: string; title: string; type: string }) {
  if (item.type === 'live') return goToChannel(item.title)
  const v = allVods.find(x => `vod:${x.id}` === item.id)
  if (v) router.push(`/watch/${encodeURIComponent(v.videoName)}/${encodeURIComponent(v.claimId)}`)
  else goToVod()
}
</script>

<template>
  <div class="profile">
    <header class="hero">
      <div class="avatar-large" :style="{ background: profile.color }">{{ profile.initial }}</div>
      <div class="hero-text">
        <h1 class="display-name">{{ profile.nickname }}</h1>
        <p class="hero-stats"><span><b>{{ watchCount }}</b> obejrzane</span><span><b>{{ favCount }}</b> zapisane</span><span><b>{{ favChannels.length }}</b> ulubione kanały</span></p>
      </div>
      <button class="btn" @click="openEdit"><PencilSquareIcon class="btn-icon" /> Edytuj profil</button>
    </header>

    <div class="columns">
      <section class="main-col">
        <h2 class="col-title">Zapisane VOD</h2>
        <div v-if="bookmarkedVods.length" class="saved-grid">
          <VodCard v-for="item in bookmarkedVods" :key="item.id" :item="item" />
        </div>
        <div v-else class="empty">
          <p>Nie masz jeszcze zapisanych filmów. Użyj „Zapisz” przy filmie, a pojawi się tutaj.</p>
          <button class="btn primary" @click="goToVod">Przeglądaj VOD</button>
        </div>
      </section>

      <aside class="side-col">
        <section>
          <h2 class="col-title">Ulubione kanały</h2>
          <p v-if="!favChannels.length" class="muted">Dodaj kanał gwiazdką na stronie Live TV.</p>
          <button v-for="ch in favChannels" :key="ch" class="row" @click="goToChannel(ch)"><StarIcon class="row-icon" /><span>{{ ch }}</span></button>
        </section>
        <section>
          <h2 class="col-title">Obejrzane</h2>
          <p v-if="!watchedItems.length" class="muted">Tu pojawi się to, co obejrzysz.</p>
          <button v-for="item in watchedItems" :key="item.id" class="row" @click="openWatched(item)">
            <TvIcon v-if="item.type === 'live'" class="row-icon" />
            <PlayCircleIcon v-else class="row-icon" />
            <span>{{ item.title }}</span>
          </button>
        </section>
      </aside>
    </div>

    <PinPrompt v-if="askPin" :target="profile" @ok="unlocked" @close="askPin = false" />
    <ProfileEditor v-if="editMode" :target="profile" @close="editMode = false" />
  </div>
</template>

<style scoped>
.profile { padding: 16px 32px 32px; display: flex; flex-direction: column; gap: 32px; }
.hero { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; padding: 24px; border-radius: var(--radius-md); background: linear-gradient(110deg, var(--accent-red-muted), transparent 60%), var(--bg-card); }
.avatar-large { width: 88px; height: 88px; flex-shrink: 0; border-radius: var(--radius-md); background: var(--accent-red); color: #fff; font-family: var(--font-display); font-size: 36px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
.hero-text { flex: 1; min-width: 200px; }
.display-name { font-size: 28px; font-weight: 700; color: var(--text-main); }
.hero-stats { display: flex; flex-wrap: wrap; gap: 20px; font-size: 14px; color: var(--text-muted); }
.hero-stats b { color: var(--text-main); font-variant-numeric: tabular-nums; }
.btn { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border: 1px solid var(--border-focus); border-radius: var(--radius-md); background: transparent; color: var(--text-main); font-size: 13px; font-weight: 600; cursor: pointer; }
.btn:hover { background: var(--bg-hover); }
.btn.primary { background: var(--accent-red); border-color: var(--accent-red); color: #fff; }
.btn-icon { width: 16px; height: 16px; }
.columns { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 32px; align-items: start; }
.main-col { display: flex; flex-direction: column; gap: 12px; }
.side-col { display: flex; flex-direction: column; gap: 32px; }
.side-col section { display: flex; flex-direction: column; gap: 6px; }
.col-title { font-size: 18px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px; }
.saved-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 16px; }
.empty { display: flex; flex-direction: column; align-items: flex-start; gap: 16px; padding: 32px 24px; border: 1px dashed var(--border-focus); border-radius: var(--radius-md); color: var(--text-muted); }
.muted { font-size: 13px; color: var(--text-muted); }
.row { display: flex; align-items: center; gap: 12px; height: 44px; padding: 0 12px; border: none; border-radius: var(--radius-md); background: var(--bg-card); color: var(--text-main); font-size: 13px; font-weight: 600; text-align: left; cursor: pointer; }
.row:hover { filter: brightness(1.15); }
.row span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row-icon { width: 18px; height: 18px; flex-shrink: 0; color: var(--accent-red); }
@media (max-width: 960px) { .columns { grid-template-columns: minmax(0, 1fr); } }
</style>
