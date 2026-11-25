/**
 * Typed, validating reads of one tuning file. Every read names the field
 * it wants; a missing field or a value of the wrong type or range stops start-up with the
 * file, the field path and what was expected, so a typo in a tuning file never turns into a
 * silent default.
 */
export class TuningError extends Error {}

export interface IntRange {
  readonly min?: number;
  readonly max?: number;
}

export class TuningReader {
  readonly #file: string;
  readonly #path: string;
  readonly #value: Readonly<Record<string, unknown>>;

  constructor(file: string, value: unknown, path = '') {
    this.#file = file;
    this.#path = path;
    if (!isPlainObject(value)) throw this.#error(path || '(root)', 'an object', value);
    this.#value = value;
  }

  has(key: string): boolean {
    return this.#value[key] !== undefined;
  }

  keys(): string[] {
    return Object.keys(this.#value);
  }

  int(key: string, range: IntRange = {}): number {
    const value = this.#field(key);
    if (typeof value !== 'number' || !Number.isSafeInteger(value)) throw this.#error(key, 'a whole number', value);
    return this.#inRange(key, value, range);
  }

  /** A number with a fractional part allowed (weights, multipliers). */
  number(key: string, range: IntRange = {}): number {
    const value = this.#field(key);
    if (typeof value !== 'number' || !Number.isFinite(value)) throw this.#error(key, 'a number', value);
    return this.#inRange(key, value, range);
  }

  /** A GJN amount with at most two decimals (12.99), returned in hundredths (1299). */
  money(key: string, range: IntRange = {}): number {
    const value = this.number(key, range);
    const cents = Math.round(value * 100);
    if (Math.abs(cents - value * 100) > 1e-6) throw this.#error(key, 'an amount with at most two decimals', value);
    return cents;
  }

  string(key: string): string {
    const value = this.#field(key);
    if (typeof value !== 'string' || value === '') throw this.#error(key, 'a non-empty text', value);
    return value;
  }

  bool(key: string): boolean {
    const value = this.#field(key);
    if (typeof value !== 'boolean') throw this.#error(key, 'true or false', value);
    return value;
  }

  stringList(key: string): string[] {
    const value = this.#field(key);
    if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string' || entry === '')) throw this.#error(key, 'a list of texts', value);
    return value as string[];
  }

  intList(key: string, range: IntRange = {}): number[] {
    const value = this.#field(key);
    if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'number' || !Number.isSafeInteger(entry))) throw this.#error(key, 'a list of whole numbers', value);
    return (value as number[]).map((entry) => this.#inRange(key, entry, range));
  }

  object(key: string): TuningReader {
    return new TuningReader(this.#file, this.#field(key), this.#join(key));
  }

  /** A list of objects; `read` turns each into a typed value. */
  list<T>(key: string, read: (entry: TuningReader) => T): T[] {
    const value = this.#field(key);
    if (!Array.isArray(value)) throw this.#error(key, 'a list', value);
    return value.map((entry, index) => read(new TuningReader(this.#file, entry, `${this.#join(key)}[${index}]`)));
  }

  /** An object used as a table: every key maps to an entry `read` turns into a typed value. */
  table<T>(key: string, read: (entry: TuningReader, name: string) => T): Map<string, T> {
    const table = this.object(key);
    return new Map(table.keys().map((name) => [name, read(table.object(name), name)]));
  }

  #field(key: string): unknown {
    const value = this.#value[key];
    if (value === undefined) throw this.#error(key, 'a value', undefined);
    return value;
  }

  #inRange(key: string, value: number, { min, max }: IntRange): number {
    if (min !== undefined && value < min) throw this.#error(key, `at least ${min}`, value);
    if (max !== undefined && value > max) throw this.#error(key, `at most ${max}`, value);
    return value;
  }

  #join(key: string): string {
    return this.#path ? `${this.#path}.${key}` : key;
  }

  #error(key: string, expected: string, got: unknown): TuningError {
    const field = key === this.#path || key === '(root)' ? key : this.#join(key);
    return new TuningError(`tuning file ${this.#file}: ${field} must be ${expected} (found ${JSON.stringify(got) ?? 'nothing'})`);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
