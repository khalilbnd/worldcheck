/**
 * Self-contained HTML report.
 *
 * One file with inline CSS, no scripts, no external requests (a strict
 * Content-Security-Policy forbids them), readable when printed. Every value
 * from the report is HTML-escaped; links are restricted to http(s).
 */
import type {
  EvaluationReport,
  Evidence,
  EvidenceLocation,
  Finding,
  Outcome,
} from '@worldcheck/core';

export interface HtmlReportOptions {
  /** Page title. Default: "WorldCheck report". */
  title?: string;
  /** Evidence rows shown per finding. Default 50. */
  maxEvidence?: number;
}

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const safeUrl = (url: string): string | undefined =>
  /^https?:\/\/[^\s"'<>]+$/i.test(url) ? url : undefined;

const SECTIONS: { outcome: Outcome; title: string; open: boolean }[] = [
  { outcome: 'fail', title: 'Failed', open: true },
  { outcome: 'unknown', title: 'Unknown: could not be decided', open: true },
  { outcome: 'not_assessed', title: 'Not assessed', open: true },
  { outcome: 'pass', title: 'Passed', open: false },
  { outcome: 'not_applicable', title: 'Not applicable', open: false },
];

const STATUS_LABEL: Record<EvaluationReport['status'], string> = {
  pass: 'Pass',
  fail: 'Fail',
  review_required: 'Review required',
  not_assessed: 'Not assessed',
};

const OUTCOME_LABEL: Record<Outcome, string> = {
  pass: 'pass',
  fail: 'fail',
  unknown: 'unknown',
  not_assessed: 'not assessed',
  not_applicable: 'not applicable',
};

const CSS = `
:root{--ink:#1d2329;--muted:#5b6670;--line:#d9dee3;--bg:#fff;--panel:#f6f7f9;
--fail:#b3261e;--fail-bg:#fdecea;--pass:#1e6b3a;--pass-bg:#e8f4ec;--unknown:#8a5300;--unknown-bg:#fdf3e1;
--na:#5b6670;--na-bg:#eef0f2;--accent:#1f4e79}
*{box-sizing:border-box}
body{margin:0;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:var(--bg)}
main{max-width:1080px;margin:0 auto;padding:32px 24px 64px}
h1{font-size:22px;margin:0 0 4px}
h2{font-size:17px;margin:32px 0 8px;padding-bottom:6px;border-bottom:1px solid var(--line)}
p{margin:6px 0}
.meta{color:var(--muted);font-size:13px}
.status{display:inline-block;padding:4px 12px;border-radius:4px;font-weight:600;font-size:14px;margin:12px 0 4px}
.s-pass{background:var(--pass-bg);color:var(--pass)}.s-fail{background:var(--fail-bg);color:var(--fail)}
.s-review_required,.s-not_assessed{background:var(--unknown-bg);color:var(--unknown)}
.notice{border-left:4px solid var(--accent);background:var(--panel);padding:10px 14px;margin:16px 0;font-size:14px}
.warn{border-left-color:var(--unknown)}
.counts{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:16px 0}
.count{background:var(--panel);border-radius:4px;padding:10px 12px}
.count b{display:block;font-size:22px;font-variant-numeric:tabular-nums}
.count span{color:var(--muted);font-size:13px}
table{border-collapse:collapse;width:100%;font-size:13px;margin:8px 0}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600}
code,.mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12.5px;word-break:break-all}
details.finding{border:1px solid var(--line);border-radius:4px;margin:8px 0;background:var(--bg)}
details.finding>summary{cursor:pointer;padding:10px 12px;list-style:none;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
details.finding>summary::-webkit-details-marker{display:none}
.finding .body{padding:0 12px 12px;border-top:1px solid var(--line)}
.tag{display:inline-block;font-size:12px;padding:1px 7px;border-radius:3px;background:var(--na-bg);color:var(--na)}
.o-fail{background:var(--fail-bg);color:var(--fail)}.o-pass{background:var(--pass-bg);color:var(--pass)}
.o-unknown,.o-not_assessed{background:var(--unknown-bg);color:var(--unknown)}
.sev-critical,.sev-high{font-weight:600}
.rule{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13px}
.title{flex:1 1 300px}
.label{color:var(--muted);font-size:12px;text-transform:none;margin-top:10px}
a{color:var(--accent)}
footer{margin-top:40px;color:var(--muted);font-size:12px}
@media print{details.finding{break-inside:avoid}details>summary{list-style:none}main{padding:0}}
`;

function location(e: EvidenceLocation): string {
  const parts: string[] = [];
  if (e.dataset !== undefined) parts.push(e.dataset);
  if (e.record !== undefined) parts.push(`record ${e.record}`);
  if (e.path !== undefined) parts.push(e.path);
  return parts.join(' › ');
}

function evidenceTable(evidence: readonly Evidence[], omitted: number, max: number): string {
  if (evidence.length === 0) return '';
  const shown = evidence.slice(0, max);
  const rows = shown
    .map((e) => {
      const tags = [
        e.category,
        e.confidence === undefined ? undefined : `confidence ${e.confidence.toFixed(2)}`,
      ]
        .filter((x): x is string => x !== undefined)
        .join(', ');
      const related =
        e.related === undefined || e.related.length === 0
          ? ''
          : ` <span class="meta">(see ${escapeHtml(e.related.map(location).join('; '))})</span>`;
      return `<tr><td class="mono">${escapeHtml(location(e))}</td><td class="mono">${escapeHtml(e.maskedValue ?? '')}</td><td>${escapeHtml(e.note ?? '')}${related}</td><td class="meta">${escapeHtml(tags)}</td></tr>`;
    })
    .join('');
  const more = evidence.length - shown.length + omitted;
  return `<div class="label">Evidence (values are masked)</div><table><thead><tr><th>Where</th><th>Value</th><th>Note</th><th>Category</th></tr></thead><tbody>${rows}</tbody></table>${more > 0 ? `<p class="meta">${more} more not shown.</p>` : ''}`;
}

function findingHtml(f: Finding, max: number): string {
  const parts: string[] = [];
  parts.push(`<p>${escapeHtml(f.message)}</p>`);
  if (f.missingFacts !== undefined && f.missingFacts.length > 0) {
    parts.push(
      `<p><span class="label">Missing facts:</span> ${f.missingFacts.map((k) => `<code>${escapeHtml(k)}</code>`).join(', ')}</p>`,
    );
  }
  if (f.reason !== undefined) {
    parts.push(`<p class="meta">Reason: ${escapeHtml(f.reason.code)}</p>`);
  }
  parts.push(evidenceTable(f.evidence, f.evidenceOmitted ?? 0, max));
  if (f.remediation !== undefined && f.outcome === 'fail') {
    parts.push(`<div class="label">How to fix</div><p>${escapeHtml(f.remediation)}</p>`);
  }
  if (f.references.length > 0) {
    const refs = f.references
      .map((r) => {
        const text = escapeHtml([r.source, r.citation].filter((x) => x !== undefined).join(' '));
        const title =
          r.title === undefined ? '' : ` <span class="meta">${escapeHtml(r.title)}</span>`;
        const url = r.url === undefined ? undefined : safeUrl(r.url);
        return `<li>${url === undefined ? text : `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${text}</a>`}${title}</li>`;
      })
      .join('');
    parts.push(`<div class="label">Sources</div><ul>${refs}</ul>`);
  }
  parts.push(
    `<p class="meta">Rule <code>${escapeHtml(f.ruleId)}</code> version ${escapeHtml(f.ruleVersion)} · domain ${escapeHtml(f.domain)} · status ${escapeHtml(f.lifecycle)}</p>`,
  );
  const draft = f.lifecycle === 'draft' ? ' <span class="tag o-unknown">draft rule</span>' : '';
  return `<details class="finding"${f.outcome === 'fail' || f.outcome === 'unknown' ? ' open' : ''}><summary><span class="tag o-${f.outcome}">${OUTCOME_LABEL[f.outcome]}</span><span class="tag sev-${f.severity}">${escapeHtml(f.severity)}</span><span class="rule">${escapeHtml(f.ruleId)}</span><span class="title">${escapeHtml(f.title)}</span>${draft}</summary><div class="body">${parts.join('')}</div></details>`;
}

/** Renders a report as one self-contained HTML document. */
export function formatReportHtml(
  report: EvaluationReport,
  options: HtmlReportOptions = {},
): string {
  const title = options.title ?? 'WorldCheck report';
  const max = options.maxEvidence ?? 50;
  const o = report.summary.outcomes;
  const ctx = report.context;
  const context = [
    ctx.jurisdictions === undefined ? undefined : `Jurisdictions: ${ctx.jurisdictions.join(', ')}`,
    ctx.industry === undefined ? undefined : `Industry: ${ctx.industry}`,
    ctx.purpose === undefined ? undefined : `Purpose: ${ctx.purpose}`,
    `${ctx.factsProvided.length} facts provided`,
  ]
    .filter((x): x is string => x !== undefined)
    .join(' · ');
  const draftResults = report.findings.filter(
    (f) =>
      f.lifecycle === 'draft' &&
      f.outcome !== 'not_applicable' &&
      !(f.outcome === 'not_assessed' && f.reason?.code === 'excluded_draft'),
  ).length;
  const inputs = (report.inputs as EvaluationReport['inputs'] | undefined) ?? [];
  const inputRows = inputs
    .map(
      (i) =>
        `<tr><td>${escapeHtml(i.dataset)}</td><td>${escapeHtml(i.format ?? '')}</td><td>${i.records}</td><td class="mono">${escapeHtml(i.fingerprint ?? '')}</td></tr>`,
    )
    .join('');
  const packs = Object.entries(report.rulesets)
    .map(([id, v]) => `${escapeHtml(id)} ${escapeHtml(v)}`)
    .join(', ');
  const sections = SECTIONS.map((s) => {
    const findings = report.findings.filter((f) => f.outcome === s.outcome);
    if (findings.length === 0) return '';
    return `<section><h2>${s.title} (${findings.length})</h2>${findings.map((f) => findingHtml(f, max)).join('')}</section>`;
  }).join('');
  const count = (n: number, label: string) =>
    `<div class="count"><b>${n}</b><span>${label}</span></div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="generator" content="${escapeHtml(report.engine.name)} ${escapeHtml(report.engine.version)}">
<title>${escapeHtml(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
<h1>${escapeHtml(title)}</h1>
<p class="meta">Generated ${escapeHtml(report.generatedAt)} · as of ${escapeHtml(report.asOf)} · ${escapeHtml(report.engine.name)} ${escapeHtml(report.engine.version)}</p>
<div class="status s-${report.status}">${STATUS_LABEL[report.status]}</div>
<p>${escapeHtml(report.statusExplanation)}</p>
<div class="notice" role="note"><strong>Not legal advice.</strong> ${escapeHtml(report.disclaimer)}</div>
${draftResults > 0 ? `<div class="notice warn" role="note"><strong>Draft rules.</strong> ${draftResults} result${draftResults === 1 ? ' comes' : 's come'} from draft rules that have not been reviewed. Treat them as a starting point for review, not as conclusions.</div>` : ''}
<div class="counts">${count(o.fail, 'failed')}${count(o.unknown, 'unknown')}${count(o.not_assessed, 'not assessed')}${count(o.pass, 'passed')}${count(o.not_applicable, 'not applicable')}</div>
<h2>Scope</h2>
<p>${escapeHtml(context)}</p>
${packs === '' ? '' : `<p>Rule packs: ${packs}</p>`}
${inputRows === '' ? '' : `<table><thead><tr><th>Dataset</th><th>Format</th><th>Records</th><th>Fingerprint (SHA-256)</th></tr></thead><tbody>${inputRows}</tbody></table>`}
${sections}
<footer>Report format ${escapeHtml(report.schemaVersion)}. Evidence shows field paths and masked values only. Fingerprints identify the input data; they do not show that it is true.</footer>
</main>
</body>
</html>
`;
}
