/** Base class for errors thrown by WorldCheck. */
export class WorldCheckError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'WorldCheckError';
    this.code = code;
  }
}

/** One problem found while validating a rule or context. */
export interface ValidationIssue {
  path: string;
  message: string;
}

/** A rule definition is malformed. */
export class RuleValidationError extends WorldCheckError {
  readonly ruleId: string | undefined;
  readonly issues: readonly ValidationIssue[];

  constructor(ruleId: string | undefined, issues: readonly ValidationIssue[]) {
    const label = ruleId === undefined ? 'rule' : `rule "${ruleId}"`;
    super(
      'invalid_rule',
      `Invalid ${label}: ${issues.map((i) => `${i.path}: ${i.message}`).join('; ')}`,
    );
    this.name = 'RuleValidationError';
    this.ruleId = ruleId;
    this.issues = issues;
  }
}

/** The evaluation context is malformed. */
export class ContextValidationError extends WorldCheckError {
  readonly issues: readonly ValidationIssue[];

  constructor(issues: readonly ValidationIssue[]) {
    super(
      'invalid_context',
      `Invalid evaluation context: ${issues.map((i) => `${i.path}: ${i.message}`).join('; ')}`,
    );
    this.name = 'ContextValidationError';
    this.issues = issues;
  }
}

/** A rule with the same id and version is already registered. */
export class DuplicateRuleError extends WorldCheckError {
  constructor(id: string, version: string) {
    super('duplicate_rule', `Rule "${id}" version ${version} is already registered`);
    this.name = 'DuplicateRuleError';
  }
}

/** Registering a rule would create a dependency cycle. */
export class DependencyCycleError extends WorldCheckError {
  readonly cycle: readonly string[];

  constructor(cycle: readonly string[]) {
    super('dependency_cycle', `Dependency cycle: ${cycle.join(' -> ')}`);
    this.name = 'DependencyCycleError';
    this.cycle = cycle;
  }
}

/** A pinned version cannot be satisfied. */
export class VersionPinError extends WorldCheckError {
  constructor(message: string) {
    super('version_pin', message);
    this.name = 'VersionPinError';
  }
}

/**
 * Thrown by `requireFact` when a fact is missing. The engine turns it into
 * an `unknown` finding that names the fact.
 */
export class MissingFactError extends WorldCheckError {
  readonly fact: string;

  constructor(fact: string) {
    super('missing_fact', `Required fact "${fact}" was not supplied`);
    this.name = 'MissingFactError';
    this.fact = fact;
  }
}

/** A rule exceeded its time limit. */
export class RuleTimeoutError extends WorldCheckError {
  constructor(ruleId: string, timeoutMs: number) {
    super('timeout', `Rule "${ruleId}" exceeded its time limit of ${timeoutMs} ms`);
    this.name = 'RuleTimeoutError';
  }
}

/**
 * A declarative check has invalid parameters. The engine reports it as
 * `not_assessed` with reason `invalid_check`. Its message never contains data.
 */
export class InvalidCheckError extends WorldCheckError {
  readonly checkType: string;
  readonly problems: readonly string[];

  constructor(checkType: string, problems: readonly string[]) {
    super('invalid_check', `Invalid "${checkType}" check: ${problems.join('; ')}`);
    this.name = 'InvalidCheckError';
    this.checkType = checkType;
    this.problems = problems;
  }
}
