/**
 * The few host APIs the core relies on. All exist in Node.js >= 18, Deno,
 * Bun and current browsers. Declaring them here, instead of depending on
 * DOM or Node type definitions, keeps the core honest about portability.
 */
import type { AbortSignalLike } from './types.js';

interface HostAbortController {
  readonly signal: AbortSignalLike;
  abort(reason?: unknown): void;
}

interface HostGlobals {
  setTimeout(handler: () => void, timeoutMs: number): unknown;
  clearTimeout(handle: unknown): void;
  AbortController: new () => HostAbortController;
}

const host = globalThis as unknown as HostGlobals;

export function setHostTimeout(handler: () => void, timeoutMs: number): unknown {
  return host.setTimeout(handler, timeoutMs);
}

export function clearHostTimeout(handle: unknown): void {
  host.clearTimeout(handle);
}

export function createAbortController(): HostAbortController {
  return new host.AbortController();
}
