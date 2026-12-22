<script setup lang="ts">
import { withBase } from 'vitepress';
import Icon from './Icon.vue';
import { searchOpen } from '../composables/ui';
</script>

<template>
  <main id="content" class="not-found" tabindex="-1">
    <p class="code">
      <span class="outcome outcome-not_applicable"><span class="outcome-mark" />404</span>
    </p>
    <h1>This page does not exist</h1>
    <p class="lede">
      The link may be out of date, or the page may have moved when the documentation was
      reorganized. Search for what you were looking for, or start from one of these pages.
    </p>
    <div class="actions">
      <button class="btn btn-primary" type="button" @click="searchOpen = true">
        <Icon name="search" :size="16" /> Search the docs
      </button>
      <a class="btn" :href="withBase('/')">Documentation home</a>
    </div>
    <ul class="links">
      <li><a :href="withBase('/guide/getting-started')">Quick start</a></li>
      <li><a :href="withBase('/guide/cli')">Command line</a></li>
      <li><a :href="withBase('/api/')">API reference</a></li>
      <li><a :href="withBase('/guide/troubleshooting')">Troubleshooting</a></li>
    </ul>
  </main>
</template>

<style scoped>
.not-found {
  max-width: 620px;
  min-height: calc(100vh - var(--header-h) - 280px);
  margin: 0 auto;
  padding: 96px 24px 120px;
}
.not-found:focus {
  outline: none;
}
.code {
  margin: 0 0 16px;
  color: var(--text-3);
}
h1 {
  margin: 0;
  font-size: clamp(1.8rem, 1.5rem + 1.2vw, 2.3rem);
  line-height: 1.15;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.lede {
  margin: 16px 0 28px;
  font-size: 1.05rem;
  color: var(--text-2);
  text-wrap: pretty;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  margin: 40px 0 0;
  padding: 24px 0 0;
  border-top: 1px solid var(--border);
  list-style: none;
  font-size: 0.92rem;
}
.links a {
  text-decoration: none;
}
</style>
