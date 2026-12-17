<script setup lang="ts">
import { useRoute } from 'vue-router'
import { TvIcon, FilmIcon, CalendarDaysIcon, UserIcon, Cog6ToothIcon } from '@heroicons/vue/24/outline'
import type { NavItem } from '@/types'

const route = useRoute()

const navItems: NavItem[] = [
  { label: 'Live TV', icon: 'tv', route: '/' },
  { label: 'VOD', icon: 'film', route: '/vod' },
  { label: 'Harmonogram', icon: 'calendar', route: '/schedule' },
  { label: 'Mój Profil', icon: 'user', route: '/profile' },
  { label: 'Ustawienia', icon: 'cog', route: '/settings' },
]

const iconMap: Record<string, any> = {
  tv: TvIcon,
  film: FilmIcon,
  calendar: CalendarDaysIcon,
  user: UserIcon,
  cog: Cog6ToothIcon,
}

function isActive(item: NavItem): boolean {
  if (item.route === '/') return route.path === '/'
  return route.path.startsWith(item.route)
}
</script>

<template>
  <nav class="sidebar">
    <div class="nav-list">
      <router-link
        v-for="item in navItems"
        :key="item.route"
        :to="item.route"
        class="nav-item"
        :class="{ active: isActive(item) }"
      >
        <component :is="iconMap[item.icon]" class="nav-icon" />
        <span class="nav-label">{{ item.label }}</span>
      </router-link>
    </div>
  </nav>
</template>

<style scoped>
.sidebar { display: flex; flex-direction: column; width: var(--sidebar-width); background: var(--bg-sidebar); padding: 8px 0; overflow-y: auto; }

.nav-list { display: flex; flex-direction: column; gap: 4px; padding: 0 6px; }

.nav-item { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 0 8px; border-radius: var(--radius-md); text-decoration: none; color: var(--text-muted); transition: background 0.2s, color 0.2s; cursor: pointer; }

.nav-item:hover { background: var(--bg-hover); color: var(--text-main); }

.nav-item.active { background: var(--bg-card); color: var(--text-main); }

.nav-icon {
  width: 22px;
  height: 22px;
}

.nav-label { font-size: 10px; font-weight: 500; text-align: center; line-height: 1.2; white-space: nowrap; }
.nav-item.active::before { content: ''; position: absolute; left: -6px; top: 12px; bottom: 12px; width: 3px; border-radius: 0 2px 2px 0; background: var(--accent-red); }
</style>
