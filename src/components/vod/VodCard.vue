<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { PlayIcon, BookmarkIcon, BookmarkSlashIcon, CalendarDaysIcon, EyeIcon } from '@heroicons/vue/24/outline'
import type { VodItem } from '@/types'
import { getBookmarks, toggleBookmark } from '@/composables/useBookmarks'
import { isExclusive, publicDate } from '@/composables/useExclusive'

const props = defineProps<{
  item: VodItem
  compact?: boolean
}>()

const router = useRouter()
const bookmarked = ref(getBookmarks().includes(props.item.id))

function onBookmark() {
  bookmarked.value = toggleBookmark(props.item.id)
}

function openPlayer() {
  router.push(`/watch/${encodeURIComponent(props.item.videoName)}/${encodeURIComponent(props.item.claimId)}`)
}
</script>

<template>
  <div class="vod-card">
    <div class="card-thumbnail" @click="openPlayer">
      <img
        v-if="item.thumbnailUrl"
        :src="item.thumbnailUrl"
        class="thumb-img"
        alt=""
        loading="lazy"
      />
      <div v-else class="thumb-placeholder">
        <span class="thumb-text">{{ item.title.charAt(0) }}</span>
      </div>
      <span v-if="isExclusive(item)" class="exclusive-tag" :title="`Publicznie od ${publicDate(item)}`">Exclusive</span>
    </div>
    <div class="card-body">
      <h3 class="card-title">{{ item.title }}</h3>
      <div class="card-meta">
        <span v-if="item.date" class="meta-item">
          <CalendarDaysIcon class="meta-icon" />
          {{ item.date }}
        </span>
        <span v-if="item.views" class="meta-item">
          <EyeIcon class="meta-icon" />
          {{ item.views }}
        </span>
      </div>
      <div class="card-actions" :class="{ compact }">
        <button class="action-btn primary" @click="openPlayer">
          <PlayIcon class="action-icon" />
          <span v-if="!compact">Odtwórz</span>
        </button>
        <button class="action-btn" :class="bookmarked ? 'saved' : 'secondary'" @click.stop="onBookmark">
          <BookmarkSlashIcon v-if="bookmarked" class="action-icon" />
          <BookmarkIcon v-else class="action-icon" />
          <span v-if="!compact">{{ bookmarked ? 'Zapisane' : 'Zapisz' }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.vod-card { flex: 0 0 240px; display: flex; flex-direction: column; padding: 12px; border-radius: var(--radius-md); background: var(--bg-card); overflow: hidden; transition: filter 0.2s; }

.vod-card:hover { filter: brightness(1.1); }

.card-thumbnail { position: relative; width: 100%; aspect-ratio: 16 / 9; overflow: hidden; border-radius: var(--radius-sm); background: #000; cursor: pointer; }

.exclusive-tag { position: absolute; top: 8px; left: 8px; padding: 3px 8px; border-radius: 6px; background: var(--accent-red); color: #fff; font-size: 11px; font-weight: 700; }

.thumb-img { width: 100%; height: 100%; object-fit: cover; }

.thumb-placeholder { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; background: #000; }

.thumb-text { font-size: 28px; font-weight: 700; color: var(--accent-red); opacity: 0.4; }

.card-body { flex: 1; padding-top: 10px; display: flex; flex-direction: column; gap: 6px; }

.card-title {
  font-size: 14px; font-weight: 700; color: var(--text-main);
  line-height: 1.3;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}

.card-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }

.meta-item { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--text-muted); }
.meta-icon { width: 13px; height: 13px; }

.card-actions { display: flex; gap: 8px; margin-top: auto; padding-top: 4px; }

.card-actions.compact { gap: 4px; margin-top: 4px; }

.action-btn { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 8px; border: 1px solid transparent; border-radius: var(--radius-md); font-size: 12px; font-weight: 600; cursor: pointer; transition: filter 0.2s, border-color 0.2s; }

.action-btn.primary { background: var(--accent-red); color: #fff; }
.action-btn.primary:hover { filter: brightness(0.85); }

.action-btn.secondary { background: transparent; border-color: var(--border-focus); color: var(--text-muted); }
.action-btn.secondary:hover { border-color: var(--text-muted); color: var(--text-main); }

.action-btn.saved { background: var(--accent-red-muted); border-color: var(--accent-red); color: var(--text-main); }
.action-btn.saved:hover { filter: brightness(1.1); }

.action-icon { width: 14px; height: 14px; flex-shrink: 0; }
</style>
