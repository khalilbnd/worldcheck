<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { onContentUpdated } from 'vitepress';

interface Heading {
  id: string;
  text: string;
  level: 2 | 3;
}

const headings = ref<Heading[]>([]);
const active = ref('');
/** Line under the sticky header at which a heading counts as reached. */
const LINE = 96;

function collect(): void {
  headings.value = [...document.querySelectorAll<HTMLElement>('.prose :is(h2, h3)[id]')].map(
    (el) => ({
      id: el.id,
      // Heading text without the "#" permalink VitePress appends.
      text: [...el.childNodes]
        .filter((n) => !(n instanceof HTMLElement && n.classList.contains('header-anchor')))
        .map((n) => n.textContent ?? '')
        .join('')
        .replace(/\u200b/g, '')
        .trim(),
      level: el.tagName === 'H2' ? 2 : 3,
    }),
  );
  update();
}

function update(): void {
  const list = headings.value;
  if (list.length === 0) {
    active.value = '';
    return;
  }
  let id = '';
  for (const h of list) {
    const el = document.getElementById(h.id);
    if (el !== null && el.getBoundingClientRect().top - LINE <= 0) id = h.id;
    else break;
  }
  // At the very bottom, the last heading is the one being read.
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
    id = list[list.length - 1]?.id ?? id;
  }
  active.value = id;
}

let ticking = false;
function onScroll(): void {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    update();
    ticking = false;
  });
}

onContentUpdated(collect);
onMounted(() => {
  collect();
  window.addEventListener('scroll', onScroll, { passive: true });
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
});
</script>

<template>
  <div class="toc-column">
    <nav v-if="headings.length > 0" class="toc" aria-labelledby="toc-heading">
      <p id="toc-heading" class="toc-title">On this page</p>
      <ul>
        <li v-for="h in headings" :key="h.id" :class="`d${h.level}`">
          <a :href="`#${h.id}`" :aria-current="h.id === active ? 'true' : undefined">{{
            h.text
          }}</a>
        </li>
      </ul>
    </nav>
  </div>
</template>

<style scoped>
.toc {
  position: sticky;
  top: var(--header-h);
  max-height: calc(100vh - var(--header-h));
  overflow-y: auto;
  padding: 40px 24px 40px 8px;
  font-size: 0.84rem;
  scrollbar-width: thin;
}
.toc-title {
  margin: 0 0 12px;
  font-weight: 600;
  color: var(--text);
}
ul {
  list-style: none;
  margin: 0;
  padding: 0;
  border-left: 1px solid var(--border);
}
li a {
  display: block;
  margin-left: -1px;
  padding: 4px 0 4px 12px;
  border-left: 2px solid transparent;
  color: var(--text-3);
  line-height: 1.4;
  text-decoration: none;
  text-wrap: pretty;
  transition:
    color 0.12s var(--ease),
    border-color 0.12s var(--ease);
}
li.d3 a {
  padding-left: 24px;
}
li a:hover {
  color: var(--text);
}
li a[aria-current='true'] {
  color: var(--accent-text);
  border-left-color: var(--accent);
}
@media (max-width: 1240px) {
  .toc-column {
    display: none;
  }
}
</style>
