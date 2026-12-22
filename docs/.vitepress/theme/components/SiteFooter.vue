<script setup lang="ts">
import { computed } from 'vue';
import { useData, withBase } from 'vitepress';
import SiteLogo from './SiteLogo.vue';
import type { ThemeConfig } from '../types';

const { theme } = useData<ThemeConfig>();

const columns = computed(() => {
  const repo = theme.value.repo;
  const file = (name: string): string => `${repo}/blob/main/${name}`;
  return [
    {
      title: 'Documentation',
      links: [
        { text: 'Introduction', href: withBase('/guide/introduction') },
        { text: 'Quick start', href: withBase('/guide/getting-started') },
        { text: 'Command line', href: withBase('/guide/cli') },
        { text: 'API reference', href: withBase('/api/') },
        { text: 'Troubleshooting', href: withBase('/guide/troubleshooting') },
      ],
    },
    {
      title: 'Project',
      links: [
        { text: 'Source code', href: repo },
        { text: 'Changelog', href: withBase('/project/changelog') },
        { text: 'Roadmap', href: file('ROADMAP.md') },
        { text: 'Issues', href: `${repo}/issues` },
      ],
    },
    {
      title: 'Community',
      links: [
        { text: 'Contributing', href: withBase('/project/contributing') },
        { text: 'Governance', href: file('GOVERNANCE.md') },
        { text: 'Code of conduct', href: file('CODE_OF_CONDUCT.md') },
        { text: 'Security policy', href: file('SECURITY.md') },
        { text: 'Apache License 2.0', href: file('LICENSE') },
      ],
    },
  ];
});
</script>

<template>
  <footer class="site-footer">
    <div class="footer-inner">
      <div class="footer-brand">
        <SiteLogo :size="24" />
        <p>
          Explainable, reproducible checks of data against quality, privacy, integrity and
          jurisdiction rules. Documentation for version <code>{{ theme.version }}</code>.
        </p>
        <p class="legal">
          Results are technical evaluations, not legal advice or certification. WorldCheck is a
          working title. Released under the Apache License 2.0.
        </p>
      </div>
      <nav v-for="col in columns" :key="col.title" class="footer-col" :aria-label="col.title">
        <p class="footer-title">{{ col.title }}</p>
        <ul>
          <li v-for="link in col.links" :key="link.text">
            <a :href="link.href" :rel="link.href.startsWith('http') ? 'noopener' : undefined">
              {{ link.text }}
            </a>
          </li>
        </ul>
      </nav>
    </div>
  </footer>
</template>

<style scoped>
.site-footer {
  border-top: 1px solid var(--border);
  background: var(--bg-subtle);
}
.footer-inner {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) repeat(3, minmax(0, 1fr));
  gap: 40px;
  max-width: 1200px;
  margin: 0 auto;
  padding: 48px 32px 56px;
}
.footer-brand p {
  max-width: 400px;
  margin: 16px 0 0;
  font-size: 0.9rem;
  line-height: 1.6;
  color: var(--text-2);
  text-wrap: pretty;
}
.footer-brand code {
  font: 400 0.84em var(--font-mono);
}
.footer-brand .legal {
  margin-top: 12px;
  font-size: 0.82rem;
  color: var(--text-3);
}
.footer-title {
  margin: 4px 0 12px;
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--text);
}
ul {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
a {
  color: var(--text-2);
  font-size: 0.9rem;
  text-decoration: none;
}
a:hover {
  color: var(--text);
}
@media (max-width: 860px) {
  .footer-inner {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 32px 24px;
  }
  .footer-brand {
    grid-column: 1 / -1;
  }
}
@media (max-width: 520px) {
  .footer-inner {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 40px 20px 48px;
  }
}
</style>
