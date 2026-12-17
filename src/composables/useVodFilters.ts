import { reactive, computed, ref, onMounted, onUnmounted, type Ref } from 'vue'
import { getBookmarks } from '@/composables/useBookmarks'
import { getWatchedVodIds } from '@/composables/useWatchHistory'
import type { VodItem } from '@/types'

export type VodSort = 'newest' | 'oldest' | 'watched' | 'title'

export const VOD_SORTS: { id: VodSort; label: string }[] = [
  { id: 'newest', label: 'Najnowsze' },
  { id: 'oldest', label: 'Najstarsze' },
  { id: 'watched', label: 'Ostatnio oglądane' },
  { id: 'title', label: 'Tytuł A–Z' },
]

export function useVodFilters(items: Ref<VodItem[]>) {
  const state = reactive({
    open: false,
    query: '',
    sort: 'newest' as VodSort,
    onlySaved: false,
    onlyUnwatched: false,
  })

  // Saved and watched lists live in localStorage, so re-read them when they may have changed
  const version = ref(0)
  const refresh = () => { version.value++ }
  onMounted(() => window.addEventListener('bookmark-changed', refresh))
  onUnmounted(() => window.removeEventListener('bookmark-changed', refresh))

  const activeCount = computed(() =>
    Number(!!state.query.trim()) + Number(state.sort !== 'newest') + Number(state.onlySaved) + Number(state.onlyUnwatched)
  )

  const result = computed(() => {
    void version.value
    const q = state.query.trim().toLowerCase()
    const saved = new Set(getBookmarks())
    const watched = getWatchedVodIds()
    const seen = new Set(watched)

    let list = items.value.filter(v =>
      (!q || v.title.toLowerCase().includes(q)) &&
      (!state.onlySaved || saved.has(v.id)) &&
      (!state.onlyUnwatched || !seen.has(v.id))
    )

    const byDate = (a: VodItem, b: VodItem) => b.releaseTime - a.releaseTime
    if (state.sort === 'oldest') list = list.sort((a, b) => a.releaseTime - b.releaseTime)
    else if (state.sort === 'title') list = list.sort((a, b) => a.title.localeCompare(b.title, 'pl'))
    else if (state.sort === 'watched') {
      // Most recently watched first, never watched ones after them by date
      const rank = (v: VodItem) => watched.lastIndexOf(v.id)
      list = list.sort((a, b) => (rank(b) - rank(a)) || byDate(a, b))
    } else list = list.sort(byDate)
    return list
  })

  function reset() {
    state.query = ''
    state.sort = 'newest'
    state.onlySaved = false
    state.onlyUnwatched = false
  }

  function toggle() {
    state.open = !state.open
    if (state.open) refresh()
  }

  return { state, activeCount, result, reset, toggle }
}
