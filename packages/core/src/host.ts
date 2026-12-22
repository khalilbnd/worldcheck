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

interface HostTextDecoder {
  decode(input?: Uint8Array, options?: { stream?: boolean }): string;
}

interface HostGlobals {
  performance?: { now(): number };
  setTimeout(handler: () => void, timeoutMs: number): unknown;
  clearTimeout(handle: unknown): void;
  AbortController: new () => HostAbortController;
  TextDecoder: new (
    label?: string,
    options?: { fatal?: boolean; ignoreBOM?: boolean },
  ) => HostTextDecoder;
}

const host = globalThis as unknown as HostGlobals;

export function setHostTimeout(handler: () => void, timeoutMs: number): unknown {
  return host.setTimeout(handler, timeoutMs);
}

export function clearHostTimeout(handle: unknown): void {
  host.clearTimeout(handle);
}

/** Milliseconds from a monotonic clock where there is one, for measuring time limits. */
export function hostNow(): number {
  return host.performance?.now() ?? Date.now();
}

export function createAbortController(): HostAbortController {
  return new host.AbortController();
}

/** A streaming UTF-8 decoder that throws on invalid bytes. */
export function createUtf8Decoder(): HostTextDecoder {
  return new host.TextDecoder('utf-8', { fatal: true, ignoreBOM: false });
}
