<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { BookmarkIcon } from '@heroicons/vue/24/outline'
import { BookmarkIcon as BookmarkSolid } from '@heroicons/vue/24/solid'
import { fetchVod, vodId } from '@/composables/useEpgApi'
import { getBookmarks, toggleBookmark } from '@/composables/useBookmarks'
import { recordWatch } from '@/composables/useWatchHistory'
import type { VodItem } from '@/types'
import ExclusivePlayer from '@/components/vod/ExclusivePlayer.vue'
import { isExclusive, isTauri, PLAYER_ORIGIN } from '@/composables/useExclusive'

const route = useRoute()
const videoName = computed(() => route.params.videoName as string)
const claimId = computed(() => route.params.claimId as string)

const item = ref<VodItem>()
const saved = ref(false)
const loaded = ref(false)
const exclusive = computed(() => (isExclusive(item.value) ? item.value : undefined))

// Recordings hosted on Odysee are embedded straight from there, everything else goes through the iTVT player
const isOdysee = computed(() =>
  item.value ? (item.value.url ?? '').includes('odysee.com') : /^[0-9a-f]{40}$/.test(claimId.value)
)
const embedUrl = computed(() => {
  if (!claimId.value) return ''
  // on the website only listed films open: an Exclusive one is left off the list
  if (!isTauri() && !item.value && !isOdysee.value) return ''
  return isOdysee.value
    ? `https://odysee.com/$/embed/${encodeURIComponent(videoName.value)}/${encodeURIComponent(claimId.value)}`
    : `${PLAYER_ORIGIN}/vod/${encodeURIComponent(claimId.value)}?accent=A81414`
})

watch(claimId, async (id) => {
  if (!id) return
  item.value = undefined
  loaded.value = false
  saved.value = getBookmarks().includes(vodId(id))
  recordWatch(`vod:${vodId(id)}`)
  item.value = (await fetchVod()).find(v => v.claimId === id)
  loaded.value = true
}, { immediate: true })

function onBookmark() {
  saved.value = toggleBookmark(vodId(claimId.value))
}
</script>

<template>
  <div class="watch-view">
    <div class="watch-bar">
      <h1 class="watch-title">{{ item?.title ?? videoName }}</h1>
      <button class="save-btn" :aria-pressed="saved" @click="onBookmark">
        <BookmarkSolid v-if="saved" class="save-icon" />
        <BookmarkIcon v-else class="save-icon" />
        {{ saved ? 'Zapisane' : 'Zapisz' }}
      </button>
    </div>
    <p v-if="!loaded" class="missing">Ładowanie…</p>
    <ExclusivePlayer v-else-if="exclusive" :key="exclusive.claimId" :item="exclusive" />
    <iframe
      v-else-if="embedUrl"
      :src="embedUrl"
      class="player-iframe"
      allowfullscreen
      allow="autoplay; encrypted-media; fullscreen"
    />
    <p v-else class="missing">Nie udało się otworzyć tego filmu.</p>
  </div>
</template>

<style scoped>
.watch-view { display: flex; flex-direction: column; height: 100%; background: var(--p-bg); color: var(--p-text); }
.watch-bar { display: flex; align-items: center; gap: 16px; min-height: 56px; padding: 6px 16px; border-bottom: 1px solid var(--p-line); }
.watch-title { flex: 1; min-width: 0; font-family: var(--font-display); font-size: 18px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.save-btn { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px; border: 1px solid var(--p-line); border-radius: 10px; background: none; color: var(--p-text); font-size: 14px; font-weight: 600; cursor: pointer; flex-shrink: 0; }
.save-btn:hover { background: rgba(255,255,255,0.1); }
.save-icon { width: 18px; height: 18px; }
.player-iframe { flex: 1; width: 100%; border: none; }
.missing { margin: auto; color: var(--p-muted); }
</style>
