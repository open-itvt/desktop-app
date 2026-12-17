<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { getSettings, saveSettings } from '@/composables/useSettings'
import { PaintBrushIcon, PlayCircleIcon, ShieldCheckIcon, InformationCircleIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import SectionHeader from '@/components/ui/SectionHeader.vue'
import PrivacyModal from '@/components/ui/PrivacyModal.vue'
import { useTheme } from '@/composables/useTheme'
import { useChannel } from '@/composables/useChannel'

const { theme, set: setTheme } = useTheme()
const themes = [{ id: 'dark', label: 'Ciemny' }, { id: 'light', label: 'Jasny' }] as const
const categories = [
  { id: 'look', label: 'Wygląd', icon: PaintBrushIcon },
  { id: 'playback', label: 'Odtwarzanie', icon: PlayCircleIcon },
  { id: 'data', label: 'Dane i prywatność', icon: ShieldCheckIcon },
  { id: 'app', label: 'Aplikacja', icon: InformationCircleIcon },
]
const tab = ref('look')
const { channel, set } = useChannel()

const saved = getSettings()
const notifications = ref(saved.notifications)
const autoplay = ref(saved.autoplay)
watch([notifications, autoplay], () => saveSettings({ notifications: notifications.value, autoplay: autoplay.value }))
const showPrivacy = ref(false)
const showRestartPrompt = ref(false)
const showClearPrompt = ref(false)
const versionLabel = computed(() => channel.value === 'debug' ? '3.0.0 (Debug)' : '3.0.0')
let pendingChannel: 'stable' | 'debug' | null = null

function switchChannel(ch: 'stable' | 'debug') {
  if (ch !== channel.value) {
    pendingChannel = ch
    showRestartPrompt.value = true
  }
}

function confirmChannel() {
  if (pendingChannel) {
    set(pendingChannel)
    showRestartPrompt.value = false
    pendingChannel = null
    window.location.reload()
  }
}

function cancelChannel() {
  showRestartPrompt.value = false
  pendingChannel = null
}

function clearCache() {
  try {
    localStorage.clear()
    sessionStorage.clear()
  } catch { /* ignore */ }
  // Clear cookies
  document.cookie.split(';').forEach(c => {
    document.cookie = c.trim().split('=')[0] + '=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/'
  })
  // Clear Cache Storage API
  if ('caches' in window) {
    caches.keys().then(keys => keys.forEach(k => caches.delete(k))).catch(() => {})
  }
  showClearPrompt.value = false
  window.location.reload()
}
</script>

<template>
  <div class="settings">
    <SectionHeader title="Ustawienia" />

    <div class="settings-layout">
      <nav class="cats" aria-label="Kategorie ustawień">
        <button v-for="c in categories" :key="c.id" class="cat" :class="{ active: tab === c.id }" :aria-current="tab === c.id" @click="tab = c.id">
          <component :is="c.icon" class="cat-icon" />{{ c.label }}
        </button>
      </nav>

      <section class="panel">
        <template v-if="tab === 'look'">
          <h3 class="panel-title">Motyw</h3>
          <div class="theme-cards">
            <button v-for="t in themes" :key="t.id" class="theme-card" :class="{ active: theme === t.id }" :aria-pressed="theme === t.id" @click="setTheme(t.id)">
              <span class="swatch" :class="t.id"><i /><i /><i /></span>
              <span>{{ t.label }}</span>
            </button>
          </div>
        </template>

        <template v-else-if="tab === 'playback'">
          <h3 class="panel-title">Odtwarzanie i powiadomienia</h3>
          <label class="setting-row">
            <span class="setting-info">
              <span class="setting-label">Powiadomienia o programach</span>
              <span class="setting-desc">Pokazuj pod dzwonkiem to, co trwa i zaraz się zacznie</span>
            </span>
            <span class="switch"><input v-model="notifications" type="checkbox" /><span class="slider" /></span>
          </label>
          <label class="setting-row">
            <span class="setting-info">
              <span class="setting-label">Odtwarzaj od razu</span>
              <span class="setting-desc">Transmisja na żywo startuje bez klikania „play”</span>
            </span>
            <span class="switch"><input v-model="autoplay" type="checkbox" /><span class="slider" /></span>
          </label>
        </template>

        <template v-else-if="tab === 'data'">
          <h3 class="panel-title">Dane i prywatność</h3>
          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">Polityka prywatności</span>
              <span class="setting-desc">Dowiedz się, jak przetwarzamy Twoje dane</span>
            </div>
            <button class="text-btn" @click="showPrivacy = true">Przeczytaj</button>
          </div>
          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">Wyczyść pamięć podręczną</span>
              <span class="setting-desc">Usuwa wszystkie profile i ich dane z tego urządzenia</span>
            </div>
            <button class="text-btn" @click="showClearPrompt = true">Wyczyść</button>
          </div>
        </template>

        <template v-else>
          <h3 class="panel-title">Aplikacja</h3>
          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">Kanał aktualizacji</span>
              <span class="setting-desc" v-if="channel === 'stable'">Tylko stabilne wersje (domyślny)</span>
              <span class="setting-desc" v-else>Debug — wersje przedpremierowe z oznaczeniem -debug</span>
            </div>
            <div class="channel-toggle">
              <button class="ch-btn" :class="{ active: channel === 'stable' }" @click="switchChannel('stable')">Stabilny</button>
              <button class="ch-btn" :class="{ active: channel === 'debug' }" @click="switchChannel('debug')">Debug</button>
            </div>
          </div>
          <div class="setting-row"><span class="setting-label">Wersja aplikacji</span><span class="setting-value">{{ versionLabel }}</span></div>
          <div class="setting-row"><span class="setting-label">Język</span><span class="setting-value">Polski</span></div>
          <div class="setting-row"><span class="setting-label">Strefa czasowa</span><span class="setting-value">Europa / Warszawa (UTC+1)</span></div>
        </template>
      </section>
    </div>

    <PrivacyModal v-if="showPrivacy" @close="showPrivacy = false" />

    <!-- Restart prompt -->
    <Teleport to="body">
      <Transition name="modal">
        <div v-if="showRestartPrompt" class="modal-overlay" @click.self="cancelChannel">
          <div class="modal-card restart-card">
            <div class="modal-header">
              <h2 class="restart-title">Zmień kanał</h2>
              <button class="modal-close" @click="cancelChannel">
                <XMarkIcon class="close-icon" />
              </button>
            </div>
            <div class="restart-body">
              <p class="restart-text">Zmiana kanału na <strong>{{ pendingChannel === 'debug' ? 'Debug' : 'Stabilny' }}</strong> wymaga ponownego uruchomienia aplikacji. Kontynuować?</p>
              <div class="restart-actions">
                <button class="restart-btn cancel" @click="cancelChannel">Anuluj</button>
                <button class="restart-btn confirm" @click="confirmChannel">Uruchom ponownie</button>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Clear cache prompt -->
    <Teleport to="body">
      <Transition name="modal">
        <div v-if="showClearPrompt" class="modal-overlay" @click.self="showClearPrompt = false">
          <div class="modal-card restart-card">
            <div class="modal-header">
              <h2 class="restart-title">Wyczyść pamięć podręczną</h2>
              <button class="modal-close" @click="showClearPrompt = false">
                <XMarkIcon class="close-icon" />
              </button>
            </div>
            <div class="restart-body">
              <p class="restart-text">Usunięte zostaną wszystkie profile, PIN-y, ustawienia, zapisane filmy i cache miniaturek. Aplikacja uruchomi się ponownie. Kontynuować?</p>
              <div class="restart-actions">
                <button class="restart-btn cancel" @click="showClearPrompt = false">Anuluj</button>
                <button class="restart-btn confirm" @click="clearCache">Wyczyść i uruchom ponownie</button>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.settings { padding: 16px 32px 32px; display: flex; flex-direction: column; gap: 8px; max-width: 1000px; }
.settings-layout { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 24px; align-items: start; }
.cats { display: flex; flex-direction: column; gap: 4px; position: sticky; top: 16px; }
.cat { display: flex; align-items: center; gap: 12px; height: 44px; padding: 0 12px; border: none; border-radius: var(--radius-md); background: transparent; color: var(--text-muted); font-size: 14px; font-weight: 600; text-align: left; cursor: pointer; }
.cat:hover { background: var(--bg-hover); color: var(--text-main); }
.cat.active { background: var(--accent-red); color: #fff; }
.cat-icon { width: 18px; height: 18px; flex-shrink: 0; }
.panel { background: var(--bg-card); border-radius: var(--radius-md); padding: 8px 24px 16px; }
.panel-title { font-size: 18px; font-weight: 700; color: var(--text-main); padding: 16px 0 8px; }
.theme-cards { display: flex; gap: 16px; padding: 8px 0; flex-wrap: wrap; }
.theme-card { display: flex; flex-direction: column; gap: 10px; width: 180px; padding: 10px; border: 2px solid var(--border-subtle); border-radius: var(--radius-md); background: transparent; color: var(--text-main); font-size: 13px; font-weight: 600; text-align: left; cursor: pointer; }
.theme-card.active { border-color: var(--accent-red); }
.swatch { display: flex; flex-direction: column; gap: 6px; height: 96px; padding: 10px; border-radius: var(--radius-sm); }
.swatch i { height: 10px; border-radius: 3px; }
.swatch i:nth-child(1) { width: 40%; background: #a81414; }
.swatch i:nth-child(2) { height: 40px; }
.swatch i:nth-child(3) { width: 70%; }
.swatch.dark { background: #0f0f11; }
.swatch.dark i:nth-child(n+2) { background: #2a272a; }
.swatch.light { background: #f4f4f5; }
.swatch.light i:nth-child(n+2) { background: #d4d4d8; }
.setting-row { display: flex; align-items: center; justify-content: space-between; padding: 16px 0; gap: 16px; border-bottom: 1px solid var(--border-subtle); }
.setting-row:last-child { border-bottom: none; }
label.setting-row { cursor: pointer; }
.setting-info { display: flex; flex-direction: column; gap: 2px; flex: 1; }
.setting-label { font-size: 14px; font-weight: 500; color: var(--text-main); }
.setting-desc { font-size: 12px; color: var(--text-muted); line-height: 1.4; }
.setting-value { font-size: 14px; color: var(--text-muted); flex-shrink: 0; }
.text-btn { padding: 8px 16px; border: 1px solid var(--border-focus); border-radius: var(--radius-md); background: transparent; color: var(--text-main); font-size: 13px; font-weight: 600; cursor: pointer; flex-shrink: 0; }
.text-btn:hover { border-color: var(--text-muted); }
.switch { position: relative; display: inline-block; width: 40px; height: 22px; flex-shrink: 0; }
.switch input { opacity: 0; width: 0; height: 0; }
.switch input:focus-visible + .slider { outline: 2px solid var(--text-main); outline-offset: 2px; }
.slider { position: absolute; cursor: pointer; inset: 0; background: var(--border-subtle); border-radius: 22px; transition: background 0.2s; }
.slider::before { content: ''; position: absolute; width: 16px; height: 16px; left: 3px; bottom: 3px; background: var(--text-main); border-radius: 50%; transition: transform 0.2s; }
.switch input:checked + .slider { background: var(--accent-red); }
.switch input:checked + .slider::before { transform: translateX(18px); background: #fff; }

.channel-toggle { display:flex; gap:4px; flex-shrink:0; }
.ch-btn { padding:6px 14px; border:1px solid var(--border-subtle); border-radius:var(--radius-sm); background:transparent; color:var(--text-muted); font-size:12px; font-weight:500; cursor:pointer; transition:all 0.2s; }
.ch-btn.active { background:var(--accent-red); border-color:var(--accent-red); color:#fff; }
.ch-btn:hover:not(.active) { filter:brightness(1.1); }
.modal-overlay { position: fixed; inset: 0; z-index: 10000; background: rgba(0,0,0,0.7); display: flex; justify-content: center; align-items: flex-start; padding: 60px 16px; overflow-y: auto; }
.close-icon { width: 18px; height: 18px; }
.modal-enter-active, .modal-leave-active { transition: opacity 0.2s ease; }
.modal-enter-from, .modal-leave-to { opacity: 0; }

/* Restart modal */
.restart-card { max-width: 400px; background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: var(--radius-lg); padding: 24px; }
.restart-card .modal-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.restart-title { font-size: 20px; font-weight: 700; color: var(--accent-red); }
.restart-body { display: flex; flex-direction: column; gap: 16px; }
.restart-text { font-size: 14px; color: var(--text-main); line-height: 1.5; }
.restart-actions { display: flex; gap: 8px; }
.restart-btn { flex: 1; padding: 10px; border-radius: var(--radius-sm); font-size: 13px; font-weight: 600; cursor: pointer; text-align: center; transition: filter 0.2s; }
.restart-btn.cancel { border: 1px solid var(--border-subtle); background: transparent; color: var(--text-muted); }
.restart-btn.confirm { border: 1px solid var(--accent-red); background: var(--accent-red); color: #fff; }
.restart-btn:hover { filter: brightness(1.1); }
</style>
