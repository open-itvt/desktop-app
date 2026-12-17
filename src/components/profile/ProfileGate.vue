<script setup lang="ts">
import { ref } from 'vue'
import { PlusIcon, PencilIcon, LockClosedIcon } from '@heroicons/vue/24/solid'
import ProfileEditor from './ProfileEditor.vue'
import PinPrompt from './PinPrompt.vue'
import { useProfile, MAX_PROFILES } from '@/composables/useProfile'
import type { Profile } from '@/composables/useProfile'

const { profiles, login } = useProfile()

const managing = ref(false)
const asking = ref<Profile | null>(null)
const editing = ref<{ target: Profile | null } | null>(null)

function proceed(p: Profile) {
  if (managing.value) editing.value = { target: p }
  else login(p.id)
}

function pick(p: Profile) {
  if (p.pin) asking.value = p
  else proceed(p)
}

function unlocked() {
  const p = asking.value!
  asking.value = null
  proceed(p)
}
</script>

<template>
  <main class="gate">
    <span class="logo">iTVT</span>
    <h1>{{ managing ? 'Zarządzaj profilami' : 'Kto ogląda?' }}</h1>
    <ul class="list">
      <li v-for="p in profiles" :key="p.id">
        <button class="tile" @click="pick(p)">
          <span class="face" :style="{ background: p.color }">
            {{ p.initial }}
            <span v-if="managing" class="veil"><PencilIcon class="veil-icon" /></span>
          </span>
          <span class="name">{{ p.nickname }}<LockClosedIcon v-if="p.pin" class="lock" aria-label="chroniony PIN-em" /></span>
        </button>
      </li>
      <li v-if="profiles.length < MAX_PROFILES">
        <button class="tile" @click="editing = { target: null }">
          <span class="face add"><PlusIcon class="add-icon" /></span>
          <span class="name">Dodaj profil</span>
        </button>
      </li>
    </ul>
    <button class="manage" @click="managing = !managing">{{ managing ? 'Gotowe' : 'Zarządzaj profilami' }}</button>

    <PinPrompt v-if="asking" :target="asking" @ok="unlocked" @close="asking = null" />
    <ProfileEditor v-if="editing" :target="editing.target" @close="editing = null" />
  </main>
</template>

<style scoped>
.gate { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 40px; overflow-y: auto; background: radial-gradient(ellipse at 50% 0%, #2a0a0a, #0f0f11 65%); color: #fff; }
.logo { position: absolute; top: 24px; left: 32px; font-size: 20px; font-weight: 700; }
h1 { font-family: var(--font-display); font-size: 36px; font-weight: 700; }
.list { list-style: none; display: flex; flex-wrap: wrap; justify-content: center; gap: 32px; }
.tile { display: flex; flex-direction: column; align-items: center; gap: 14px; width: 144px; border: none; background: none; color: #bcbcc4; cursor: pointer; }
.tile:focus-visible { outline: none; }
.face { position: relative; width: 144px; height: 144px; border-radius: 44px; overflow: hidden; display: flex; align-items: center; justify-content: center; color: #fff; font-family: var(--font-display); font-size: 56px; font-weight: 700; box-shadow: 0 0 0 0 #fff; transition: transform 0.15s, box-shadow 0.15s; }
.tile:hover .face, .tile:focus-visible .face { transform: scale(1.06); box-shadow: 0 0 0 3px #fff; }
.tile:hover, .tile:focus-visible { color: #fff; }
.face.add { background: #ffffff12; color: #bcbcc4; }
.add-icon { width: 48px; height: 48px; }
.veil { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.5); }
.veil-icon { width: 36px; height: 36px; }
.name { display: flex; align-items: center; gap: 6px; max-width: 100%; font-size: 16px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lock { width: 14px; height: 14px; flex-shrink: 0; }
.manage { height: 42px; padding: 0 24px; border: 1px solid #ffffff55; border-radius: 999px; background: none; color: #bcbcc4; font-size: 14px; font-weight: 600; cursor: pointer; }
.manage:hover { color: #fff; border-color: #fff; }
</style>
