import { computed, type ComputedRef } from 'vue';
import { useData, useRoute } from 'vitepress';
import type { NavGroup, NavLink, ThemeConfig } from '../types';

/** `/guide/cli.html#x` → `/guide/cli`, `/api/index` → `/api/`. */
export function normalizePath(path: string): string {
  const p = path
    .replace(/[?#].*$/, '')
    .replace(/\.html$/, '')
    .replace(/\/index$/, '/');
  return p === '' ? '/' : p;
}

export function isActiveLink(currentPath: string, link: string): boolean {
  return normalizePath(currentPath) === normalizePath(link);
}

export interface PageLink extends NavLink {
  group: NavGroup;
}

export interface NavState {
  path: ComputedRef<string>;
  sidebar: ComputedRef<NavGroup[]>;
  current: ComputedRef<PageLink | undefined>;
  prev: ComputedRef<PageLink | undefined>;
  next: ComputedRef<PageLink | undefined>;
}

/** Where the current page sits in the sidebar, and its neighbours. */
export function useNav(): NavState {
  const { theme } = useData<ThemeConfig>();
  const route = useRoute();
  const path = computed(() => normalizePath(route.path));
  const sidebar = computed(() => theme.value.sidebar);
  const flat = computed<PageLink[]>(() =>
    sidebar.value.flatMap((group) => group.items.map((item) => ({ ...item, group }))),
  );
  const index = computed(() =>
    flat.value.findIndex((item) => normalizePath(item.link) === path.value),
  );
  const current = computed(() => (index.value === -1 ? undefined : flat.value[index.value]));
  const prev = computed(() => (index.value > 0 ? flat.value[index.value - 1] : undefined));
  const next = computed(() => (index.value === -1 ? undefined : flat.value[index.value + 1]));
  return { path, sidebar, current, prev, next };
}
