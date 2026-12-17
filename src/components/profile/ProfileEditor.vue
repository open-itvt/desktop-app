<script setup lang="ts">
import { ref, computed } from 'vue'
import { useProfile, COLORS } from '@/composables/useProfile'
import type { Profile } from '@/composables/useProfile'

const props = defineProps<{ target: Profile | null }>()
const emit = defineEmits<{ close: [] }>()
const { profiles, saveProfile, removeProfile } = useProfile()

const nickname = ref(props.target?.nickname ?? '')
const color = ref(props.target?.color ?? COLORS[profiles.value.length % COLORS.length])
const usePin = ref(!!props.target?.pin)
const pin = ref('')
const error = ref('')
const confirmDelete = ref(false)
const canDelete = computed(() => !!props.target && profiles.value.length > 1)

async function save() {
  if (!nickname.value.trim()) { error.value = 'Wpisz nazwę profilu.'; return }
  const needsNewPin = usePin.value && !props.target?.pin
  if (usePin.value && (needsNewPin || pin.value) && !/^\d{4}$/.test(pin.value)) { error.value = 'PIN musi mieć 4 cyfry.'; return }
  await saveProfile(props.target?.id ?? null, nickname.value, color.value, usePin.value ? pin.value || undefined : null)
  emit('close')
}

function remove() {
  if (!confirmDelete.value) { confirmDelete.value = true; return }
  removeProfile(props.target!.id)
  emit('close')
}
</script>

<template>
  <Teleport to="body">
    <div class="overlay" @click.self="emit('close')" @keydown.esc="emit('close')">
      <form class="card" role="dialog" aria-modal="true" @submit.prevent="save">
        <h2>{{ target ? 'Edytuj profil' : 'Nowy profil' }}</h2>
        <div class="preview" :style="{ background: color }">{{ nickname.trim().charAt(0).toUpperCase() || '?' }}</div>
        <label class="field">Nazwa
          <input v-model="nickname" maxlength="24" autofocus placeholder="np. Ola" />
        </label>
        <div class="colors">
          <button v-for="c in COLORS" :key="c" type="button" class="dot" :class="{ active: color === c }" :style="{ background: c }" :aria-label="`Kolor ${c}`" :aria-pressed="color === c" @click="color = c" />
        </div>
        <label class="check"><input v-model="usePin" type="checkbox" /> Zabezpiecz profil PIN-em</label>
        <label v-if="usePin" class="field">{{ target?.pin ? 'Nowy PIN (puste pole zostawia obecny)' : 'PIN (4 cyfry)' }}
          <input v-model="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" />
        </label>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <div class="actions">
          <button type="button" class="btn" @click="emit('close')">Anuluj</button>
          <button type="submit" class="btn primary">Zapisz</button>
        </div>
        <button v-if="canDelete" type="button" class="delete" @click="remove">
          {{ confirmDelete ? 'Na pewno? Znikną zapisane filmy i historia' : 'Usuń profil' }}
        </button>
      </form>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 10001; background: rgba(0,0,0,0.75); display: flex; overflow-y: auto; padding: 24px 16px; }
.card { margin: auto; width: 100%; max-width: 380px; display: flex; flex-direction: column; gap: 14px; padding: 24px; border: 1px solid var(--border-subtle); border-radius: 16px; background: var(--bg-card); color: var(--text-main); }
h2 { font-size: 20px; }
.preview { align-self: center; width: 88px; height: 88px; border-radius: 28px; display: flex; align-items: center; justify-content: center; color: #fff; font-family: var(--font-display); font-size: 36px; font-weight: 700; }
.field { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--text-muted); }
.field input { height: 42px; padding: 0 12px; border: 1px solid var(--border-focus); border-radius: var(--radius-md); background: var(--bg-main); color: var(--text-main); font: inherit; font-size: 14px; }
.colors { display: flex; justify-content: center; gap: 10px; }
.dot { width: 28px; height: 28px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; }
.dot.active { border-color: var(--text-main); }
.check { display: flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; }
.check input { width: 16px; height: 16px; accent-color: #a81414; }
.error { font-size: 13px; color: #ef4444; }
.actions { display: flex; gap: 8px; }
.btn { flex: 1; height: 42px; border: 1px solid var(--border-focus); border-radius: var(--radius-md); background: transparent; color: var(--text-main); font-size: 14px; font-weight: 600; cursor: pointer; }
.btn.primary { background: var(--accent-red); border-color: var(--accent-red); color: #fff; }
.delete { border: none; background: none; color: var(--text-muted); font-size: 13px; text-decoration: underline; cursor: pointer; }
</style>
