/**
 * Load one tuning file: the defaults shipped in
 * apps/server/tuning/<name>.jsonc, with <data folder>/tuning/<name>.jsonc laid
 * over them field by field when the player or a developer put one there. Objects merge key
 * by key; any other value (numbers, texts, lists) in the override replaces the default.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseJsonc } from '@wto/jsonc';
import { TuningError, TuningReader } from './tuning-reader.ts';

const DEFAULTS_FOLDER = fileURLToPath(new URL('../../tuning/', import.meta.url));

export interface TuningFiles {
  /** The merged content of <name>.jsonc, ready for typed reads. */
  read(name: string): TuningReader;
}

export function tuningFiles(
  dataFolder: string | null,
  report: (line: string) => void,
  proposed?: ReadonlyMap<string, Record<string, unknown>>,
): TuningFiles {
  const overridesFolder = dataFolder === null ? null : join(dataFolder, 'tuning');
  return {
    read(name: string): TuningReader {
      const fileName = `${name}.jsonc`;
      const defaults = parseFile(join(DEFAULTS_FOLDER, fileName));
      const candidate = proposed?.get(name);
      if (candidate) return new TuningReader(fileName, mergeOverride(defaults, candidate));
      if (overridesFolder === null) return new TuningReader(fileName, defaults);
      const overridePath = join(overridesFolder, fileName);
      if (!existsSync(overridePath)) return new TuningReader(fileName, defaults);
      report(`tuning ${fileName}: using overrides from ${overridePath}`);
      return new TuningReader(fileName, mergeOverride(defaults, parseFile(overridePath)));
    },
  };
}

function parseFile(path: string): unknown {
  try {
    return parseJsonc(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new TuningError(`tuning file ${path} cannot be read: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function mergeOverride(base: unknown, override: unknown): unknown {
  if (!isObject(base) || !isObject(override)) return override;
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) merged[key] = key in base ? mergeOverride(base[key], value) : value;
  return merged;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
