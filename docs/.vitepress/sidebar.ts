// Navigation model of the documentation site. The theme builds the sidebar,
// breadcrumbs, previous/next links and search groups from this one list, so a
// page added here shows up everywhere at once.

export interface NavLink {
  text: string;
  link: string;
}

export interface NavGroup {
  text: string;
  items: NavLink[];
  /** Start folded unless the current page is in the group. */
  collapsed?: boolean;
}

export interface TopNavLink extends NavLink {
  /** Regular expression (as text) matched against the current path. */
  activeMatch: string;
}

export const sidebar: NavGroup[] = [
  {
    text: 'Getting started',
    items: [
      { text: 'Introduction', link: '/guide/introduction' },
      { text: 'Installation', link: '/guide/installation' },
      { text: 'Quick start', link: '/guide/getting-started' },
      { text: 'Examples', link: '/guide/examples' },
    ],
  },
  {
    text: 'Core concepts',
    items: [
      { text: 'Concepts', link: '/guide/concepts' },
      { text: 'Reading a report', link: '/guide/reports' },
      { text: 'Architecture', link: '/guide/architecture' },
      { text: 'Evaluator behavior', link: '/architecture/evaluator' },
    ],
  },
  {
    text: 'Guides',
    items: [
      { text: 'Command line', link: '/guide/cli' },
      { text: 'Configuration file', link: '/guide/configuration' },
      { text: 'Library usage', link: '/guide/library' },
      { text: 'Data quality', link: '/guide/data-quality' },
      { text: 'Privacy and integrity', link: '/guide/privacy-integrity' },
      { text: 'Rule packs', link: '/guide/rule-packs' },
      { text: 'Audit records', link: '/guide/audit' },
      { text: 'Error handling', link: '/guide/error-handling' },
    ],
  },
  {
    text: 'API reference',
    items: [
      { text: 'Overview', link: '/api/' },
      { text: '@worldcheck/core', link: '/api/core' },
      { text: 'Types', link: '/api/types' },
      { text: 'Errors', link: '/api/errors' },
      { text: '@worldcheck/quality', link: '/api/quality' },
      { text: '@worldcheck/privacy', link: '/api/privacy' },
      { text: '@worldcheck/integrity', link: '/api/integrity' },
      { text: '@worldcheck/packs', link: '/api/packs' },
      { text: '@worldcheck/report', link: '/api/report' },
      { text: '@worldcheck/cli', link: '/api/cli' },
    ],
  },
  {
    text: 'Operations',
    items: [
      { text: 'Security', link: '/guide/security' },
      { text: 'Security review', link: '/guide/security-review' },
      { text: 'Performance and limits', link: '/guide/benchmarks' },
      { text: 'Troubleshooting', link: '/guide/troubleshooting' },
    ],
  },
  {
    text: 'Project',
    items: [
      { text: 'FAQ', link: '/guide/faq' },
      { text: 'API stability', link: '/guide/api-stability' },
      { text: 'Changelog', link: '/project/changelog' },
      { text: 'Contributing', link: '/project/contributing' },
    ],
  },
  {
    text: 'Decision records',
    collapsed: true,
    items: [
      { text: 'All decisions', link: '/adr/' },
      { text: '001 Runtime', link: '/adr/001-runtime' },
      { text: '002 Rule format', link: '/adr/002-rule-format' },
      { text: '003 Data handling', link: '/adr/003-data-handling' },
      { text: '004 License', link: '/adr/004-license' },
      { text: '005 Project name', link: '/adr/005-name' },
      { text: '006 JSON Schema validator', link: '/adr/006-json-schema-validator' },
      { text: '007 Hashing', link: '/adr/007-hashing' },
      { text: '008 Rule packs', link: '/adr/008-rule-packs' },
      { text: '009 CLI, reports and audit', link: '/adr/009-cli-reports-audit' },
    ],
  },
];

export const topNav: TopNavLink[] = [
  {
    text: 'Docs',
    link: '/guide/introduction',
    activeMatch: '^/(guide/(?!cli$|examples$)|architecture/|adr/|project/)',
  },
  { text: 'CLI', link: '/guide/cli', activeMatch: '^/guide/cli$' },
  { text: 'API', link: '/api/', activeMatch: '^/api/' },
  { text: 'Examples', link: '/guide/examples', activeMatch: '^/guide/examples$' },
];
