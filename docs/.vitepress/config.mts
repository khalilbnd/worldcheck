import { defineConfig } from 'vitepress';

// Links that leave the docs folder (examples, pack READMEs, source) point at
// the repository instead, so they work on the site and on GitHub alike.
const REPO = 'https://github.com/khalilbnd/worldcheck';
const OUTSIDE_DOCS = /^(?:\.\.\/)+(examples|packages)\//;

export default defineConfig({
  title: 'WorldCheck',
  description:
    'Explainable, reproducible checks of data against quality, privacy, integrity and jurisdiction rules.',
  lang: 'en',
  cleanUrls: true,
  outDir: 'dist',
  // launch/ holds drafts (release notes, launch post) kept with the source, not published on the site.
  srcExclude: ['dist/**', '**/node_modules/**', 'launch/**'],
  rewrites: { 'adr/README.md': 'adr/index.md' },
  // No analytics, fonts or other third-party requests.
  head: [['meta', { name: 'referrer', content: 'no-referrer' }]],
  ignoreDeadLinks: [OUTSIDE_DOCS],
  markdown: {
    config(md) {
      const render =
        md.renderer.rules.link_open ??
        ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
      md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
        const token = tokens[idx];
        const href = token?.attrGet('href');
        if (token !== undefined && href !== null && href !== undefined && OUTSIDE_DOCS.test(href)) {
          const path = href.replace(/^(?:\.\.\/)+/, '');
          const kind = path.endsWith('/') || !/\.[a-z]+(#.*)?$/i.test(path) ? 'tree' : 'blob';
          token.attrSet('href', `${REPO}/${kind}/main/${path}`);
        }
        return render(tokens, idx, options, env, self);
      };
    },
  },
  themeConfig: {
    nav: [
      { text: 'Get started', link: '/guide/getting-started' },
      { text: 'CLI', link: '/guide/cli' },
      { text: 'Examples', link: '/guide/examples' },
    ],
    sidebar: [
      {
        text: 'Start here',
        items: [
          { text: 'Get started', link: '/guide/getting-started' },
          { text: 'Reading a report', link: '/guide/reports' },
          { text: 'Examples', link: '/guide/examples' },
        ],
      },
      {
        text: 'Using WorldCheck',
        items: [
          { text: 'Command line', link: '/guide/cli' },
          { text: 'Configuration file', link: '/guide/configuration' },
          { text: 'Audit records', link: '/guide/audit' },
          { text: 'Library API', link: '/guide/library' },
        ],
      },
      {
        text: 'Rules',
        items: [
          { text: 'Data quality', link: '/guide/data-quality' },
          { text: 'Privacy and integrity', link: '/guide/privacy-integrity' },
          { text: 'Rule packs and jurisdictions', link: '/guide/rule-packs' },
        ],
      },
      {
        text: 'Project',
        items: [
          { text: 'API stability', link: '/guide/api-stability' },
          { text: 'Benchmarks', link: '/guide/benchmarks' },
          { text: 'Security review', link: '/guide/security-review' },
        ],
      },
      {
        text: 'Design',
        items: [
          { text: 'Evaluator', link: '/architecture/evaluator' },
          { text: 'Decision records', link: '/adr/' },
        ],
      },
    ],
    search: { provider: 'local' },
    footer: {
      message:
        'Results are technical evaluations, not legal advice or certification. Apache License 2.0.',
    },
  },
});
