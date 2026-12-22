<script setup lang="ts">
import { ref } from 'vue';
import { useData, withBase } from 'vitepress';
import Icon from './Icon.vue';
import { copyText } from '../composables/copy-code';
import { announce } from '../composables/ui';
import type { ThemeConfig } from '../types';

const { theme } = useData<ThemeConfig>();

const COMMAND = 'npm install --save-dev @worldcheck/cli';
const copied = ref(false);
async function copyCommand(): Promise<void> {
  const ok = await copyText(COMMAND);
  announce(
    ok ? 'Command copied to clipboard' : 'Copying failed. Select the command and copy it by hand.',
  );
  if (!ok) return;
  copied.value = true;
  window.setTimeout(() => (copied.value = false), 2000);
}

// From the report the CLI prints for the quick start's customers.csv (shortened).
const SUMMARY = [
  { outcome: 'pass', count: 12, label: 'passed' },
  { outcome: 'fail', count: 6, label: 'failed' },
  { outcome: 'unknown', count: 3, label: 'unknown' },
  { outcome: 'not_assessed', count: 0, label: 'not assessed' },
  { outcome: 'not_applicable', count: 10, label: 'not applicable' },
] as const;

const FINDINGS = [
  {
    outcome: 'fail',
    severity: 'high',
    id: 'privacy.payment-cards.unmasked',
    title: 'No full payment card numbers are stored',
    evidence: 'customers › record 2 › card_number — value ****1111 — full card number',
    note: 'pii.payment-card, confidence 0.95',
  },
  {
    outcome: 'fail',
    severity: 'high',
    id: 'quality.ids.unique',
    title: 'Identifiers are unique',
    evidence: 'customers › record 3 › customer_id — value **** — same value as record 1',
    note: '',
  },
  {
    outcome: 'unknown',
    severity: 'medium',
    id: 'privacy.retention.period',
    title: 'Personal data is not kept longer than the retention period',
    evidence: 'Missing: privacy.retentionDays',
    note: '',
  },
] as const;

const OUTCOMES = [
  { outcome: 'pass', meaning: 'The rule was assessed and passed.' },
  { outcome: 'fail', meaning: 'The rule was assessed and failed.' },
  {
    outcome: 'unknown',
    meaning: 'The rule could not decide, usually because a fact it needs was not supplied.',
  },
  {
    outcome: 'not_assessed',
    meaning: 'The rule did not run: a draft that was not included, an error or a timeout.',
  },
  {
    outcome: 'not_applicable',
    meaning: 'The rule does not apply: another jurisdiction, or no field of the kind it checks.',
  },
] as const;

const PRINCIPLES = [
  {
    title: 'Honest results',
    body: 'Every rule ends as pass, fail, unknown, not assessed or not applicable. Missing information gives “unknown”, never a pass.',
  },
  {
    title: 'Explainable',
    body: 'Each finding names the rule, its version, the field paths involved, masked values, and the legal or technical source it rests on.',
  },
  {
    title: 'Reproducible',
    body: 'The same data and the same rule versions give the same report. Audit records let anyone check later that a report was not changed.',
  },
  {
    title: 'Local and safe',
    body: 'No telemetry and no network calls. Input size, depth and time are limited; regular expressions are screened; reports carry masked values only.',
  },
];

const DOMAINS = [
  {
    name: 'Data quality',
    body: 'Missing values, duplicates, formats, country and currency codes, placeholders, plus your own declarative rules and JSON Schema.',
    count: '19 rules',
    link: '/guide/data-quality',
  },
  {
    name: 'Privacy',
    body: 'Personal data detection with confidence scores, classification, masking and keyed pseudonyms.',
    count: '6 rules',
    link: '/guide/privacy-integrity',
  },
  {
    name: 'Integrity',
    body: 'Orphaned references, check digits, near-duplicates, line totals, date order and dataset fingerprints.',
    count: '6 rules',
    link: '/guide/privacy-integrity#integrity-rules',
  },
  {
    name: 'Jurisdiction packs',
    body: 'Draft packs for the GDPR and Algeria’s Law 18-07, skeletons for California and Brazil, each rule citing its article.',
    count: '4 drafts',
    link: '/guide/rule-packs',
  },
];

const NEXT = [
  { kind: 'Guide', text: 'Your first report in ten minutes', link: '/guide/getting-started' },
  { kind: 'Reference', text: 'Every command and option', link: '/guide/cli' },
  { kind: 'Library', text: 'Run the engine from code', link: '/guide/library' },
  { kind: 'Rules', text: 'Write your own rules', link: '/guide/data-quality#declarative-rules' },
];
</script>

<template>
  <main id="content" class="home" tabindex="-1">
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-copy">
        <p class="eyebrow">Release candidate {{ theme.version }} · Apache 2.0 · Node.js 22.12+</p>
        <h1 id="hero-title">Check data and explain every result</h1>
        <p class="lede">
          Data quality, privacy, integrity and jurisdiction rules, with reproducible reports that
          show their sources and never print raw personal data.
        </p>
        <div class="cta">
          <a class="btn btn-primary" :href="withBase('/guide/getting-started')">
            Quick start <Icon name="arrowRight" :size="16" />
          </a>
          <a class="btn" :href="withBase('/api/')">API reference</a>
        </div>
        <div class="command">
          <code><span class="prompt" aria-hidden="true">$</span> {{ COMMAND }}</code>
          <button
            class="icon-btn"
            type="button"
            :aria-label="copied ? 'Copied' : 'Copy command'"
            @click="copyCommand"
          >
            <Icon :name="copied ? 'check' : 'copy'" :size="16" />
          </button>
        </div>
        <p class="command-note">
          Then run <code>npx worldcheck check</code> on a CSV or JSON file.
          <a :href="withBase('/guide/installation')">Other ways to install</a>
        </p>
      </div>

      <figure class="report" aria-labelledby="report-caption">
        <div class="report-head">
          <span class="report-cmd">worldcheck check customers.csv</span>
          <span class="report-exit">exit 1</span>
        </div>
        <div class="report-body">
          <div class="report-title">
            <span>WorldCheck report</span>
            <span class="status-chip">FAIL</span>
          </div>
          <p class="report-meta">
            as of 2026-12-21 · @worldcheck/core {{ theme.version }}<br />
            customers (csv, 4 records, sha256:5c10e1a3e213…)
          </p>
          <ul class="report-summary" aria-label="31 rules">
            <li v-for="s in SUMMARY" :key="s.outcome" :class="['outcome', `outcome-${s.outcome}`]">
              <span class="outcome-mark" aria-hidden="true" />
              <span class="num">{{ s.count }}</span> {{ s.label }}
            </li>
          </ul>
          <ol class="report-findings">
            <li v-for="f in FINDINGS" :key="f.id">
              <span :class="['outcome', `outcome-${f.outcome}`]">
                <span class="outcome-mark" aria-hidden="true" />{{ f.outcome }}
              </span>
              <div class="finding">
                <p class="finding-id">
                  <span class="sev">[{{ f.severity }}]</span> {{ f.id }}
                </p>
                <p class="finding-title">{{ f.title }}</p>
                <p class="finding-evidence">
                  {{ f.evidence }}<span v-if="f.note" class="finding-note"> [{{ f.note }}]</span>
                </p>
              </div>
            </li>
          </ol>
        </div>
        <figcaption id="report-caption">
          The report for the quick start’s sample file, shortened. Values are masked in every
          report.
        </figcaption>
      </figure>
    </section>

    <section class="band outcomes" aria-labelledby="outcomes-title">
      <div class="band-intro">
        <h2 id="outcomes-title">Five outcomes, and no silent pass</h2>
        <p>
          Every rule ends in exactly one outcome. If a rule needs to know your retention period and
          you have not said, the rule is unknown, and the report names the missing fact.
        </p>
        <a class="more" :href="withBase('/guide/reports')">
          Reading a report <Icon name="arrowRight" :size="14" />
        </a>
      </div>
      <dl class="outcome-list">
        <div v-for="o in OUTCOMES" :key="o.outcome">
          <dt>
            <span :class="['outcome', `outcome-${o.outcome}`]">
              <span class="outcome-mark" aria-hidden="true" />{{ o.outcome }}
            </span>
          </dt>
          <dd>{{ o.meaning }}</dd>
        </div>
      </dl>
    </section>

    <section class="band" aria-labelledby="principles-title">
      <h2 id="principles-title" class="band-title">Principles</h2>
      <ul class="principles">
        <li v-for="p in PRINCIPLES" :key="p.title">
          <p class="p-title">{{ p.title }}</p>
          <p class="p-body">{{ p.body }}</p>
        </li>
      </ul>
    </section>

    <section class="band" aria-labelledby="domains-title">
      <h2 id="domains-title" class="band-title">What it checks</h2>
      <ul class="domains">
        <li v-for="d in DOMAINS" :key="d.name">
          <a :href="withBase(d.link)">
            <span class="d-name">{{ d.name }}</span>
            <span class="d-body">{{ d.body }}</span>
            <span class="d-count">{{ d.count }}</span>
          </a>
        </li>
      </ul>
    </section>

    <section class="band" aria-labelledby="next-title">
      <h2 id="next-title" class="band-title">Where to go next</h2>
      <div class="next-grid">
        <a v-for="n in NEXT" :key="n.link" :href="withBase(n.link)">
          <span class="n-kind">{{ n.kind }}</span>
          <span class="n-text">{{ n.text }}</span>
        </a>
      </div>
    </section>

    <Content class="prose home-note" />
  </main>
</template>

<style scoped>
.home {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 32px 96px;
}
.home:focus {
  outline: none;
}

/* hero ------------------------------------------------------------------- */
.hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr);
  gap: 56px;
  align-items: center;
  padding: 72px 0 80px;
}
.eyebrow {
  margin: 0 0 20px;
  font: 400 0.8rem var(--font-mono);
  color: var(--text-3);
}
h1 {
  margin: 0;
  font-size: clamp(2.2rem, 1.6rem + 2.4vw, 3.3rem);
  line-height: 1.08;
  font-weight: 600;
  letter-spacing: -0.03em;
  text-wrap: balance;
}
.lede {
  max-width: 520px;
  margin: 20px 0 32px;
  font-size: 1.14rem;
  line-height: 1.6;
  color: var(--text-2);
  text-wrap: pretty;
}
.cta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.command {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  max-width: 440px;
  margin-top: 28px;
  padding: 4px 4px 4px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--code-bg);
}
.command code {
  overflow-x: auto;
  font: 400 0.86rem var(--font-mono);
  white-space: nowrap;
  color: var(--text);
  scrollbar-width: none;
}
@media (max-width: 480px) {
  /* Wrap at a space rather than hide the end of the command behind a scroll. */
  .command code {
    padding: 6px 0;
    font-size: 0.8rem;
    line-height: 1.5;
    white-space: normal;
  }
}
.prompt {
  margin-right: 6px;
  color: var(--text-3);
  user-select: none;
}
.command-note {
  margin: 10px 0 0;
  font-size: 0.84rem;
  color: var(--text-3);
}
.command-note code {
  font-family: var(--font-mono);
  font-size: 0.92em;
  color: var(--text-2);
}

/* report: the one rich element on the page -------------------------------- */
.report {
  margin: 0;
  min-width: 0;
}
.report-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  border: 1px solid var(--border);
  border-bottom: 0;
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  background: var(--bg-subtle);
  font: 400 0.78rem var(--font-mono);
  color: var(--text-2);
}
.report-cmd::before {
  content: '$ ';
  color: var(--text-3);
}
.report-exit {
  flex-shrink: 0;
  white-space: nowrap;
  color: var(--text-3);
}
.report-body {
  padding: 20px 20px 8px;
  border: 1px solid var(--border);
  border-radius: 0 0 var(--radius-lg) var(--radius-lg);
  background: var(--bg-elev);
  box-shadow: var(--shadow);
}
.report-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 600;
  font-size: 1rem;
}
.status-chip {
  padding: 2px 8px;
  border-radius: 4px;
  background: var(--fail-soft);
  color: var(--fail);
  font: 500 0.72rem var(--font-mono);
  letter-spacing: 0.02em;
}
.report-meta {
  margin: 8px 0 16px;
  font: 400 0.76rem/1.6 var(--font-mono);
  color: var(--text-3);
  overflow-wrap: anywhere;
}
.report-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin: 0;
  padding: 12px 0;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  list-style: none;
}
.report-summary .outcome {
  font-size: 0.76rem;
  color: var(--text-2);
}
.report-summary .num {
  font-variant-numeric: tabular-nums;
  color: var(--text);
}
.report-findings {
  margin: 0;
  padding: 0;
  list-style: none;
}
.report-findings li {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: 12px;
  padding: 14px 0;
}
.report-findings li + li {
  border-top: 1px dashed var(--border);
}
.report-findings .outcome {
  align-self: start;
  margin-top: 2px;
  font-size: 0.76rem;
}
.finding p {
  margin: 0;
}
.finding-id {
  font: 400 0.8rem var(--font-mono);
  color: var(--text);
  overflow-wrap: anywhere;
}
.sev {
  color: var(--text-3);
}
.finding-title {
  margin-top: 2px !important;
  font-size: 0.9rem;
  color: var(--text-2);
}
.finding-evidence {
  margin-top: 6px !important;
  font: 400 0.74rem/1.55 var(--font-mono);
  color: var(--text-3);
  overflow-wrap: anywhere;
}
.report figcaption {
  margin-top: 12px;
  font-size: 0.82rem;
  color: var(--text-3);
}

/* bands -------------------------------------------------------------------- */
.band {
  padding: 56px 0;
  border-top: 1px solid var(--border);
}
.band-title,
.band-intro h2 {
  margin: 0 0 24px;
  font-size: 1.5rem;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -0.015em;
}
.outcomes {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 56px;
}
.band-intro p {
  max-width: 440px;
  margin: 0 0 20px;
  color: var(--text-2);
  text-wrap: pretty;
}
.more {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
  text-decoration: none;
}
.outcome-list {
  margin: 0;
}
.outcome-list > div {
  display: grid;
  grid-template-columns: 148px minmax(0, 1fr);
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--border);
}
.outcome-list > div:first-child {
  padding-top: 4px;
}
.outcome-list dt {
  padding-top: 1px;
}
.outcome-list dd {
  margin: 0;
  color: var(--text-2);
  font-size: 0.95rem;
}
.principles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 56px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.principles li {
  padding: 16px 0 20px;
  border-bottom: 1px solid var(--border);
}
.p-title {
  margin: 0 0 4px;
  font-weight: 600;
}
.p-body {
  margin: 0;
  color: var(--text-2);
  font-size: 0.95rem;
  text-wrap: pretty;
}
.domains {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--border);
}
.domains a {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr) 96px;
  gap: 24px;
  align-items: baseline;
  padding: 16px 8px;
  border-bottom: 1px solid var(--border);
  color: var(--text);
  text-decoration: none;
  transition: background-color var(--fast) var(--ease);
}
.domains a:hover {
  background: var(--bg-hover);
}
.d-name {
  font-weight: 600;
}
.d-body {
  color: var(--text-2);
  font-size: 0.95rem;
}
.d-count {
  font: 400 0.8rem var(--font-mono);
  color: var(--text-3);
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.next-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}
.next-grid a {
  display: grid;
  gap: 4px;
  padding: 16px 18px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  color: var(--text);
  text-decoration: none;
  transition: border-color var(--fast) var(--ease);
}
.next-grid a:hover {
  border-color: var(--accent);
}
.n-kind {
  font-size: 0.8rem;
  color: var(--text-3);
}
.n-text {
  font-weight: 500;
}
.home-note {
  max-width: 760px;
  margin-top: 16px;
}

/* responsive --------------------------------------------------------------- */
@media (max-width: 1000px) {
  .hero {
    grid-template-columns: minmax(0, 1fr);
    gap: 48px;
    padding: 56px 0 64px;
  }
  .outcomes {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .next-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 680px) {
  .home {
    padding: 0 20px 72px;
  }
  .hero {
    padding: 40px 0 48px;
  }
  .principles {
    grid-template-columns: minmax(0, 1fr);
  }
  .domains a {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 4px 16px;
  }
  .d-body {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  .outcome-list > div {
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
  }
  .report-findings li {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }
  .report-body {
    padding: 16px 16px 4px;
  }
}
@media (max-width: 480px) {
  .next-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
