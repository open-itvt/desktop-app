<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { PLAYER_ORIGIN, exclusiveCommand, exclusiveError, isTauri, publicDate, type ExclusiveSession } from '@/composables/useExclusive'
import type { VodItem } from '@/types'

// Protocol: the app signs and opens the session, the player only receives the session token
const props = defineProps<{ item: VodItem }>()

const inApp = isTauri()
const frame = ref<HTMLIFrameElement>()
const opening = ref(true)
const error = ref('')
let lastOpen = 0

const send = (message: Record<string, unknown>) => frame.value?.contentWindow?.postMessage(message, PLAYER_ORIGIN)

async function open() {
  lastOpen = Date.now()
  error.value = ''
  try {
    const session = await exclusiveCommand<ExclusiveSession>('open', { id: props.item.claimId })
    send({ type: 'sessionReady', ...session })
    opening.value = false
  } catch (e) {
    error.value = exclusiveError(e)
  }
}

async function onMessage(e: MessageEvent) {
  if (e.origin !== PLAYER_ORIGIN || e.source !== frame.value?.contentWindow || e.data?.source !== 'itv-player') return
  const d = e.data
  if (d.type === 'key-proof' && typeof d.slug === 'string') {
    try {
      const headers = await exclusiveCommand('key_proof', { slug: d.slug })
      send({ type: 'keyProof', reqId: d.reqId, headers })
    } catch { /* without a proof the server refuses the key and the player reports it */ }
  } else if (d.type === 'session-expiring') {
    open()
  } else if (d.type === 'needs-token' && Date.now() - lastOpen > 30_000) {
    open()
  }
}

onMounted(() => {
  if (!inApp) return
  window.addEventListener('message', onMessage)
  exclusiveCommand('protect', { on: true }).catch(() => {})
})

onUnmounted(() => {
  if (!inApp) return
  window.removeEventListener('message', onMessage)
  exclusiveCommand('protect', { on: false }).catch(() => {})
})
</script>

<template>
  <div class="exclusive">
    <div v-if="!inApp" class="cover">
      <p>To film Exclusive. Do {{ publicDate(item) }} obejrzysz go tylko w aplikacji iTVT na komputer.</p>
      <a class="btn" href="https://vod.itvt.xyz/apps" target="_blank" rel="noreferrer">Pobierz aplikację</a>
    </div>
    <template v-else>
      <iframe
        ref="frame"
        :src="`${PLAYER_ORIGIN}/vod/${encodeURIComponent(item.claimId)}?accent=A81414`"
        class="frame"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowfullscreen
        @load="open"
      />
      <div v-if="error" class="cover" role="alert">
        <p>{{ error }}</p>
        <button class="btn" @click="open">Spróbuj ponownie</button>
      </div>
      <div v-else-if="opening" class="cover" role="status"><p>Otwieram film…</p></div>
    </template>
  </div>
</template>

<style scoped>
.exclusive { position: relative; flex: 1; display: flex; }
.frame { flex: 1; width: 100%; border: none; }
.cover { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; padding: 24px; text-align: center; background: var(--p-bg); color: var(--p-muted); font-size: 14px; }
.cover p { max-width: 420px; line-height: 1.6; }
.btn { padding: 10px 18px; border: none; border-radius: var(--radius-md); background: var(--p-accent); color: #fff; font-size: 14px; font-weight: 600; text-decoration: none; cursor: pointer; }
</style>
