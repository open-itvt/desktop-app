<script setup lang="ts">
import { ChevronUpIcon, MagnifyingGlassIcon } from '@heroicons/vue/24/outline'
import { VOD_SORTS, type VodSort } from '@/composables/useVodFilters'

defineProps<{
  state: { open: boolean; query: string; sort: VodSort; onlySaved: boolean; onlyUnwatched: boolean }
  activeCount: number
  shown: number
  total: number
}>()
defineEmits<{ reset: [] }>()
</script>

<template>
  <div class="filter-wrap" :class="{ open: state.open }">
    <div class="filter-clip">
      <div class="filter-row" :inert="!state.open">
        <label class="search-field">
          <MagnifyingGlassIcon class="search-icon" />
          <input v-model="state.query" type="text" placeholder="Szukaj w tytułach" autocomplete="off" />
        </label>

        <div class="group" role="group" aria-label="Sortowanie">
          <button
            v-for="s in VOD_SORTS"
            :key="s.id"
            class="chip"
            :class="{ on: state.sort === s.id }"
            :aria-pressed="state.sort === s.id"
            @click="state.sort = s.id"
          >{{ s.label }}</button>
        </div>

        <div class="group" role="group" aria-label="Pokaż">
          <button class="chip" :class="{ on: state.onlySaved }" :aria-pressed="state.onlySaved" @click="state.onlySaved = !state.onlySaved">Zapisane</button>
          <button class="chip" :class="{ on: state.onlyUnwatched }" :aria-pressed="state.onlyUnwatched" @click="state.onlyUnwatched = !state.onlyUnwatched">Nieobejrzane</button>
        </div>

        <span class="count">{{ shown }} z {{ total }}</span>
        <button v-if="activeCount" class="clear" @click="$emit('reset')">Wyczyść</button>
        <button class="collapse" aria-label="Zwiń filtry" @click="state.open = false">
          <ChevronUpIcon class="collapse-icon" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.filter-wrap { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 0.22s ease; }
.filter-wrap.open { grid-template-rows: 1fr; margin-bottom: 16px; }
.filter-clip { overflow: hidden; min-height: 0; }
.filter-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; padding: 12px 14px; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--bg-card); }

.search-field { position: relative; flex: 1 1 200px; max-width: 280px; }
.search-field input { width: 100%; height: 36px; padding: 0 12px 0 34px; border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background: var(--bg-main); color: var(--text-main); font-family: var(--font-family); font-size: 13px; outline: none; }
.search-field input:focus { border-color: var(--border-focus); }
.search-field input::placeholder { color: var(--text-muted); }
.search-icon { position: absolute; left: 10px; top: 50%; width: 16px; height: 16px; transform: translateY(-50%) scaleX(-1); color: var(--text-muted); pointer-events: none; }

.group { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { height: 32px; padding: 0 12px; border: 1px solid var(--border-subtle); border-radius: 16px; background: transparent; color: var(--text-muted); font-family: var(--font-family); font-size: 13px; font-weight: 500; cursor: pointer; transition: background 0.15s, color 0.15s, border-color 0.15s; }
.chip:hover { color: var(--text-main); border-color: var(--text-muted); }
.chip.on { background: var(--accent-red-muted); border-color: var(--accent-red); color: var(--text-main); }

.count { margin-left: auto; font-size: 12px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.clear { padding: 4px 8px; border: none; background: none; color: var(--accent-red); font-family: var(--font-family); font-size: 13px; font-weight: 600; cursor: pointer; }
.clear:hover { text-decoration: underline; }
.collapse { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 1px solid var(--border-subtle); border-radius: 50%; background: transparent; color: var(--text-muted); cursor: pointer; }
.collapse:hover { color: var(--text-main); background: var(--bg-hover); }
.collapse-icon { width: 16px; height: 16px; }

@media (prefers-reduced-motion: reduce) { .filter-wrap { transition: none; } }
</style>
