/// <reference types="node" />
/**
 * Node.js helper: loads a pack from a directory (`pack.json` plus the files
 * it names). Files over 16 MiB are refused before they are read.
 */
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';
import { parseJson, type JsonValue } from '@worldcheck/core';
import { loadPack, PackError, type LoadPackOptions } from './loader.js';
import type { LoadedPack } from './spec.js';

const MAX_FILE_BYTES = 16 * 1024 * 1024;

async function readText(path: string): Promise<string> {
  const info = await stat(path);
  if (!info.isFile()) throw new PackError(undefined, [`${path} is not a file`]);
  if (info.size > MAX_FILE_BYTES) throw new PackError(undefined, [`${path} is larger than 16 MiB`]);
  return readFile(path, 'utf8');
}

export async function loadPackDirectory(
  directory: string,
  options: LoadPackOptions = {},
): Promise<LoadedPack> {
  const manifestText = await readText(join(directory, 'pack.json'));
  const manifest = parseJson(manifestText);
  const named =
    manifest !== null && typeof manifest === 'object' && !Array.isArray(manifest)
      ? (manifest['files'] as Record<string, JsonValue> | undefined)
      : undefined;
  const files: Record<string, string> = {};
  for (const name of [named?.['rules'], named?.['tests']]) {
    if (typeof name !== 'string') continue;
    // Pack files must stay inside the pack directory.
    const path = normalize(join(directory, name));
    if (!path.startsWith(normalize(directory) + sep) || name.includes('..')) {
      throw new PackError(undefined, [`file ${name} is outside the pack directory`]);
    }
    files[name] = await readText(path);
  }
  return loadPack({ manifest, files }, options);
}

export * from './index.js';
