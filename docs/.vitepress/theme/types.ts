import type { NavGroup, TopNavLink } from '../sidebar';

export type { NavGroup, NavLink, TopNavLink } from '../sidebar';

/** `themeConfig` of the WorldCheck documentation theme. */
export interface ThemeConfig {
  nav: TopNavLink[];
  sidebar: NavGroup[];
  /** Repository home, for example `https://github.com/owner/repo`. */
  repo: string;
  /** Version of the packages these pages document. */
  version: string;
  /** Edit link with `:path` standing for the page's file under `docs/`. */
  editPattern: string;
}

/** One entry of the search index: a page, or one h2/h3 section of it. */
export interface SearchRecord {
  /** Page title. */
  title: string;
  /** Section heading; `null` for the page itself. */
  heading: string | null;
  /** Link, with `#anchor` for sections. */
  url: string;
  /** Sidebar group the page belongs to. */
  group: string;
  /** Section text, markup removed. */
  text: string;
}
