<script setup lang="ts">
import { ref, onMounted } from 'vue'
import SectionHeader from '@/components/ui/SectionHeader.vue'
import VodCard from '@/components/vod/VodCard.vue'
import ApiErrorBanner from '@/components/ui/ApiErrorBanner.vue'
import VodFilterButton from '@/components/vod/VodFilterButton.vue'
import VodFilterBar from '@/components/vod/VodFilterBar.vue'
import { fetchVod, useApiError } from '@/composables/useEpgApi'
import { useVodFilters } from '@/composables/useVodFilters'
import type { VodItem } from '@/types'

const allItems = ref<VodItem[]>([])
const loading = ref(true)
const { apiError, hideError } = useApiError()
const { state, activeCount, result: items, reset, toggle } = useVodFilters(allItems)

onMounted(async () => {
  allItems.value = await fetchVod()
  loading.value = false
})
</script>

<template>
  <div class="vod-library">
    <ApiErrorBanner :visible="apiError" @close="hideError" />

    <SectionHeader title="Biblioteka VOD">
      <template #actions>
        <VodFilterButton :open="state.open" :count="activeCount" @toggle="toggle" />
      </template>
    </SectionHeader>

    <VodFilterBar :state="state" :active-count="activeCount" :shown="items.length" :total="allItems.length" @reset="reset" />

    <div v-if="loading" class="loading-state"><span class="loading-text">Ładowanie biblioteki VOD...</span></div>
    <div v-else-if="items.length === 0" class="loading-state"><span class="loading-text">Brak wyników</span></div>
    <div v-else class="vod-grid">
      <VodCard v-for="item in items" :key="item.id" :item="item" />
    </div>
  </div>
</template>

<style scoped>
.vod-library { padding: 24px 32px; display: flex; flex-direction: column; gap: 8px; }
.vod-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; }
.loading-state { display: flex; align-items: center; justify-content: center; padding: 48px; }
.loading-text { font-size: 14px; color: var(--text-muted); }
</style>
