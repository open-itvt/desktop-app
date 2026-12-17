<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import {
  ArrowsPointingOutIcon,
  ArrowsPointingInIcon,
  PauseIcon,
  PlayIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
} from '@heroicons/vue/24/outline'
import LiveBadge from '@/components/ui/LiveBadge.vue'
import { useChannels, hlsUrl as streamFor, PLAYER_BASE_URL } from '@/composables/useChannels'
import { fetchEpg, onAir, hhmm } from '@/composables/useEpgApi'
import type { ApiChannel } from '@/composables/useEpgApi'
import { getSettings } from '@/composables/useSettings'
import { recordWatch } from '@/composables/useWatchHistory'
import { startPlayer, stopPlayer, getStreamUrl, isLinux } from '@/composables/useBackend'

const route = useRoute()
const { loading: loadingChannels, find } = useChannels()

const info = computed(() => find(route.params.channel as string))
const epg = ref<ApiChannel[]>([])
const now = ref(new Date())

const channel = computed(() => {
  const name = info.value?.name ?? ''
  const live = onAir(epg.value.find(c => c.name === name), now.value)
  return {
    name,
    currentProgram: live?.title ?? 'Transmisja na żywo',
    timeRange: live ? `${hhmm(live.start)} - ${hhmm(live.end)}` : '',
  }
})

const streamUrl = ref('')
const loading = ref(true)
const playing = ref(false)
const fullscreen = ref(false)
const volume = ref(100)
const muted = ref(false)
const useEmbed = computed(() => !isLinux())
const iframeRef = ref<HTMLIFrameElement | null>(null)
const embedUrl = computed(() =>
  info.value ? `${PLAYER_BASE_URL}/${info.value.slug}?controls=false&blur=0&accent=a81414` : ''
)
const autoplay = getSettings().autoplay
let wantsPlay = autoplay

// A blocked or unreachable player never reports, so say that instead of offering a dead button
const silent = ref(false)
let silenceTimer: ReturnType<typeof setTimeout> | undefined
function onPlayerLoad() {
  clearTimeout(silenceTimer)
  silenceTimer = setTimeout(() => { silent.value = true }, 8000)
}

// The embedded player reports its state; mirror it so the overlay and buttons match the picture
function onPlayerMessage(e: MessageEvent) {
  if (e.source !== iframeRef.value?.contentWindow || e.data?.source !== 'itv-player') return
  clearTimeout(silenceTimer)
  silent.value = false
  if (e.data.playing && !wantsPlay) return postMsg('pause')
  playing.value = e.data.playing
  postMsg('setVolume', { volume: volume.value })
  postMsg('mute', { active: muted.value })
}

function postMsg(type: string, payload?: Record<string, any>) {
  iframeRef.value?.contentWindow?.postMessage({ type, ...payload }, '*')
}

async function startStream() {
  if (!info.value) { loading.value = loadingChannels.value; return }
  loading.value = true
  wantsPlay = autoplay
  playing.value = false
  silent.value = false
  clearTimeout(silenceTimer)
  recordWatch(`live:${info.value.name}`)
  const hlsUrl = streamFor(info.value.slug)

  if (isLinux()) {
    // Linux: use GStreamer pipeline → MJPEG via proxy
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await startPlayer(hlsUrl)
        streamUrl.value = getStreamUrl()
        loading.value = false
        return
      } catch (e) {
        console.error(`Attempt ${attempt + 1} failed:`, e)
        await new Promise(r => setTimeout(r, 300))
      }
    }
  } else {
    // Win/Mac: direct HLS via <video> tag
    streamUrl.value = hlsUrl
    loading.value = false
  }
}

async function stopStream() {
  if (isLinux()) await stopPlayer()
  streamUrl.value = ''
}

watch([() => info.value?.slug, loadingChannels], ([slug], [previous]) => {
  if (slug !== previous) stopStream().then(() => startStream())
  else if (!slug) loading.value = loadingChannels.value
})

startStream()

onUnmounted(() => {
  stopStream()
  document.removeEventListener('fullscreenchange', syncFs)
  window.removeEventListener('message', onPlayerMessage)
  clearInterval(timer)
  clearTimeout(silenceTimer)
})

function syncFs() {
  fullscreen.value = !!document.fullscreenElement
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  document.addEventListener('fullscreenchange', syncFs)
  window.addEventListener('message', onPlayerMessage)
  timer = setInterval(() => { now.value = new Date() }, 30000)
  epg.value = await fetchEpg()
})

function togglePlay() {
  playing.value = !playing.value
  wantsPlay = playing.value
  if (useEmbed.value) {
    // When playing becomes true, tell the embed to start
    if (playing.value) postMsg('play')
    else postMsg('pause')
  }
}

function toggleFullscreen() {
  fullscreen.value = !fullscreen.value
  const el = document.querySelector('.player-wrap')
  if (el) {
    if (fullscreen.value) {
      el.requestFullscreen?.()
    } else {
      document.exitFullscreen?.()
    }
  }
}

function toggleMute() {
  muted.value = !muted.value
  if (useEmbed.value) {
    postMsg('mute', { active: muted.value })
  }
}

watch(volume, (v) => {
  if (useEmbed.value) {
    postMsg('setVolume', { volume: v })
  }
})
</script>

<template>
  <div class="live-view">
    <div class="live-topbar">
      <div class="topbar-center">
        <LiveBadge />
        <span class="channel-label">{{ channel.name }}</span>
      </div>
    </div>

    <div class="player-wrap">
      <!-- iframe always loads but stays hidden-paused until user clicks play -->
      <iframe
        v-if="streamUrl && useEmbed"
        ref="iframeRef"
        @load="onPlayerLoad"
        :src="embedUrl"
        class="player-iframe"
        :class="{ paused: !playing }"
        allowfullscreen
        allow="autoplay; encrypted-media; fullscreen"
      />
      <img
        v-else-if="streamUrl"
        :src="streamUrl"
        class="player-stream"
        :class="{ paused: !playing }"
        alt="Live stream"
      />
      <div v-else-if="loading" class="player-overlay-content">
        <div class="spinner" />
        <span class="overlay-text">Ładowanie strumienia...</span>
      </div>
      <div v-else class="player-overlay-content">
        <span class="overlay-text">{{ info ? 'Brak strumienia' : 'Nie ma takiego kanału albo nie udało się pobrać listy kanałów.' }}</span>
      </div>

      <!-- Play overlay — shown when player is loaded but paused -->
      <div v-if="silent" class="player-silent" role="alert">Player nie odpowiada. Sprawdź połączenie i spróbuj ponownie za chwilę.</div>
      <div v-else-if="streamUrl && !playing" class="play-overlay" @click="togglePlay">
        <PlayIcon class="big-icon" />
        <span class="overlay-text">Naciśnij play, aby odtworzyć</span>
      </div>
    </div>

    <div class="player-controls">
      <button class="ctrl-btn" @click="togglePlay" :title="playing ? 'Wstrzymaj' : 'Odtwarzaj'">
        <PauseIcon v-if="playing" class="ctrl-icon" />
        <PlayIcon v-else class="ctrl-icon" />
      </button>
      <div class="volume-wrap">
        <button class="ctrl-btn ctrl-btn--small" @click="toggleMute" :title="muted ? 'Włącz dźwięk' : 'Wycisz'">
          <SpeakerXMarkIcon v-if="muted || volume === 0" class="ctrl-icon" />
          <SpeakerWaveIcon v-else class="ctrl-icon" />
        </button>
        <input
          v-model.number="volume"
          type="range"
          min="0"
          max="100"
          class="volume-slider"
          :style="{ '--p': volume + '%' }"
          @input="muted = volume === 0"
        />
      </div>
      <div class="controls-info">
        <span class="program-title">{{ channel.currentProgram }}</span>
        <span class="time-range">{{ channel.timeRange }}</span>
      </div>
      <button class="ctrl-btn" @click="toggleFullscreen" title="Pełny ekran">
        <ArrowsPointingOutIcon v-if="!fullscreen" class="ctrl-icon" />
        <ArrowsPointingInIcon v-else class="ctrl-icon" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.live-view { display: flex; flex-direction: column; height: 100%; background: var(--p-bg); color: var(--p-text); position: relative; --live-bg: var(--p-accent); }

.live-topbar { display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 6px 16px; pointer-events: none; position: absolute; top: 0; left: 0; right: 0; z-index: 11; background: linear-gradient(#000000b0, transparent); }

.topbar-center {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
}

.channel-label { font-family: var(--font-display); font-size: 18px; font-weight: 700; letter-spacing: 0.04em; color: #fff; }

.ctrl-btn { display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 10px; border: none; background: transparent; color: var(--p-text); cursor: pointer; transition: background 0.15s; flex-shrink: 0; }

.ctrl-btn--small { width: 44px; height: 44px; }

.player-controls .ctrl-btn:hover { background: rgba(255,255,255,0.1); }

.ctrl-icon { width: 22px; height: 22px; }

.player-wrap {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #000;
  overflow: hidden;
  position: relative;
}

.player-stream { width: 100%; height: 100%; object-fit: contain; }
.player-iframe { width: 100%; height: 100%; border: none; }
.player-iframe.paused { pointer-events: none; }
.player-stream.paused { filter: brightness(0.4); }

.player-silent { position: absolute; inset: 0; z-index: 10; display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; background: var(--p-bg); color: var(--p-muted); font-size: 14px; }

.play-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: rgba(255,255,255,0.7);
  cursor: pointer;
  z-index: 10;
  transition: background 0.25s;
}

.play-overlay:hover {
  background: rgba(0,0,0,0.25);
}

.player-overlay-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  color: rgba(255,255,255,0.5);
}

.overlay-text {
  font-size: 14px;
}

.big-icon {
  width: 48px;
  height: 48px;
}

.spinner { width: 44px; height: 44px; border: 3px solid rgba(255,255,255,0.25); border-top-color: #fff; border-radius: 50%; animation: spin 0.8s linear infinite; }

@keyframes spin {
  to { transform: rotate(360deg); }
}

.player-controls { display: flex; align-items: center; gap: 4px; padding: 8px 8px; background: var(--p-bg); border-top: 1px solid var(--p-line); }

.controls-info { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 12px; margin-left: 12px; }

.program-title { font-size: 14px; font-weight: 600; color: var(--p-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.time-range { font-size: 13px; color: var(--p-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }

.volume-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
}

.volume-slider { width: 84px; height: 4px; -webkit-appearance: none; appearance: none; background: linear-gradient(to right, var(--p-accent) var(--p, 100%), rgba(255,255,255,0.16) var(--p, 100%)); border-radius: 2px; cursor: pointer; }

.volume-slider::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 12px; height: 12px; border-radius: 50%; background: #fff; border: none; cursor: pointer; }

.volume-slider::-moz-range-thumb { width: 12px; height: 12px; border-radius: 50%; background: #fff; border: none; cursor: pointer; }
</style>
