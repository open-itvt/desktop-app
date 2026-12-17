import { userKey } from '@/composables/useProfile'

const KEY = 'ivod_bookmarks'

export function getBookmarks(): number[] {
  try { return JSON.parse(localStorage.getItem(userKey(KEY)) || '[]') } catch { return [] }
}

/** Returns whether the video is saved after the change */
export function toggleBookmark(id: number): boolean {
  const ids = getBookmarks()
  const saved = !ids.includes(id)
  localStorage.setItem(userKey(KEY), JSON.stringify(saved ? [...ids, id] : ids.filter(x => x !== id)))
  window.dispatchEvent(new CustomEvent('bookmark-changed'))
  return saved
}
