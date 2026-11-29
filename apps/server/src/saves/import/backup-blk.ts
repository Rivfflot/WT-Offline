import { decodeBlk, emptyBlock, type BlkBlock, type BlkValue } from '@wto/blk';

/**
 * Parse the self-contained BLK documents exported by the game. The official Dagor text format
 * and the existing binary encoder use the same typed values and repeated names.
 */
export function readBackupBlk(bytes: Uint8Array): BlkBlock {
  try {
    return decodeBlk(bytes);
  } catch {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return new TextBlock(text).read();
  }
}

class TextBlock {
  readonly #text: string;
  #at = 0;

  constructor(text: string) {
    this.#text = text;
  }

  read(): BlkBlock {
    return this.#block('', 0);
  }

  #block(name: string, depth: number): BlkBlock {
    if (depth > 128) this.#fail('Block nesting is too deep');
    const result = emptyBlock(name);
    for (;;) {
      this.#space();
      if (depth > 0 && this.#take('}')) return result;
      if (this.#at === this.#text.length) {
        if (depth > 0) this.#fail('Unclosed block');
        return result;
      }
      const key = this.#word();
      if (this.#take('{')) {
        result.blocks.push(this.#block(key, depth + 1));
      } else {
        this.#expect(':');
        const type = this.#word();
        const array = this.#take('[');
        if (array) this.#expect(']');
        this.#expect('=');
        if (array) {
          this.#expect('[');
          if (this.#take(']')) continue;
          do {
            result.params.push({ name: key, value: this.#value(type) });
          } while (this.#take(','));
          this.#expect(']');
        } else {
          result.params.push({ name: key, value: this.#value(type) });
        }
      }
    }
  }

  #value(type: string): BlkValue {
    switch (type) {
      case 't': return { type: 'string', value: this.#word() };
      case 'i': return { type: 'int', value: this.#int() };
      case 'i64': return { type: 'int64', value: this.#integer(64) };
      case 'r': return { type: 'real', value: this.#real() };
      case 'b': {
        const literal = this.#word().toLowerCase();
        if (['true', 'yes', 'on', '1'].includes(literal)) return { type: 'bool', value: true };
        if (['false', 'no', 'off', '0'].includes(literal)) return { type: 'bool', value: false };
        return this.#fail('Invalid Boolean');
      }
      case 'p2': return { type: 'point2', value: [this.#real(), this.#realAfterComma()] };
      case 'p3': return { type: 'point3', value: this.#row() };
      case 'p4': return { type: 'point4', value: [...this.#row(), this.#realAfterComma()] };
      case 'ip2': return { type: 'ipoint2', value: [this.#int(), this.#intAfterComma()] };
      case 'ip3': return { type: 'ipoint3', value: [this.#int(), this.#intAfterComma(), this.#intAfterComma()] };
      case 'ip4': return { type: 'ipoint4', value: [this.#int(), this.#intAfterComma(), this.#intAfterComma(), this.#intAfterComma()] };
      case 'c': {
        const [r, g, b] = [this.#int(), this.#intAfterComma(), this.#intAfterComma()];
        const a = this.#take(',') ? this.#int() : 255;
        if ([r, g, b, a].some((value) => value < 0 || value > 255)) this.#fail('Invalid color channel');
        return { type: 'color', value: ((a << 24) | (r << 16) | (g << 8) | b) >>> 0 };
      }
      case 'm': {
        const value: number[] = [];
        this.#expect('[');
        for (let row = 0; row < 4; row += 1) {
          this.#expect('[');
          value.push(...this.#row());
          this.#expect(']');
          if (row < 3) this.#take(',');
        }
        this.#expect(']');
        return { type: 'matrix', value };
      }
      default: return this.#fail('Unknown BLK type');
    }
  }

  #row(): [number, number, number] {
    return [this.#real(), this.#realAfterComma(), this.#realAfterComma()];
  }

  #realAfterComma(): number {
    this.#expect(',');
    return this.#real();
  }

  #intAfterComma(): number {
    this.#expect(',');
    return this.#int();
  }

  #int(): number {
    return Number(this.#integer(32));
  }

  #integer(bits: number): bigint {
    const token = this.#word();
    if (!/^[+-]?(?:\d+|0x[\da-f]+)$/i.test(token)) this.#fail('Invalid integer');
    const negative = token.startsWith('-');
    const magnitude = BigInt(token.replace(/^[+-]/, ''));
    const value = negative ? -magnitude : magnitude;
    const limit = 1n << BigInt(bits - 1);
    if (value < -limit || value >= limit) this.#fail('Integer outside its BLK type');
    return value;
  }

  #real(): number {
    const token = this.#word();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(token)) this.#fail('Invalid real number');
    const value = Number(token);
    if (!Number.isFinite(Math.fround(value))) this.#fail('Real number out of range');
    return value;
  }

  #word(): string {
    this.#space();
    const quote = this.#text[this.#at];
    if (quote === '"' || quote === "'") {
      this.#at += 1;
      let output = '';
      while (this.#at < this.#text.length) {
        const char = this.#text[this.#at++]!;
        if (char === quote) return output;
        if (char !== '~') {
          output += char;
          continue;
        }
        const next = this.#text[this.#at++];
        if (next === undefined) this.#fail('Incomplete string escape');
        output += next === 'n' ? '\n' : next === 'r' ? '\r' : next === 't' ? '\t' : next;
      }
      return this.#fail('Unclosed string');
    }
    const start = this.#at;
    while (this.#at < this.#text.length && !/[\s:={};,\[\]]/.test(this.#text[this.#at]!) &&
           !this.#text.startsWith('//', this.#at) && !this.#text.startsWith('/*', this.#at)) this.#at += 1;
    if (this.#at === start) this.#fail('Expected a name or value');
    return this.#text.slice(start, this.#at);
  }

  #take(char: string): boolean {
    this.#space();
    if (this.#text[this.#at] !== char) return false;
    this.#at += 1;
    return true;
  }

  #expect(char: string): void {
    if (!this.#take(char)) this.#fail('Expected ' + char);
  }

  #space(): void {
    for (;;) {
      const char = this.#text[this.#at] ?? '';
      if (/[\s;]/.test(char)) this.#at += 1;
      else if (this.#text.startsWith('//', this.#at)) {
        const end = this.#text.indexOf('\n', this.#at + 2);
        this.#at = end === -1 ? this.#text.length : end + 1;
      } else if (this.#text.startsWith('/*', this.#at)) {
        const end = this.#text.indexOf('*/', this.#at + 2);
        if (end === -1) this.#fail('Unclosed comment');
        this.#at = end + 2;
      } else return;
    }
  }

  #fail(message: string): never {
    const line = this.#text.slice(0, this.#at).split('\n').length;
    throw new Error(`${message} (line ${line})`);
  }
}
