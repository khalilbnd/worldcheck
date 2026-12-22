import { readFileSync } from 'node:fs';
import { defineConfigWithTheme, type HeadConfig } from 'vitepress';
import { sidebar, topNav } from './sidebar';
import type { ThemeConfig } from './theme/types';

// Links that leave the docs folder (examples, pack READMEs, source) point at
// the repository instead, so they work on the site and on GitHub alike.
const REPO = 'https://github.com/khalilbnd/worldcheck';
const OUTSIDE_DOCS = /^(?:\.\.\/)+(examples|packages)\//;

// Canonical origin, for canonical links, og:url and the sitemap. Set SITE_URL
// in the deploy environment; without it those tags are left out rather than
// pointing at a guessed domain.
const SITE_URL = process.env['SITE_URL']?.replace(/\/+$/, '');

// The version documented here is the version of the packages in this checkout.
const VERSION = (
  JSON.parse(
    readFileSync(new URL('../../packages/core/package.json', import.meta.url), 'utf8'),
  ) as { version: string }
).version;

const DESCRIPTION =
  'Explainable, reproducible checks of data against quality, privacy, integrity and jurisdiction rules.';

const escapeHtml = (s: string): string =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

/** `guide/cli.md` → `/guide/cli`, `api/index.md` → `/api/`. */
function pageUrl(relativePath: string): string {
  const path = relativePath.replace(/(^|\/)(index|README)\.md$/, '$1').replace(/\.md$/, '');
  return `/${path}`;
}

const absolute = (path: string): string => (SITE_URL === undefined ? path : SITE_URL + path);

export default defineConfigWithTheme<ThemeConfig>({
  title: 'WorldCheck',
  description: DESCRIPTION,
  lang: 'en',
  cleanUrls: true,
  outDir: 'dist',
  // launch/ holds drafts (release notes, launch post) kept with the source, not published on the site.
  srcExclude: ['dist/**', '**/node_modules/**', 'launch/**'],
  rewrites: { 'adr/README.md': 'adr/index.md' },
  // No analytics and no third-party requests: fonts are bundled with the site.
  head: [
    ['meta', { name: 'referrer', content: 'no-referrer' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['meta', { name: 'theme-color', content: '#f9f9f7', media: '(prefers-color-scheme: light)' }],
    ['meta', { name: 'theme-color', content: '#0f1114', media: '(prefers-color-scheme: dark)' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'WorldCheck' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
  ],
  transformHead({ pageData, title, description }) {
    const head: HeadConfig[] = [
      ['meta', { property: 'og:title', content: title }],
      ['meta', { property: 'og:description', content: description }],
      ['meta', { property: 'og:image', content: absolute('/og-image.png') }],
      ['meta', { property: 'og:image:width', content: '1200' }],
      ['meta', { property: 'og:image:height', content: '630' }],
    ];
    if (SITE_URL !== undefined) {
      const url = SITE_URL + pageUrl(pageData.relativePath);
      head.push(
        ['link', { rel: 'canonical', href: url }],
        ['meta', { property: 'og:url', content: url }],
      );
    }
    return head;
  },
  ...(SITE_URL === undefined ? {} : { sitemap: { hostname: SITE_URL } }),
  ignoreDeadLinks: [OUTSIDE_DOCS],
  markdown: {
    theme: { light: 'github-light', dark: 'github-dark-dimmed' },
    container: {
      infoLabel: 'Note',
      tipLabel: 'Tip',
      warningLabel: 'Warning',
      dangerLabel: 'Danger',
      detailsLabel: 'Details',
    },
    config(md) {
      const renderLink =
        md.renderer.rules['link_open'] ??
        ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
      md.renderer.rules['link_open'] = (tokens, idx, options, env, self) => {
        const token = tokens[idx];
        const href = token?.attrGet('href');
        if (token !== undefined && href !== null && href !== undefined && OUTSIDE_DOCS.test(href)) {
          const path = href.replace(/^(?:\.\.\/)+/, '');
          const kind = path.endsWith('/') || !/\.[a-z]+(#.*)?$/i.test(path) ? 'tree' : 'blob';
          token.attrSet('href', `${REPO}/${kind}/main/${path}`);
        }
        return renderLink(tokens, idx, options, env, self);
      };

      // ```csv [customers.csv]: show the file name in a title bar above the code.
      const renderFence = md.renderer.rules.fence;
      if (renderFence !== undefined) {
        md.renderer.rules.fence = (tokens, idx, options, env, self) => {
          const html = renderFence(tokens, idx, options, env, self);
          const title = /\[([^\]]+)\]/.exec(tokens[idx]?.info ?? '')?.[1];
          if (title === undefined) return html;
          return html.replace(
            /^<div class="language-/,
            `<div data-title="${escapeHtml(title)}" class="language-`,
          );
        };
      }
    },
  },
  themeConfig: {
    nav: topNav,
    sidebar,
    repo: REPO,
    version: VERSION,
    editPattern: `${REPO}/edit/main/docs/:path`,
  },
});
