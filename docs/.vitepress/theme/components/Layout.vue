<script setup lang="ts">
import { computed } from 'vue';
import { useData } from 'vitepress';
import DocPage from './DocPage.vue';
import DocToc from './DocToc.vue';
import HomePage from './HomePage.vue';
import NotFound from './NotFound.vue';
import ReadingProgress from './ReadingProgress.vue';
import SearchDialog from './SearchDialog.vue';
import SideNav from './SideNav.vue';
import SiteFooter from './SiteFooter.vue';
import SiteHeader from './SiteHeader.vue';
import { announcement } from '../composables/ui';

const { frontmatter, page } = useData();
const isHome = computed(() => frontmatter.value['layout'] === 'home');
const isDoc = computed(() => !isHome.value && !page.value.isNotFound);
</script>

<template>
  <a class="skip-link" href="#content">Skip to content</a>
  <SiteHeader :show-menu="isDoc" />
  <ReadingProgress v-if="isDoc" />

  <HomePage v-if="isHome" />
  <NotFound v-else-if="page.isNotFound" />
  <div v-else class="shell">
    <SideNav />
    <main id="content" class="main" tabindex="-1">
      <DocPage />
    </main>
    <DocToc />
  </div>

  <SiteFooter />
  <SearchDialog />
  <div class="visually-hidden" role="status" aria-live="polite">{{ announcement }}</div>
</template>

<style scoped>
.shell {
  display: grid;
  grid-template-columns: var(--sidebar-w) minmax(0, 1fr) var(--toc-w);
  max-width: 1480px;
  margin: 0 auto;
}
.main {
  min-width: 0;
  padding: 40px 56px 96px;
}
.main:focus {
  outline: none;
}
@media (max-width: 1240px) {
  .shell {
    grid-template-columns: var(--sidebar-w) minmax(0, 1fr);
  }
}
@media (max-width: 920px) {
  .shell {
    grid-template-columns: minmax(0, 1fr);
  }
  .main {
    padding: 28px 20px 72px;
  }
}
</style>
