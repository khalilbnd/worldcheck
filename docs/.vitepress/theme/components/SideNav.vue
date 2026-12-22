<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import Icon from './Icon.vue';
import { isActiveLink, useNav } from '../composables/nav';
import { menuOpen } from '../composables/ui';
import type { NavGroup } from '../types';

const STORAGE_KEY = 'worldcheck-docs:sidebar-collapsed';
const { sidebar, path, current } = useNav();

/** Groups the reader folded or unfolded this session, by group title. */
const folded = ref<Record<string, boolean>>({});

const groupId = (group: NavGroup): string =>
  `nav-${group.text.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

function isFolded(group: NavGroup): boolean {
  return folded.value[group.text] ?? group.collapsed === true;
}

function toggle(group: NavGroup): void {
  folded.value = { ...folded.value, [group.text]: !isFolded(group) };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(folded.value));
  } catch {
    // Storage can be unavailable (private mode); folding still works.
  }
}

/** The group holding the current page is always open when the page loads. */
function openCurrentGroup(): void {
  const group = current.value?.group;
  if (group !== undefined && isFolded(group)) {
    folded.value = { ...folded.value, [group.text]: false };
  }
}

const nav = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);

function close(): void {
  if (!menuOpen.value) return;
  menuOpen.value = false;
  document.querySelector<HTMLButtonElement>('.menu-btn')?.focus();
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && menuOpen.value) close();
}

const wide = typeof window === 'undefined' ? null : window.matchMedia('(min-width: 921px)');
function onWide(event: MediaQueryListEvent): void {
  if (event.matches) menuOpen.value = false;
}

onMounted(() => {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}');
    if (saved !== null && typeof saved === 'object') {
      folded.value = saved as Record<string, boolean>;
    }
  } catch {
    folded.value = {};
  }
  openCurrentGroup();
  document.addEventListener('keydown', onKeydown);
  wide?.addEventListener('change', onWide);

  // Keep the active link in view inside the scrolling sidebar, without moving the page.
  void nextTick(() => {
    const el = nav.value;
    const active = el?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (el === null || active === null || active === undefined) return;
    const top = active.getBoundingClientRect().top - el.getBoundingClientRect().top;
    if (top > el.clientHeight * 0.7) el.scrollTop = top - el.clientHeight / 2;
  });
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  wide?.removeEventListener('change', onWide);
  document.body.style.overflow = '';
});

watch(path, () => {
  menuOpen.value = false;
  openCurrentGroup();
});

watch(menuOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : '';
  if (open) void nextTick(() => closeButton.value?.focus());
});
</script>

<template>
  <div class="sidebar-column">
    <div v-if="menuOpen" class="sidebar-backdrop" aria-hidden="true" @click="close" />
    <nav
      id="sidebar"
      ref="nav"
      class="sidebar"
      :class="{ 'is-open': menuOpen }"
      aria-label="Documentation"
    >
      <div class="sidebar-mobile-head">
        <span>Documentation</span>
        <button
          ref="closeButton"
          class="icon-btn"
          type="button"
          aria-label="Close navigation"
          @click="close"
        >
          <Icon name="close" :size="20" />
        </button>
      </div>
      <div v-for="group in sidebar" :key="group.text" class="group">
        <button
          class="group-toggle"
          type="button"
          :aria-expanded="!isFolded(group)"
          :aria-controls="groupId(group)"
          @click="toggle(group)"
        >
          <span>{{ group.text }}</span>
          <Icon name="chevronDown" :size="14" class="chev" />
        </button>
        <ul v-show="!isFolded(group)" :id="groupId(group)">
          <li v-for="item in group.items" :key="item.link">
            <a
              :href="withBase(item.link)"
              :aria-current="isActiveLink(path, item.link) ? 'page' : undefined"
            >
              {{ item.text }}
            </a>
          </li>
        </ul>
      </div>
    </nav>
  </div>
</template>

<style scoped>
.sidebar {
  position: sticky;
  top: var(--header-h);
  height: calc(100vh - var(--header-h));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 28px 16px 48px 24px;
  border-right: 1px solid var(--border);
  scrollbar-width: thin;
}
.sidebar-mobile-head {
  display: none;
}
.group + .group {
  margin-top: 20px;
}
.group-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text);
  font-size: 0.84rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--fast) var(--ease);
}
.group-toggle:hover {
  background: var(--bg-hover);
}
.chev {
  color: var(--text-3);
  transition: transform var(--fast) var(--ease);
}
.group-toggle[aria-expanded='false'] .chev {
  transform: rotate(-90deg);
}
ul {
  list-style: none;
  margin: 4px 0 0 8px;
  padding: 0;
  border-left: 1px solid var(--border);
}
li + li {
  margin-top: 2px;
}
li a {
  display: block;
  margin-left: -1px;
  padding: 6px 10px 6px 14px;
  border-left: 2px solid transparent;
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  color: var(--text-2);
  font-size: 0.9rem;
  line-height: 1.4;
  text-decoration: none;
  transition:
    color var(--fast) var(--ease),
    border-color var(--fast) var(--ease),
    background-color var(--fast) var(--ease);
}
li a:hover {
  color: var(--text);
  border-left-color: var(--border-strong);
}
li a[aria-current='page'] {
  color: var(--accent-text);
  font-weight: 500;
  border-left-color: var(--accent);
  background: var(--accent-soft);
}

@media (max-width: 920px) {
  .sidebar {
    position: fixed;
    z-index: 60;
    top: 0;
    left: 0;
    width: min(320px, 86vw);
    height: 100dvh;
    padding: 0 16px 40px 20px;
    border-right: 0;
    background: var(--bg);
    box-shadow: var(--shadow-lg);
    transform: translateX(-104%);
    visibility: hidden;
    transition:
      transform 0.22s var(--ease),
      visibility 0s linear 0.22s;
  }
  .sidebar.is-open {
    transform: none;
    visibility: visible;
    transition: transform 0.22s var(--ease);
  }
  .sidebar-mobile-head {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: var(--header-h);
    margin-bottom: 16px;
    background: var(--bg);
    border-bottom: 1px solid var(--border);
    font-weight: 600;
  }
  .sidebar-backdrop {
    position: fixed;
    inset: 0;
    z-index: 55;
    background: rgb(10 12 14 / 0.45);
  }
  li a {
    padding-top: 8px;
    padding-bottom: 8px;
  }
}
</style>
