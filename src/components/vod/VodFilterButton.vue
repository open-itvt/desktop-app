<script setup lang="ts">
import { ChevronDownIcon } from '@heroicons/vue/24/outline'

defineProps<{ open: boolean; count: number }>()
defineEmits<{ toggle: [] }>()
</script>

<template>
  <button class="filter-btn" :class="{ open }" :aria-expanded="open" @click="$emit('toggle')">
    Filtry
    <span v-if="count" class="filter-count">{{ count }}</span>
    <ChevronDownIcon class="chev" />
  </button>
</template>

<style scoped>
.filter-btn { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border: 1px solid var(--border-focus); border-radius: var(--radius-md); background: transparent; color: var(--text-muted); font-size: 13px; font-weight: 600; cursor: pointer; transition: color 0.2s, border-color 0.2s; }
.filter-btn:hover, .filter-btn.open { color: var(--text-main); border-color: var(--text-muted); }
.filter-count { min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--accent-red); color: #fff; font-size: 11px; line-height: 18px; text-align: center; }
.chev { width: 14px; height: 14px; transition: transform 0.2s; }
.filter-btn.open .chev { transform: rotate(180deg); }
@media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
</style>
