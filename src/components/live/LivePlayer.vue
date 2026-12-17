<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { PlayIcon } from '@heroicons/vue/24/solid'
import LiveBadge from '@/components/ui/LiveBadge.vue'
import type { Channel } from '@/types'
import { useChannels, hlsUrl as streamFor } from '@/composables/useChannels'
import { captureSnapshot, isLinux } from '@/composables/useBackend'

const props = defineProps<{
  channel: Channel
  progress: number | null
}>()

const router = useRouter()
const { find } = useChannels()
const snapshotUrl = ref('')
const loading = ref(true)
const offline = ref(false)

onMounted(() => loadSnapshot())

watch(() => props.channel.name, () => loadSnapshot())

async function loadSnapshot() {
  loading.value = true
  offline.value = false
  snapshotUrl.value = ''

  const info = find(props.channel.name)
  const hlsUrl = info && streamFor(info.slug)
  if (!hlsUrl) {
    offline.value = true
    loading.value = false
    return
  }

  // On non-Linux, snapshot isn't available; show the placeholder instead of offline
  if (!isLinux()) {
    loading.value = false
    return
  }

  try {
    const dataUrl = await captureSnapshot(hlsUrl)
    snapshotUrl.value = dataUrl
  } catch {
    offline.value = true
  }
  loading.value = false
}

function openPlayer() {
  router.push(`/live/${encodeURIComponent(props.channel.name)}`)
}
</script>

<template>
  <div class="live-player">
    <button class="preview" :aria-label="`Oglądaj ${channel.name} na żywo`" @click="openPlayer">
      <img v-if="snapshotUrl" :src="snapshotUrl" class="preview-img" alt="" />
      <span v-else class="preview-empty">
        <span class="preview-name">{{ channel.name }}</span>
        <span v-if="offline" class="preview-note">Transmisja offline</span>
        <span v-else-if="loading" class="preview-note">Ładowanie podglądu...</span>
      </span>
      <LiveBadge v-if="!offline" class="preview-badge" />
      <span v-if="!offline" class="preview-play"><PlayIcon class="play-icon" /></span>
    </button>
    <div v-if="progress !== null" class="progress"><div class="progress-fill" :style="{ width: progress + '%' }" /></div>
    <div class="info">
      <div class="info-text">
        <h1 class="program-title">{{ channel.currentProgram }}</h1>
        <p class="program-sub">{{ channel.name }}<span v-if="channel.timeRange">, {{ channel.timeRange }}</span></p>
      </div>
      <slot name="actions" />
      <button class="watch-btn" @click="openPlayer">Oglądaj na żywo</button>
    </div>
  </div>
</template>

<style scoped>
.live-player { display: flex; flex-direction: column; min-width: 0; }
.preview { position: relative; width: 100%; aspect-ratio: 16 / 9; max-height: 52vh; border: 1px solid rgba(255,255,255,0.28); border-radius: var(--radius-md); overflow: hidden; transition: border-color 0.15s; background: var(--p-bg); color: #fff; cursor: pointer; }
.preview-img { width: 100%; height: 100%; object-fit: cover; }
.preview-empty { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 4px; padding-bottom: 24px; background: radial-gradient(circle at 50% 45%, #3d0a0a, #100808 70%); }
.preview-name { font-family: var(--font-display); font-size: 22px; font-weight: 700; }
.preview-note { font-size: 13px; color: #bcbcc4; }
.preview-badge { position: absolute; top: 14px; left: 14px; }
.preview:focus-visible { border-color: #fff; }
.preview-play { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 72px; height: 72px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--p-accent); transition: transform 0.15s; }
.preview:hover { border-color: rgba(255,255,255,0.5); }
.preview:hover .preview-play { transform: translate(-50%, -50%) scale(1.08); }
.play-icon { width: 32px; height: 32px; margin-left: 4px; }
.progress { height: 4px; margin-top: 8px; border-radius: 2px; background: var(--border-subtle); overflow: hidden; }
.progress-fill { height: 100%; background: var(--accent-red); }
.info { display: flex; align-items: center; gap: 12px; padding-top: 12px; }
.info-text { flex: 1; min-width: 0; }
.program-title { font-size: 22px; font-weight: 700; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.program-sub { font-size: 13px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.watch-btn { height: 44px; padding: 0 24px; border: none; border-radius: var(--radius-md); background: var(--accent-red); color: #fff; font-size: 14px; font-weight: 600; cursor: pointer; flex-shrink: 0; transition: filter 0.2s; }
.watch-btn:hover { filter: brightness(0.85); }
</style>
