<script setup lang="ts">
// The mark is two rows of a report: a pass mark (circle) and a fail mark
// (diamond), each with its line. Same shapes as the outcome marks on the site,
// and the same geometry as public/favicon.svg.
withDefaults(defineProps<{ size?: number; wordmark?: boolean }>(), {
  size: 26,
  wordmark: true,
});
</script>

<template>
  <span class="logo">
    <svg
      :width="size"
      :height="size"
      viewBox="0 0 32 32"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <circle cx="10.5" cy="11.5" r="3" fill="var(--on-accent)" />
      <rect x="16" y="10.25" width="10" height="2.5" rx="1.25" fill="var(--on-accent)" />
      <path d="M10.5 17.25 13.75 20.5 10.5 23.75 7.25 20.5z" fill="var(--on-accent)" />
      <rect x="16" y="19.25" width="7" height="2.5" rx="1.25" fill="var(--on-accent)" />
    </svg>
    <span v-if="wordmark" class="wordmark">WorldCheck</span>
  </span>
</template>

<style scoped>
.logo {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.wordmark {
  font-family: var(--font-sans);
  font-weight: 600;
  font-size: 1.02rem;
  letter-spacing: -0.012em;
  color: var(--text);
}
</style>
