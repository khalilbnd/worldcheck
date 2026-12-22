<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useData, withBase } from 'vitepress';
import Icon from './Icon.vue';
import SiteLogo from './SiteLogo.vue';
import { menuOpen, searchOpen } from '../composables/ui';
import { useNav } from '../composables/nav';
import type { ThemeConfig } from '../types';

defineProps<{ showMenu: boolean }>();

const { theme, isDark } = useData<ThemeConfig>();
const { path } = useNav();

// Values that differ between server and browser are filled in after mount,
// so the server HTML and the first client render match exactly.
const mounted = ref(false);
const isMac = ref(false);
onMounted(() => {
  mounted.value = true;
  isMac.value = /Mac|iPhone|iPad/.test(navigator.userAgent);
});

const shortcut = computed(() => (isMac.value ? '⌘ K' : 'Ctrl K'));
const themeLabel = computed(() => {
  if (!mounted.value) return 'Switch color theme';
  return isDark.value ? 'Switch to light theme' : 'Switch to dark theme';
});

const navLinks = computed(() =>
  theme.value.nav.map((link) => ({
    ...link,
    active: new RegExp(link.activeMatch).test(path.value),
  })),
);

function toggleTheme(): void {
  isDark.value = !isDark.value;
}

function preloadSearch(): void {
  void import('../search.data');
}
</script>

<template>
  <header class="site-header">
    <div class="header-inner">
      <button
        v-if="showMenu"
        class="icon-btn menu-btn"
        type="button"
        aria-label="Open navigation"
        aria-controls="sidebar"
        :aria-expanded="menuOpen"
        @click="menuOpen = true"
      >
        <Icon name="menu" :size="20" />
      </button>

      <a :href="withBase('/')" class="brand" aria-label="WorldCheck documentation home">
        <SiteLogo />
      </a>
      <a
        class="version"
        :href="withBase('/project/changelog')"
        :title="`Version documented on this site: ${theme.version}. Open the changelog.`"
      >
        {{ theme.version }}
      </a>

      <nav class="top-nav" aria-label="Main">
        <a
          v-for="link in navLinks"
          :key="link.link"
          :href="withBase(link.link)"
          :aria-current="link.active ? 'true' : undefined"
        >
          {{ link.text }}
        </a>
      </nav>

      <div class="header-actions">
        <button
          class="search-trigger"
          type="button"
          aria-haspopup="dialog"
          aria-keyshortcuts="Control+K Meta+K"
          @click="searchOpen = true"
          @pointerenter="preloadSearch"
          @focus="preloadSearch"
        >
          <Icon name="search" :size="16" />
          <span class="search-trigger-text">Search docs</span>
          <kbd class="search-kbd" aria-hidden="true">{{ shortcut }}</kbd>
        </button>
        <a class="icon-btn" :href="theme.repo" rel="noopener" aria-label="WorldCheck on GitHub">
          <Icon name="github" :size="19" />
        </a>
        <button
          class="icon-btn theme-btn"
          type="button"
          :aria-label="themeLabel"
          @click="toggleTheme"
        >
          <Icon name="moon" class="icon-moon" />
          <Icon name="sun" class="icon-sun" />
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.site-header {
  position: sticky;
  top: 0;
  z-index: 40;
  height: var(--header-h);
  background: color-mix(in srgb, var(--bg) 90%, transparent);
  backdrop-filter: saturate(1.4) blur(10px);
  border-bottom: 1px solid var(--border);
}
.header-inner {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 100%;
  max-width: 1480px;
  margin: 0 auto;
  padding: 0 20px 0 24px;
}
.brand {
  flex-shrink: 0;
  text-decoration: none;
  border-radius: var(--radius-sm);
}
.version {
  flex-shrink: 0;
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 999px;
  font: 400 0.74rem var(--font-mono);
  color: var(--text-2);
  text-decoration: none;
  transition:
    border-color var(--fast) var(--ease),
    color var(--fast) var(--ease);
}
.version:hover {
  border-color: var(--border-strong);
  color: var(--text);
}
.top-nav {
  display: flex;
  align-self: stretch;
  gap: 4px;
  margin-left: 16px;
}
.top-nav a {
  display: flex;
  align-items: center;
  padding: 0 10px;
  color: var(--text-2);
  font-size: 0.92rem;
  font-weight: 500;
  text-decoration: none;
  box-shadow: inset 0 -2px 0 transparent;
  transition:
    color var(--fast) var(--ease),
    box-shadow var(--fast) var(--ease);
}
.top-nav a:hover {
  color: var(--text);
}
.top-nav a[aria-current='true'] {
  color: var(--text);
  box-shadow: inset 0 -2px 0 var(--accent);
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}
.search-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: 232px;
  height: 36px;
  margin-right: 8px;
  padding: 0 6px 0 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--bg-elev);
  color: var(--text-3);
  font: 400 0.9rem var(--font-sans);
  cursor: pointer;
  transition:
    border-color var(--fast) var(--ease),
    color var(--fast) var(--ease);
}
.search-trigger:hover {
  border-color: var(--border-strong);
  color: var(--text-2);
}
.search-trigger-text {
  flex: 1;
  text-align: left;
}
:root:not(.dark) .icon-sun,
:root.dark .icon-moon {
  display: none;
}
.menu-btn {
  display: none;
}

@media (max-width: 1120px) {
  .top-nav {
    display: none;
  }
}
@media (max-width: 920px) {
  .menu-btn {
    display: inline-grid;
    margin-left: -8px;
  }
  .header-inner {
    gap: 8px;
    padding: 0 12px 0 16px;
  }
}
@media (max-width: 640px) {
  .search-trigger {
    width: 36px;
    margin-right: 0;
    padding: 0;
    justify-content: center;
    border-color: transparent;
    background: transparent;
  }
  .search-trigger-text,
  .search-kbd {
    display: none;
  }
}
@media (max-width: 380px) {
  .version {
    display: none;
  }
}
</style>
