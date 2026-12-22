<script setup lang="ts">
// A thin bar under the header showing how far down the page the reader is.
// Shown only where the table of contents is hidden, which already shows position.
import { onBeforeUnmount, onMounted, ref } from 'vue';

const progress = ref(0);
let frame = 0;

function measure(): void {
  frame = 0;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  progress.value = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
}

function schedule(): void {
  if (frame === 0) frame = requestAnimationFrame(measure);
}

onMounted(() => {
  measure();
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', schedule);
  window.removeEventListener('resize', schedule);
  cancelAnimationFrame(frame);
});
</script>

<template>
  <div class="reading-progress" aria-hidden="true">
    <div class="bar" :style="{ transform: `scaleX(${progress})` }" />
  </div>
</template>

<style scoped>
.reading-progress {
  position: fixed;
  top: calc(var(--header-h) - 1px);
  left: 0;
  right: 0;
  z-index: 41;
  height: 2px;
  pointer-events: none;
}
.bar {
  height: 100%;
  background: var(--accent);
  transform-origin: 0 50%;
}
@media (min-width: 1241px) {
  .reading-progress {
    display: none;
  }
}
</style>
