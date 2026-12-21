// Evaluates the customers + orders example against one jurisdiction's draft
// rule pack, with the same facts for every jurisdiction.
//
//   node evaluate.mjs EU      # GDPR pack
//   node evaluate.mjs DZ      # Algeria Law 18-07 pack
//
// The packs are drafts: they run only because `includeDraft` is set, and
// every finding says "Rule status: draft".
import { createReadStream, readFileSync } from 'node:fs';
import { Engine, csvDataset, formatReport, parseJson } from '@worldcheck/core';
import { BUILTIN_PACK_IDS, loadBuiltinPack, registerPack, withPackPins } from '@worldcheck/packs';
import { registerPrivacy } from '@worldcheck/privacy';

const jurisdiction = process.argv[2] ?? 'EU';
const data = new URL('../customers-orders/', import.meta.url);

const customers = await csvDataset('customers', createReadStream(new URL('customers.csv', data)));
const orders = await csvDataset('orders', createReadStream(new URL('orders.csv', data)));
const facts = parseJson(readFileSync(new URL('facts.json', import.meta.url), 'utf8'));

// Every pack is loaded (validated and hash-checked) and registered; each
// rule's applicability decides which ones apply to the jurisdiction.
const packs = BUILTIN_PACK_IDS.map((id) => loadBuiltinPack(id));
const engine = registerPrivacy(new Engine({ clock: () => new Date('2026-12-21T09:00:00Z') }));
for (const pack of packs) registerPack(engine, pack);

const report = await engine.evaluate(
  { datasets: [customers, orders] },
  withPackPins({ jurisdictions: [jurisdiction], facts, asOf: '2026-12-21' }, packs),
  { tags: packs.map((p) => `pack:${p.manifest.id}`), includeDraft: true },
);
console.log(formatReport(report, { listPassed: true }));
