/**
 * Parse a BLK document in Dagor's text syntax back into the typed in-memory model.
 *
 * Syntax source: DagorEngine prog/engine/ioSys/dataBlock/blk_read.cpp (BSD-3).
 * Supports C/C++ comments, quoted and bare identifiers, `~` string escapes, nested blocks,
 * optional semicolons, and every typed parameter suffix emitted by `format-text.ts`.
 */
import { BlkFormatError } from '../errors.ts';
import { emptyBlock, type BlkBlock, type BlkValue } from '../model.ts';

export function isBinaryBlk(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  const first = bytes[0]!;
  // Binary BLK labels used by DagorEngine (see binary/format.ts BlkLabel: 0x00..0x06, zstd 0x28).
  return first <= 0x06 || first === 0x28;
}

export function parseBlkText(source: string): BlkBlock {
  const parser = new BlkTextParser(source);
  const root = emptyBlock('');
  parser.readBlockBody(root, false);
  return root;
}

class BlkTextParser {
  readonly #text: string;
  #pos = 0;

  constructor(text: string) {
    // Strip UTF-8 BOM if present.
    this.#text = text.startsWith('\uFEFF') ? text.slice(1) : text;
  }

  readBlockBody(target: BlkBlock, expectClosingBrace: boolean): void {
    while (true) {
      this.#skipIgnored();
      if (this.#eof()) {
        if (expectClosingBrace) this.#fail('unexpected end of BLK text inside block');
        return;
      }
      if (this.#peek() === '}') {
        if (!expectClosingBrace) this.#fail('unexpected closing brace "}" at root');
        this.#pos += 1;
        return;
      }
      const key = this.#readIdentifierOrString();
      this.#skipIgnored();
      const ch = this.#peek();
      if (ch === '{') {
        this.#pos += 1;
        const child = emptyBlock(key);
        this.readBlockBody(child, true);
        target.blocks.push(child);
        continue;
      }
      if (ch === ':') {
        this.#pos += 1;
        const suffix = this.#readTypeSuffix();
        this.#skipHorizontalAndComments();
        if (this.#peek() !== '=') this.#fail(`expected "=" after type suffix ":${suffix}"`);
        this.#pos += 1;
        const value = this.#readValue(suffix);
        target.params.push({ name: key, value });
        continue;
      }
      // Untyped `include "..."` directive or unknown syntax.
      if (key === 'include' && (ch === '"' || ch === "'")) {
        const included = this.#readQuotedString();
        target.params.push({ name: 'include', value: { type: 'string', value: included } });
        continue;
      }
      this.#fail(`expected "{" or ":" after "${key}"`);
    }
  }

  #readIdentifierOrString(): string {
    const ch = this.#peek();
    if (ch === '"' || ch === "'") return this.#readQuotedString();
    const start = this.#pos;
    while (!this.#eof()) {
      const c = this.#text[this.#pos]!;
      if (c === ':' || c === '{' || c === '}' || c === '=' || c === ';' || /\s/.test(c)) break;
      if (c === '/' && (this.#text[this.#pos + 1] === '/' || this.#text[this.#pos + 1] === '*')) break;
      this.#pos += 1;
    }
    if (this.#pos === start) this.#fail(`unexpected character "${ch ?? ''}"`);
    return this.#text.slice(start, this.#pos);
  }

  #readTypeSuffix(): string {
    const start = this.#pos;
    while (!this.#eof() && /[A-Za-z0-9]/.test(this.#text[this.#pos]!)) this.#pos += 1;
    const suffix = this.#text.slice(start, this.#pos);
    if (!suffix) this.#fail('missing BLK type suffix after ":"');
    return suffix;
  }

  #readValue(suffix: string): BlkValue {
    this.#skipHorizontalAndComments();
    switch (suffix) {
      case 't': return { type: 'string', value: this.#readStringValue() };
      case 'i': return { type: 'int', value: this.#readInt() };
      case 'i64': return { type: 'int64', value: this.#readBigInt() };
      case 'r': return { type: 'real', value: this.#readReal() };
      case 'b': return { type: 'bool', value: this.#readBool() };
      case 'p2': return { type: 'point2', value: this.#readReals(2) as [number, number] };
      case 'p3': return { type: 'point3', value: this.#readReals(3) as [number, number, number] };
      case 'p4': return { type: 'point4', value: this.#readReals(4) as [number, number, number, number] };
      case 'ip2': return { type: 'ipoint2', value: this.#readInts(2) as [number, number] };
      case 'ip3': return { type: 'ipoint3', value: this.#readInts(3) as [number, number, number] };
      case 'ip4': return { type: 'ipoint4', value: this.#readInts(4) as [number, number, number, number] };
      case 'c': return { type: 'color', value: this.#readColor() };
      case 'm': return { type: 'matrix', value: this.#readMatrix() };
      default: this.#fail(`unsupported BLK type suffix ":${suffix}"`);
    }
  }

  #readStringValue(): string {
    const ch = this.#peek();
    if (ch === '"' || ch === "'") return this.#readQuotedString();
    // Unquoted single-line string terminated by newline, semicolon, brace, or comment.
    const start = this.#pos;
    while (!this.#eof()) {
      const c = this.#text[this.#pos]!;
      if (c === '\r' || c === '\n' || c === ';' || c === '}') break;
      if (c === '/' && (this.#text[this.#pos + 1] === '/' || this.#text[this.#pos + 1] === '*')) break;
      this.#pos += 1;
    }
    return this.#text.slice(start, this.#pos).trim();
  }

  #readQuotedString(): string {
    const quote = this.#text[this.#pos]!;
    this.#pos += 1;
    let out = '';
    while (!this.#eof()) {
      const c = this.#text[this.#pos]!;
      this.#pos += 1;
      if (c === quote) return out;
      if (c === '~' && !this.#eof()) {
        const next = this.#text[this.#pos]!;
        this.#pos += 1;
        switch (next) {
          case 'n': out += '\n'; break;
          case 'r': out += '\r'; break;
          case 't': out += '\t'; break;
          case '~': out += '~'; break;
          case '"': out += '"'; break;
          case "'": out += "'"; break;
          default: out += next; break;
        }
        continue;
      }
      out += c;
    }
    this.#fail('unterminated string literal');
  }

  #readToken(): string {
    this.#skipHorizontalAndComments();
    const start = this.#pos;
    while (!this.#eof()) {
      const c = this.#text[this.#pos]!;
      if (c === ',' || c === ';' || c === '}' || c === ']' || /\s/.test(c)) break;
      if (c === '/' && (this.#text[this.#pos + 1] === '/' || this.#text[this.#pos + 1] === '*')) break;
      this.#pos += 1;
    }
    if (this.#pos === start) this.#fail('expected value token');
    return this.#text.slice(start, this.#pos);
  }

  #readInt(): number {
    const raw = this.#readToken();
    const parsed = raw.startsWith('0x') || raw.startsWith('0X') ? Number.parseInt(raw, 16) : Number(raw);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) this.#fail(`invalid integer "${raw}"`);
    return parsed | 0;
  }

  #readBigInt(): bigint {
    const raw = this.#readToken();
    try {
      return BigInt(raw);
    } catch {
      this.#fail(`invalid int64 "${raw}"`);
    }
  }

  #readReal(): number {
    const raw = this.#readToken();
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) this.#fail(`invalid real "${raw}"`);
    return parsed;
  }

  #readBool(): boolean {
    const raw = this.#readToken().toLowerCase();
    if (raw === 'yes' || raw === 'true' || raw === '1') return true;
    if (raw === 'no' || raw === 'false' || raw === '0') return false;
    this.#fail(`invalid bool "${raw}"`);
  }

  #readReals(count: number): number[] {
    const values: number[] = [];
    for (let i = 0; i < count; i += 1) {
      if (i > 0) this.#expectComma();
      values.push(this.#readReal());
    }
    return values;
  }

  #readInts(count: number): number[] {
    const values: number[] = [];
    for (let i = 0; i < count; i += 1) {
      if (i > 0) this.#expectComma();
      values.push(this.#readInt());
    }
    return values;
  }

  #readColor(): number {
    const channels = this.#readInts(4);
    const [r, g, b, a] = channels as [number, number, number, number];
    return (((a & 0xff) << 24) | ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff)) >>> 0;
  }

  #readMatrix(): number[] {
    this.#expectChar('[');
    const values: number[] = [];
    for (let row = 0; row < 4; row += 1) {
      this.#skipIgnored();
      this.#expectChar('[');
      for (let col = 0; col < 3; col += 1) {
        if (col > 0) this.#expectComma();
        values.push(this.#readReal());
      }
      this.#skipHorizontalAndComments();
      this.#expectChar(']');
      this.#skipHorizontalAndComments();
      if (this.#peek() === ',') this.#pos += 1;
    }
    this.#skipIgnored();
    this.#expectChar(']');
    return values;
  }

  #expectComma(): void {
    this.#skipHorizontalAndComments();
    if (this.#peek() !== ',') this.#fail('expected "," between tuple components');
    this.#pos += 1;
  }

  #expectChar(expected: string): void {
    this.#skipHorizontalAndComments();
    if (this.#peek() !== expected) this.#fail(`expected "${expected}"`);
    this.#pos += 1;
  }

  #skipIgnored(): void {
    while (!this.#eof()) {
      const c = this.#text[this.#pos]!;
      if (c === ';' || /\s/.test(c)) {
        this.#pos += 1;
        continue;
      }
      if (this.#skipComment()) continue;
      break;
    }
  }

  #skipHorizontalAndComments(): void {
    while (!this.#eof()) {
      const c = this.#text[this.#pos]!;
      if (c === ' ' || c === '\t') {
        this.#pos += 1;
        continue;
      }
      if (this.#skipComment()) continue;
      break;
    }
  }

  #skipComment(): boolean {
    if (this.#text[this.#pos] !== '/') return false;
    const next = this.#text[this.#pos + 1];
    if (next === '/') {
      this.#pos += 2;
      while (!this.#eof() && this.#text[this.#pos] !== '\n') this.#pos += 1;
      return true;
    }
    if (next === '*') {
      this.#pos += 2;
      while (!this.#eof()) {
        if (this.#text[this.#pos] === '*' && this.#text[this.#pos + 1] === '/') {
          this.#pos += 2;
          return true;
        }
        this.#pos += 1;
      }
      this.#fail('unterminated block comment');
    }
    return false;
  }

  #peek(): string | undefined {
    return this.#text[this.#pos];
  }

  #eof(): boolean {
    return this.#pos >= this.#text.length;
  }

  #fail(message: string): never {
    const prefix = this.#text.slice(0, this.#pos);
    const line = prefix.split('\n').length;
    throw new BlkFormatError(`BLK text parse error on line ${line}: ${message}`);
  }
}
