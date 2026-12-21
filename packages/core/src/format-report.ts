/**
 * Plain-text rendering of a report for terminals and logs. The output is
 * deterministic for a given report.
 */
import type { EvaluationReport, Evidence, EvidenceLocation, Finding, Outcome } from './types.js';

export interface FormatReportOptions {
  /** Evidence lines shown per finding. Default 5. */
  maxEvidence?: number;
  /** List passed and not-applicable rules one per line. Default true. */
  listPassed?: boolean;
  /** Line width for wrapping long messages. Default 100. */
  width?: number;
}

const SECTIONS: { outcome: Outcome; title: string; detailed: boolean }[] = [
  { outcome: 'fail', title: 'FAILED', detailed: true },
  { outcome: 'unknown', title: 'UNKNOWN (could not be decided)', detailed: true },
  { outcome: 'not_assessed', title: 'NOT ASSESSED', detailed: true },
  { outcome: 'pass', title: 'PASSED', detailed: false },
  { outcome: 'not_applicable', title: 'NOT APPLICABLE', detailed: false },
];

function wrap(text: string, width: number, indent: string): string[] {
  const words = text.split(/\s+/).filter((w) => w !== '');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line !== '' && indent.length + line.length + 1 + word.length > width) {
      lines.push(indent + line);
      line = word;
    } else line = line === '' ? word : `${line} ${word}`;
  }
  if (line !== '') lines.push(indent + line);
  return lines;
}

function location(e: EvidenceLocation): string {
  const parts: string[] = [];
  if (e.dataset !== undefined) parts.push(e.dataset);
  if (e.record !== undefined) parts.push(`record ${e.record}`);
  if (e.path !== undefined) parts.push(e.path);
  return parts.join(' › ');
}

function evidenceLine(e: Evidence): string {
  const bits = [location(e)];
  if (e.maskedValue !== undefined) bits.push(`value ${e.maskedValue}`);
  if (e.note !== undefined) bits.push(e.note);
  if (e.related !== undefined && e.related.length > 0) {
    bits.push(`see ${e.related.map(location).join('; ')}`);
  }
  let line = bits.filter((b) => b !== '').join(' — ');
  const tags: string[] = [];
  if (e.category !== undefined) tags.push(e.category);
  if (e.confidence !== undefined) tags.push(`confidence ${e.confidence.toFixed(2)}`);
  if (tags.length > 0) line += ` [${tags.join(', ')}]`;
  return line;
}

function detail(f: Finding, maxEvidence: number, width: number): string[] {
  const out = [`  [${f.severity}] ${f.ruleId}  ${f.title}`];
  out.push(...wrap(f.message, width, '      '));
  if (f.missingFacts !== undefined) out.push(`      Missing: ${f.missingFacts.join(', ')}`);
  const shown = f.evidence.slice(0, maxEvidence);
  for (const e of shown) out.push(...wrap(`· ${evidenceLine(e)}`, width, '      '));
  const hidden = f.evidence.length - shown.length + (f.evidenceOmitted ?? 0);
  if (hidden > 0) out.push(`      … ${hidden} more`);
  if (f.remediation !== undefined && f.outcome === 'fail') {
    out.push(...wrap(`Fix: ${f.remediation}`, width, '      '));
  }
  for (const r of f.references) {
    const ref = [r.source, r.citation].filter((x) => x !== undefined).join(' ');
    out.push(`      Source: ${ref}${r.url === undefined ? '' : ` (${r.url})`}`);
  }
  if (f.lifecycle !== 'approved') out.push(`      Rule status: ${f.lifecycle}`);
  return out;
}

/** Renders a report as plain text. */
export function formatReport(report: EvaluationReport, options: FormatReportOptions = {}): string {
  const maxEvidence = options.maxEvidence ?? 5;
  const width = options.width ?? 100;
  const { summary, context } = report;
  const lines: string[] = [];
  lines.push(`WorldCheck report: ${report.status.toUpperCase().replace('_', ' ')}`);
  lines.push(
    `Generated ${report.generatedAt} · as of ${report.asOf} · ${report.engine.name} ${report.engine.version}`,
  );
  const ctx: string[] = [];
  if (context.jurisdictions !== undefined)
    ctx.push(`jurisdictions ${context.jurisdictions.join(', ')}`);
  if (context.industry !== undefined) ctx.push(`industry ${context.industry}`);
  if (context.purpose !== undefined) ctx.push(`purpose ${context.purpose}`);
  ctx.push(`${context.factsProvided.length} facts provided`);
  lines.push(`Context: ${ctx.join(' · ')}`);
  // Older reports may lack `inputs`.
  const inputs = (report.inputs as EvaluationReport['inputs'] | undefined) ?? [];
  if (inputs.length > 0) {
    const shown = inputs.map((i) => {
      const facts = [
        ...(i.format === undefined ? [] : [i.format]),
        `${i.records} record${i.records === 1 ? '' : 's'}`,
        ...(i.fingerprint === undefined ? [] : [`${i.fingerprint.slice(0, 19)}…`]),
      ];
      return `${i.dataset} (${facts.join(', ')})`;
    });
    lines.push(...wrap(`Inputs: ${shown.join(', ')}`, width, ''));
  }
  const packs = Object.entries(report.rulesets);
  if (packs.length > 0)
    lines.push(`Rule packs: ${packs.map(([id, v]) => `${id}@${v}`).join(', ')}`);
  lines.push('');
  lines.push(...wrap(report.statusExplanation, width, ''));
  lines.push('');
  const o = summary.outcomes;
  lines.push(
    `${summary.total} rules: ${o.pass} passed, ${o.fail} failed, ${o.unknown} unknown, ` +
      `${o.not_assessed} not assessed, ${o.not_applicable} not applicable`,
  );
  const sev = Object.entries(summary.failuresBySeverity).filter(([, n]) => n > 0);
  if (sev.length > 0)
    lines.push(`Failures by severity: ${sev.map(([s, n]) => `${s} ${n}`).join(', ')}`);
  // Results from rules nobody has reviewed yet must not read as settled.
  const unreviewed = report.findings.filter(
    (f) =>
      f.lifecycle === 'draft' &&
      f.outcome !== 'not_applicable' &&
      !(f.outcome === 'not_assessed' && f.reason?.code === 'excluded_draft'),
  ).length;
  if (unreviewed > 0) {
    lines.push(
      ...wrap(
        `Warning: ${unreviewed} result${unreviewed === 1 ? ' comes' : 's come'} from draft rules that have not been reviewed. Treat them as a starting point for review, not as conclusions.`,
        width,
        '',
      ),
    );
  }

  for (const section of SECTIONS) {
    const findings = report.findings.filter((f) => f.outcome === section.outcome);
    if (findings.length === 0) continue;
    if (!section.detailed && options.listPassed === false) continue;
    lines.push('');
    lines.push(`${section.title} (${findings.length})`);
    for (const f of findings) {
      if (section.detailed) lines.push(...detail(f, maxEvidence, width));
      else lines.push(`  ${f.ruleId}  ${f.title}`);
    }
  }
  lines.push('');
  lines.push(...wrap(report.disclaimer, width, ''));
  return `${lines.join('\n')}\n`;
}
