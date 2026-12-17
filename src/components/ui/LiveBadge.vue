<template>
  <span class="live-badge">
    <span class="live-dot" />
    NA ŻYWO
  </span>
</template>

<style scoped>
.live-badge { display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; border-radius: 6px; background: var(--live-bg, var(--accent-red)); color: #fff; font-size: 12px; font-weight: 700; letter-spacing: 0.06em; }

.live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #fff;
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}
</style>
