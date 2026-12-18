<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { XMarkIcon, UserCircleIcon, CircleStackIcon, FingerPrintIcon, ScaleIcon, CheckBadgeIcon, EnvelopeIcon } from '@heroicons/vue/24/outline'

const emit = defineEmits<{ close: [] }>()

const pages = [
  { title: 'Administrator danych', icon: UserCircleIcon, text: ['Administratorem Twoich danych osobowych jest iTVT. Kontakt: kontakt@itvt.xyz.'] },
  { title: 'Jakie dane zbieramy?', icon: CircleStackIcon, items: [
    'Dane profili: nazwa, kolor i skrót PIN-u (przechowywane lokalnie).',
    'Dane o aktywności: lista zapisanych filmów, historia oglądania, motyw.',
    'Dane techniczne: typ urządzenia, wersja aplikacji (przekazywane do API Odysee).',
  ] },
  { title: 'Pliki cookie', icon: FingerPrintIcon, text: ['Nie używamy cookies śledzących. Używamy localStorage do ustawień i zapisanych filmów. Dane nie są wysyłane poza:'], items: ['api.itvt.xyz (kanały, program, VOD i rejestracja instalacji dla Exclusive)', 'assets-vod.itvt.xyz (filmy z serwera iTVT)', 'api.lbry.tv (wyszukiwanie VOD)', 'odysee.com i player-itv.itvt.xyz (odtwarzacze)', 'video-itv.itvt.xyz (strumieniowanie HLS)'] },
  { title: 'Podstawa prawna', icon: ScaleIcon, text: ['Dane lokalne służą wyłącznie do świadczenia usługi (art. 6 ust. 1 lit. b RODO). Bez profilowania i marketingu.'] },
  { title: 'Twoje prawa', icon: CheckBadgeIcon, text: ['Masz prawo dostępu, sprostowania i usunięcia danych. Dane można usunąć w Ustawieniach, opcją „Wyczyść pamięć podręczną”.'] },
  { title: 'Kontakt', icon: EnvelopeIcon, text: ['W sprawach prywatności: kontakt@itvt.xyz', 'Ostatnia aktualizacja: grudzień 2026'] },
]

const page = ref(0)
const go = (i: number) => { page.value = Math.min(Math.max(i, 0), pages.length - 1) }

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
  else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') go(page.value + 1)
  else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') go(page.value - 1)
}

let lastWheel = 0
function onWheel(e: WheelEvent) {
  if (e.timeStamp - lastWheel < 400 || Math.abs(e.deltaY) < 10) return
  lastWheel = e.timeStamp
  go(page.value + Math.sign(e.deltaY))
}

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="overlay" @click.self="emit('close')">
      <div class="card" role="dialog" aria-modal="true" aria-label="Polityka prywatności" @wheel.prevent="onWheel">
        <header>
          <span>Polityka prywatności</span>
          <button class="close" aria-label="Zamknij" @click="emit('close')"><XMarkIcon class="close-icon" /></button>
        </header>
        <div class="body">
          <Transition name="page" mode="out-in">
            <section :key="page">
              <component :is="pages[page].icon" class="page-icon" />
              <h2>{{ pages[page].title }}</h2>
              <p v-for="t in pages[page].text" :key="t">{{ t }}</p>
              <ul v-if="pages[page].items"><li v-for="t in pages[page].items" :key="t">{{ t }}</li></ul>
            </section>
          </Transition>
          <nav class="dots" aria-label="Sekcje">
            <button v-for="(p, i) in pages" :key="p.title" :class="{ active: i === page }" :title="p.title" :aria-label="p.title" :aria-current="i === page" @click="go(i)" />
          </nav>
        </div>
        <footer>
          <button class="btn" :disabled="page === 0" @click="go(page - 1)">Wstecz</button>
          <button v-if="page < pages.length - 1" class="btn primary" @click="go(page + 1)">Dalej</button>
          <button v-else class="btn primary" @click="emit('close')">Zamknij</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(0,0,0,0.75); }
.card { width: 100%; max-width: 560px; border: 1px solid var(--border-subtle); border-radius: 16px; overflow: hidden; background: var(--bg-card); color: var(--text-main); }
header { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 12px 24px; font-size: 14px; font-weight: 700; color: var(--text-muted); }
.close { width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border: none; border-radius: var(--radius-md); background: none; color: var(--text-muted); cursor: pointer; }
.close:hover { background: var(--bg-hover); }
.close-icon { width: 20px; height: 20px; }
.body { display: flex; gap: 16px; height: 320px; padding: 8px 20px 8px 32px; }
section { flex: 1; min-width: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; font-size: 14px; line-height: 1.6; color: var(--text-muted); }
.page-icon { width: 44px; height: 44px; flex-shrink: 0; color: var(--accent-red); }
h2 { font-family: var(--font-display); font-size: 24px; color: var(--text-main); }
ul { padding-left: 18px; }
.dots { display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 6px; }
.dots button { width: 10px; height: 10px; border: none; border-radius: 5px; background: var(--border-focus); cursor: pointer; transition: height 0.2s, background 0.2s; }
.dots button.active { height: 28px; background: var(--accent-red); }
footer { display: flex; justify-content: space-between; padding: 16px 24px 20px; }
.btn { height: 40px; min-width: 110px; border: 1px solid var(--border-focus); border-radius: var(--radius-md); background: none; color: var(--text-main); font-size: 14px; font-weight: 600; cursor: pointer; }
.btn:disabled { opacity: 0.35; cursor: default; }
.btn.primary { background: var(--accent-red); border-color: var(--accent-red); color: #fff; }
.page-enter-active, .page-leave-active { transition: opacity 0.15s, transform 0.15s; }
.page-enter-from { opacity: 0; transform: translateY(8px); }
.page-leave-to { opacity: 0; transform: translateY(-8px); }
</style>
