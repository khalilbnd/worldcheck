<script setup lang="ts">
import { computed } from 'vue';
import { useData, withBase } from 'vitepress';
import Icon from './Icon.vue';
import { useNav } from '../composables/nav';
import type { ThemeConfig } from '../types';

const { theme, page } = useData<ThemeConfig>();
const { current, prev, next } = useNav();

const groupLink = computed(() => current.value?.group.items[0]?.link);
// filePath is the source file before rewrites (adr/README.md, not adr/index.md).
const editUrl = computed(() => theme.value.editPattern.replace(':path', page.value.filePath));
const issueUrl = computed(
  () => `${theme.value.repo}/issues/new?title=${encodeURIComponent(`Docs: ${page.value.title}`)}`,
);
</script>

<template>
  <article class="article">
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <ol>
        <li><a :href="withBase('/guide/introduction')">Docs</a></li>
        <li v-if="current && groupLink">
          <Icon name="chevronRight" :size="12" />
          <a :href="withBase(groupLink)">{{ current.group.text }}</a>
        </li>
        <li>
          <Icon name="chevronRight" :size="12" />
          <span aria-current="page">{{ current?.text ?? page.title }}</span>
        </li>
      </ol>
    </nav>

    <Content class="prose" />

    <footer class="doc-meta">
      <a :href="editUrl" rel="noopener">
        <Icon name="edit" :size="15" />
        Edit this page on GitHub
      </a>
      <a :href="issueUrl" rel="noopener">
        <Icon name="alert" :size="15" />
        Report a problem with this page
      </a>
    </footer>

    <nav v-if="prev || next" class="pager" aria-label="Previous and next pages">
      <a v-if="prev" class="pager-link prev" :href="withBase(prev.link)" rel="prev">
        <span class="pager-dir"><Icon name="chevronLeft" :size="14" /> Previous</span>
        <span class="pager-label">{{ prev.text }}</span>
      </a>
      <span v-else />
      <a v-if="next" class="pager-link next" :href="withBase(next.link)" rel="next">
        <span class="pager-dir">Next <Icon name="chevronRight" :size="14" /></span>
        <span class="pager-label">{{ next.text }}</span>
      </a>
    </nav>
  </article>
</template>

<style scoped>
.article {
  max-width: var(--content-w);
  margin: 0 auto;
}
.breadcrumbs ol {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0 0 16px;
  padding: 0;
  list-style: none;
  font-size: 0.84rem;
  color: var(--text-3);
}
.breadcrumbs li {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.breadcrumbs a {
  color: var(--text-3);
  text-decoration: none;
}
.breadcrumbs a:hover {
  color: var(--text);
}
.breadcrumbs [aria-current] {
  color: var(--text-2);
}
.doc-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  margin-top: 56px;
  padding-top: 20px;
  border-top: 1px solid var(--border);
  font-size: 0.86rem;
}
.doc-meta a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-3);
  text-decoration: none;
}
.doc-meta a:hover {
  color: var(--text);
}
.pager {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin-top: 24px;
}
.pager-link {
  display: grid;
  gap: 4px;
  padding: 14px 18px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  color: var(--text);
  text-decoration: none;
  transition: border-color var(--fast) var(--ease);
}
.pager-link:hover {
  border-color: var(--accent);
  color: var(--text);
}
.next {
  text-align: right;
}
.pager-dir {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.8rem;
  color: var(--text-3);
}
.next .pager-dir {
  justify-content: flex-end;
}
.pager-label {
  font-weight: 500;
}
@media (max-width: 560px) {
  .pager {
    grid-template-columns: 1fr;
  }
  .pager > span:empty {
    display: none;
  }
}
</style>
