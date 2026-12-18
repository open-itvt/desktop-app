<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useChannels, liveUrl } from '@/composables/useChannels'
import { getSettings } from '@/composables/useSettings'
import { recordWatch } from '@/composables/useWatchHistory'
import { PLAYER_ORIGIN } from '@/composables/useExclusive'

// The player brings its own controls (quality menu, volume, full screen), the app only hosts it
const route = useRoute()
const { loading, find } = useChannels()
const info = computed(() => find(route.params.channel as string))

const frame = ref<HTMLIFrameElement>()
const autoplay = getSettings().autoplay
let holdBack = !autoplay

// A blocked or unreachable player never reports, so say that instead of showing a blank frame
const silent = ref(false)
let silenceTimer: ReturnType<typeof setTimeout> | undefined
function onLoad() {
  clearTimeout(silenceTimer)
  silenceTimer = setTimeout(() => { silent.value = true }, 8000)
}

function onMessage(e: MessageEvent) {
  if (e.origin !== PLAYER_ORIGIN || e.source !== frame.value?.contentWindow || e.data?.source !== 'itv-player') return
  clearTimeout(silenceTimer)
  silent.value = false
  // "play right away" switched off: pause the first time the player starts on its own
  if (holdBack && e.data.playing) {
    holdBack = false
    frame.value?.contentWindow?.postMessage({ type: 'pause' }, PLAYER_ORIGIN)
  }
}

watch(() => info.value?.name, (name) => {
  silent.value = false
  holdBack = !autoplay
  if (name) recordWatch(`live:${name}`)
}, { immediate: true })

onMounted(() => window.addEventListener('message', onMessage))
onUnmounted(() => {
  window.removeEventListener('message', onMessage)
  clearTimeout(silenceTimer)
})
</script>

<template>
  <div class="live-view">
    <iframe
      v-if="info"
      ref="frame"
      :key="info.slug"
      :src="liveUrl(info.slug)"
      class="player-frame"
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      allowfullscreen
      @load="onLoad"
    />
    <p v-else class="note">{{ loading ? 'Ładowanie kanału…' : 'Nie ma takiego kanału albo nie udało się pobrać listy kanałów.' }}</p>
    <p v-if="silent" class="note over" role="alert">Player nie odpowiada. Sprawdź połączenie i spróbuj ponownie za chwilę.</p>
  </div>
</template>

<style scoped>
.live-view { position: relative; display: flex; height: 100%; background: #000; }
.player-frame { flex: 1; width: 100%; height: 100%; border: none; }
.note { margin: auto; padding: 24px; text-align: center; font-size: 14px; color: var(--p-muted); }
.note.over { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: var(--p-bg); }
</style>
