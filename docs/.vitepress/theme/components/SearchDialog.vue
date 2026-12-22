<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter, withBase } from 'vitepress';
import Icon from './Icon.vue';
import { searchOpen } from '../composables/ui';
import type { SearchRecord } from '../types';

interface Segment {
  text: string;
  match: boolean;
}

interface Result {
  record: SearchRecord;
  path: Segment[];
  heading: Segment[];
  snippet: Segment[];
}

const SUGGESTIONS = [
  'Engine',
  'unknown',
  '--include-draft',
  'packPins',
  'facts',
  'exit codes',
  'formatReportHtml',
];
const MAX_RESULTS = 12;

const router = useRouter();
const dialog = ref<HTMLDialogElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const list = ref<HTMLUListElement | null>(null);
const query = ref('');
const active = ref(0);
const index = shallowRef<SearchRecord[] | null>(null);
const loadState = ref<'idle' | 'loading' | 'ready' | 'error'>('idle');
let opener: HTMLElement | null = null;

function load(): void {
  if (loadState.value === 'loading' || loadState.value === 'ready') return;
  loadState.value = 'loading';
  import('../search.data').then(
    (mod) => {
      index.value = mod.data;
      loadState.value = 'ready';
    },
    () => {
      loadState.value = 'error';
    },
  );
}

const terms = computed(() =>
  query.value
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t !== ''),
);

function score(r: SearchRecord, words: string[]): number {
  const title = r.title.toLowerCase();
  const heading = (r.heading ?? '').toLowerCase();
  const text = r.text.toLowerCase();
  let total = 0;
  for (const w of words) {
    let s = 0;
    if (heading === w || (r.heading === null && title === w)) s += 30;
    if (heading.includes(w)) s += 14;
    if (title.includes(w)) s += r.heading === null ? 16 : 5;
    if (text.includes(w)) s += 2;
    // Every word has to match somewhere.
    if (s === 0) return 0;
    total += s;
  }
  return total;
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function highlight(text: string, words: string[]): Segment[] {
  if (words.length === 0) return [{ text, match: false }];
  const re = new RegExp(`(${words.map(escapeRe).join('|')})`, 'gi');
  return text
    .split(re)
    .filter((part) => part !== '')
    .map((part) => ({ text: part, match: words.includes(part.toLowerCase()) }));
}

function snippet(text: string, words: string[]): string {
  const lower = text.toLowerCase();
  let at = -1;
  for (const w of words) {
    const i = lower.indexOf(w);
    if (i !== -1 && (at === -1 || i < at)) at = i;
  }
  if (at === -1) return text.slice(0, 150);
  const start = Math.max(0, at - 50);
  return `${start > 0 ? '…' : ''}${text.slice(start, start + 160)}${start + 160 < text.length ? '…' : ''}`;
}

const results = computed<Result[]>(() => {
  const words = terms.value;
  if (index.value === null || words.length === 0) return [];
  return index.value
    .map((record) => ({ record, s: score(record, words) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, MAX_RESULTS)
    .map(({ record }) => ({
      record,
      path: highlight(`${record.group} › ${record.title}`, words),
      heading: highlight(record.heading ?? record.title, words),
      snippet: highlight(snippet(record.text, words), words),
    }));
});

const status = computed(() => {
  if (terms.value.length === 0) return '';
  if (loadState.value === 'error')
    return 'Search could not be loaded. Reload the page and try again.';
  if (loadState.value !== 'ready') return 'Loading the search index…';
  const n = results.value.length;
  return n === 0 ? '' : `${n} result${n === 1 ? '' : 's'}`;
});

watch(results, () => {
  active.value = 0;
});

function optionId(i: number): string {
  return `search-option-${i}`;
}

function move(delta: number): void {
  const n = results.value.length;
  if (n === 0) return;
  active.value = (active.value + delta + n) % n;
  void nextTick(() => {
    list.value?.querySelector(`#${optionId(active.value)}`)?.scrollIntoView({ block: 'nearest' });
  });
}

function go(record: SearchRecord): void {
  searchOpen.value = false;
  void router.go(withBase(record.url));
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    move(1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    move(-1);
  } else if (event.key === 'Enter') {
    const r = results.value[active.value];
    if (r !== undefined) {
      event.preventDefault();
      go(r.record);
    }
  } else if (event.key === 'Escape') {
    // A search input would spend the first Escape on clearing its text; one
    // press closes the dialog.
    event.preventDefault();
    searchOpen.value = false;
  }
}

function suggest(text: string): void {
  query.value = text;
  input.value?.focus();
}

function onDialogClick(event: MouseEvent): void {
  // A click on the dialog element itself is a click on the backdrop.
  if (event.target === dialog.value) searchOpen.value = false;
}

watch(searchOpen, (open) => {
  const el = dialog.value;
  if (el === null) return;
  if (open && !el.open) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    load();
    el.showModal();
    void nextTick(() => input.value?.select());
  } else if (!open && el.open) {
    el.close();
  }
});

function onClose(): void {
  searchOpen.value = false;
  opener?.focus();
}

function onGlobalKeydown(event: KeyboardEvent): void {
  const target = event.target;
  const typing =
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
  if ((event.key === 'k' || event.key === 'K') && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    searchOpen.value = !searchOpen.value;
  } else if (event.key === '/' && !typing && !searchOpen.value) {
    event.preventDefault();
    searchOpen.value = true;
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown);
});
</script>

<template>
  <dialog
    ref="dialog"
    class="search-dialog"
    aria-label="Search the documentation"
    @close="onClose"
    @click="onDialogClick"
  >
    <div class="search-box">
      <div class="search-input-row">
        <Icon name="search" :size="18" />
        <input
          ref="input"
          v-model="query"
          type="search"
          placeholder="Search guides, API, rules and options"
          autocomplete="off"
          spellcheck="false"
          role="combobox"
          aria-label="Search the documentation"
          aria-autocomplete="list"
          aria-controls="search-results"
          :aria-expanded="results.length > 0"
          :aria-activedescendant="results.length > 0 ? optionId(active) : undefined"
          @keydown="onKeydown"
        />
        <button class="esc" type="button" aria-label="Close search" @click="searchOpen = false">
          <kbd>Esc</kbd>
        </button>
      </div>

      <ul
        v-show="results.length > 0"
        id="search-results"
        ref="list"
        class="results"
        role="listbox"
        aria-label="Search results"
      >
        <li
          v-for="(r, i) in results"
          :id="optionId(i)"
          :key="r.record.url"
          role="option"
          :aria-selected="i === active"
          @mousemove="active = i"
          @click="go(r.record)"
        >
          <a :href="withBase(r.record.url)" tabindex="-1" @click.prevent>
            <span class="r-path">
              <template v-for="(s, k) in r.path" :key="k"
                ><mark v-if="s.match">{{ s.text }}</mark
                ><template v-else>{{ s.text }}</template></template
              >
            </span>
            <span class="r-title">
              <Icon :name="r.record.heading === null ? 'file' : 'hash'" :size="14" />
              <span
                ><template v-for="(s, k) in r.heading" :key="k"
                  ><mark v-if="s.match">{{ s.text }}</mark
                  ><template v-else>{{ s.text }}</template></template
                ></span
              >
            </span>
            <span v-if="r.record.text" class="r-text">
              <template v-for="(s, k) in r.snippet" :key="k"
                ><mark v-if="s.match">{{ s.text }}</mark
                ><template v-else>{{ s.text }}</template></template
              >
            </span>
          </a>
        </li>
      </ul>

      <div class="search-state">
        <p v-if="terms.length === 0" class="suggestions">
          <span class="state-label">Try</span>
          <button
            v-for="s in SUGGESTIONS"
            :key="s"
            type="button"
            class="suggest"
            @click="suggest(s)"
          >
            {{ s }}
          </button>
        </p>
        <div v-else-if="loadState === 'ready' && results.length === 0" class="empty">
          <p class="empty-title">No results for “{{ query.trim() }}”</p>
          <p>
            Check the spelling, try a shorter word, or browse the
            <a :href="withBase('/api/')" @click="searchOpen = false">API reference</a>.
          </p>
        </div>
        <p role="status" aria-live="polite" class="status">{{ status }}</p>
      </div>

      <div class="search-foot" aria-hidden="true">
        <span><kbd>↑</kbd> <kbd>↓</kbd> to move</span>
        <span><kbd>Enter</kbd> to open</span>
        <span><kbd>Esc</kbd> to close</span>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.search-dialog {
  width: min(640px, calc(100vw - 24px));
  max-width: none;
  max-height: min(580px, calc(100dvh - 120px));
  margin: 80px auto auto;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-elev);
  color: var(--text);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}
.search-dialog[open] {
  display: flex;
  animation: enter 0.14s var(--ease);
}
.search-dialog::backdrop {
  background: rgb(10 12 14 / 0.45);
}
@keyframes enter {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
}
.search-box {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-height: 0;
}
.search-input-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 12px 0 16px;
  border-bottom: 1px solid var(--border);
  color: var(--text-3);
}
input {
  flex: 1;
  min-width: 0;
  height: 56px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font: 400 1.04rem var(--font-sans);
}
input::placeholder {
  color: var(--text-3);
}
input::-webkit-search-cancel-button {
  display: none;
}
.esc {
  padding: 4px;
  border: 0;
  background: none;
  cursor: pointer;
}
.results {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 6px;
  overflow-y: auto;
  list-style: none;
}
.results li {
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.results li[aria-selected='true'] {
  background: var(--accent-soft);
}
.results a {
  display: grid;
  gap: 2px;
  padding: 10px 12px;
  color: var(--text);
  text-decoration: none;
}
.r-path {
  font-size: 0.75rem;
  color: var(--text-3);
}
.r-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
  font-size: 0.95rem;
}
.r-title .icon {
  color: var(--text-3);
}
.r-text {
  display: -webkit-box;
  overflow: hidden;
  font-size: 0.84rem;
  color: var(--text-2);
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
mark {
  padding: 0 1px;
  border-radius: 2px;
  background: var(--mark);
  color: inherit;
}
.search-state {
  padding: 0 18px;
}
.suggestions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 16px 0 4px;
}
.state-label {
  margin-right: 4px;
  font-size: 0.84rem;
  color: var(--text-3);
}
.suggest {
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 13px;
  background: var(--bg-subtle);
  color: var(--text-2);
  font: 400 0.8rem var(--font-mono);
  cursor: pointer;
  transition:
    border-color var(--fast) var(--ease),
    color var(--fast) var(--ease);
}
.suggest:hover {
  border-color: var(--accent);
  color: var(--text);
}
.empty {
  padding: 20px 0 4px;
  font-size: 0.9rem;
  color: var(--text-2);
}
.empty p {
  margin: 0;
}
.empty-title {
  margin-bottom: 4px !important;
  font-weight: 500;
  color: var(--text);
  overflow-wrap: anywhere;
}
.status {
  margin: 0;
  padding: 10px 0 12px;
  font-size: 0.8rem;
  color: var(--text-3);
}
.status:empty {
  padding: 6px 0;
}
.search-foot {
  display: flex;
  gap: 18px;
  padding: 10px 16px;
  border-top: 1px solid var(--border);
  background: var(--bg-subtle);
  font-size: 0.75rem;
  color: var(--text-3);
}
@media (max-width: 640px) {
  .search-dialog {
    margin-top: 12px;
    max-height: calc(100dvh - 24px);
  }
  .search-foot {
    display: none;
  }
}
</style>
