import { DATA_CHECKS } from './checks.js';
import { factCheck } from './fact-check.js';

/** Check types every engine registers unless `builtinChecks: false`. */
export const BUILTIN_CHECKS = { ...DATA_CHECKS, fact: factCheck } as const;
