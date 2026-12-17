<script setup lang="ts">
import { ref, onMounted } from 'vue'
import SectionHeader from '@/components/ui/SectionHeader.vue'
import VodCard from '@/components/vod/VodCard.vue'
import VodFilterButton from '@/components/vod/VodFilterButton.vue'
import VodFilterBar from '@/components/vod/VodFilterBar.vue'
import ApiErrorBanner from '@/components/ui/ApiErrorBanner.vue'
import { fetchVod, useApiError } from '@/composables/useEpgApi'
import { useVodFilters } from '@/composables/useVodFilters'
import type { VodItem } from '@/types'

const items = ref<VodItem[]>([])
const { apiError, hideError } = useApiError()
const { state, activeCount, result, reset, toggle } = useVodFilters(items)

onMounted(async () => {
  items.value = await fetchVod()
})
</script>

<template>
  <section class="vod-carousel">
    <ApiErrorBanner :visible="apiError" @close="hideError" />

    <SectionHeader title="Nowe i polecane w VOD">
      <template #actions>
        <VodFilterButton :open="state.open" :count="activeCount" @toggle="toggle" />
        <button class="btn" @click="$router.push('/vod')">Więcej</button>
      </template>
    </SectionHeader>

    <VodFilterBar :state="state" :active-count="activeCount" :shown="result.length" :total="items.length" @reset="reset" />

    <div v-if="items.length && !result.length" class="no-match">
      Żaden film nie pasuje do filtrów. <button class="link" @click="reset">Wyczyść filtry</button>
    </div>
    <div v-else class="carousel-track">
      <VodCard v-for="item in result" :key="item.id" :item="item" />
    </div>
  </section>
</template>

<style scoped>
.vod-carousel { padding: 24px 0; }
.carousel-track { display: flex; gap: 16px; overflow-x: auto; padding-bottom: 8px; scroll-behavior: smooth; scrollbar-width: thin; }
.carousel-track::-webkit-scrollbar { height: 4px; }
.btn { padding: 8px 14px; border: 1px solid var(--border-focus); border-radius: var(--radius-md); background: transparent; color: var(--text-muted); font-size: 13px; font-weight: 600; cursor: pointer; transition: color 0.2s, border-color 0.2s; }
.btn:hover { color: var(--text-main); border-color: var(--text-muted); }
.no-match { padding: 32px 0; text-align: center; font-size: 14px; color: var(--text-muted); }
.link { border: none; background: none; color: var(--accent-red); font: inherit; font-weight: 600; cursor: pointer; }
.link:hover { text-decoration: underline; }
</style>
