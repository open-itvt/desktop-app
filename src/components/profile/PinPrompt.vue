<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue'
import { useProfile, checkPin } from '@/composables/useProfile'
import type { Profile } from '@/composables/useProfile'

const props = defineProps<{ target: Profile }>()
const emit = defineEmits<{ ok: []; close: [] }>()
const { profiles, removeProfile } = useProfile()

const pin = ref('')
const wrong = ref(false)
const forgot = ref(false)
const input = ref<HTMLInputElement>()

// The attribute alone does not focus an element inserted later, so the PIN can be typed at once
onMounted(() => nextTick(() => input.value?.focus()))

async function onInput() {
  pin.value = pin.value.replace(/\D/g, '')
  if (pin.value.length < 4) { if (pin.value) wrong.value = false; return }
  if (await checkPin(props.target, pin.value)) return emit('ok')
  wrong.value = true
  pin.value = ''
  input.value?.focus()
}

function reset() {
  removeProfile(props.target.id)
  emit('close')
}
</script>

<template>
  <Teleport to="body">
    <div class="overlay" role="dialog" aria-modal="true" @click.self="emit('close')" @keydown.esc="emit('close')">
      <div class="box">
        <div class="avatar" :style="{ background: target.color }">{{ target.initial }}</div>
        <h2>Podaj PIN dla profilu {{ target.nickname }}</h2>
        <label class="dots" :class="{ wrong }">
          <input ref="input" v-model="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="PIN" @input="onInput" />
          <i v-for="n in 4" :key="n" :class="{ filled: pin.length >= n }" />
        </label>
        <p class="error" role="alert">{{ wrong ? 'Zły PIN. Spróbuj jeszcze raz.' : '' }}</p>
        <button class="link" @click="emit('close')">Anuluj</button>
        <template v-if="profiles.length > 1">
          <button v-if="!forgot" class="link" @click="forgot = true">Nie pamiętam PIN-u</button>
          <button v-else class="link danger" @click="reset">Usuń ten profil razem z jego danymi</button>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 10001; background: rgba(10,8,9,0.94); display: flex; align-items: center; justify-content: center; color: #fff; }
.box { display: flex; flex-direction: column; align-items: center; gap: 16px; text-align: center; }
.avatar { width: 96px; height: 96px; border-radius: 30px; display: flex; align-items: center; justify-content: center; font-family: var(--font-display); font-size: 40px; font-weight: 700; }
h2 { font-size: 18px; }
.dots { position: relative; display: flex; gap: 16px; padding: 12px; border-radius: var(--radius-md); cursor: text; }
.dots:focus-within { outline: 2px solid rgba(255,255,255,0.5); }
.dots input { position: absolute; inset: 0; opacity: 0; }
.dots i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.5); }
.dots i.filled { background: #fff; border-color: #fff; }
.dots.wrong i { border-color: #ef4444; }
.error { min-height: 20px; font-size: 13px; color: #ef4444; }
.link { border: none; background: none; color: #bcbcc4; font-size: 14px; cursor: pointer; }
.link:hover { color: #fff; }
.link.danger { color: #ef4444; }
</style>
