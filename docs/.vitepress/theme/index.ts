// WorldCheck documentation theme. A custom VitePress theme: VitePress keeps
// routing, Markdown, highlighting and the build; this theme owns the layout,
// navigation, search and visual design.
import type { Theme } from 'vitepress';
import { inBrowser } from 'vitepress';

// IBM Plex, bundled with the site (Latin subset), so pages make no font requests elsewhere.
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';

import './styles/base.css';
import './styles/prose.css';
import './styles/code.css';

import Layout from './components/Layout.vue';
import Outcome from './components/Outcome.vue';
import { installCopyCode } from './composables/copy-code';

export default {
  Layout,
  enhanceApp({ app }) {
    app.component('Outcome', Outcome);
    if (inBrowser) installCopyCode();
  },
} satisfies Theme;
