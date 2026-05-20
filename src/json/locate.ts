/**
 * Position-tracking JSON parser. For each value in the source text, records the
 * start/end line+column so callers can map a JSON Pointer to a Monaco range.
 *
 * Lines and columns are both 1-based.
 *
 * This intentionally re-parses instead of decorating `JSON.parse` because
 * `JSON.parse` exposes no position info. Performance is fine for editor-sized
 * inputs (we already cap shareable payloads at 32 KB).
 */

/** 1-based start/end position of a token in source text. */
export type Position = {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
};

/** Map from JSON Pointer (`''` for root) to the position of the value in the source text. */
export type PointerLocations = Map<string, Position>;

/**
 * Editor decoration — a ranged annotation with a semantic variant. Lives in
 * `lib/` (no React) so the diff logic can produce it without depending on the
 * editor component.
 */
export type EditorDecoration = Position & {
  variant: 'added' | 'removed' | 'modified';
};

const QUOTE = '"';
const HEX_DIGITS = 4;
const HEX_RADIX = 16;

const ESCAPE_TABLE: Record<string, string> = {
  '"': '"',
  '\\': '\\',
  '/': '/',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
};

/**
 * Parse a JSON document and return a map from every JSON Pointer to its source position.
 *
 * @param text - JSON source text.
 * @returns A `PointerLocations` map keyed by JSON Pointer (root is `''`).
 */
export function locateJsonPointers(text: string): PointerLocations {
  const parser = new LocatingParser(text);
  parser.parse();
  return parser.locations;
}

class LocatingParser {
  readonly locations: PointerLocations = new Map();
  private i = 0;
  private line = 1;
  private col = 1;

  constructor(private readonly text: string) {}

  parse(): void {
    this.skipWs();
    if (this.i >= this.text.length) {
      return;
    }
    this.parseValue('');
  }

  private parseValue(pointer: string): void {
    this.skipWs();
    const start = this.pos();
    const c = this.text[this.i];
    if (c === '{') {
      this.parseObject(pointer);
    } else if (c === '[') {
      this.parseArray(pointer);
    } else if (c === QUOTE) {
      this.parseString();
    } else {
      this.parseLiteral();
    }
    this.locations.set(pointer, {
      startLine: start.line,
      startColumn: start.column,
      endLine: this.line,
      endColumn: this.col,
    });
  }

  private parseObject(pointer: string): void {
    this.advance(); // consume {
    this.skipWs();
    if (this.text[this.i] === '}') {
      this.advance();
      return;
    }
    while (this.i < this.text.length) {
      this.skipWs();
      if (this.text[this.i] !== QUOTE) {
        this.bail('Expected string key.');
      }
      const key = this.readString();
      const childPointer = `${pointer}/${escapePointer(key)}`;
      this.skipWs();
      if (this.text[this.i] !== ':') {
        this.bail('Expected colon.');
      }
      this.advance();
      this.parseValue(childPointer);
      this.skipWs();
      if (this.text[this.i] === ',') {
        this.advance();
        continue;
      }
      if (this.text[this.i] === '}') {
        this.advance();
        return;
      }
      this.bail('Expected , or }.');
    }
  }

  private parseArray(pointer: string): void {
    this.advance(); // consume [
    this.skipWs();
    if (this.text[this.i] === ']') {
      this.advance();
      return;
    }
    let index = 0;
    while (this.i < this.text.length) {
      const childPointer = `${pointer}/${String(index)}`;
      this.parseValue(childPointer);
      index++;
      this.skipWs();
      if (this.text[this.i] === ',') {
        this.advance();
        continue;
      }
      if (this.text[this.i] === ']') {
        this.advance();
        return;
      }
      this.bail('Expected , or ].');
    }
  }

  private parseString(): void {
    this.readString();
  }

  private readString(): string {
    if (this.text[this.i] !== QUOTE) {
      this.bail('Expected opening quote.');
    }
    this.advance();
    let out = '';
    while (this.i < this.text.length) {
      const c = this.text[this.i];
      if (c === QUOTE) {
        this.advance();
        return out;
      }
      if (c === '\\') {
        out += this.readEscape();
        continue;
      }
      out += c ?? '';
      this.advance();
    }
    this.bail('Unterminated string.');
  }

  private readEscape(): string {
    this.advance(); // consume backslash
    const c = this.text[this.i];
    this.advance();
    if (c === 'u') {
      return this.readUnicodeEscape();
    }
    return ESCAPE_TABLE[c ?? ''] ?? c ?? '';
  }

  private readUnicodeEscape(): string {
    const hex = this.text.slice(this.i, this.i + HEX_DIGITS);
    for (let k = 0; k < HEX_DIGITS; k++) {
      this.advance();
    }
    return String.fromCharCode(Number.parseInt(hex, HEX_RADIX));
  }

  private parseLiteral(): void {
    while (this.i < this.text.length) {
      const c = this.text[this.i] ?? '';
      if (c === ',' || c === '}' || c === ']' || isWhitespace(c)) {
        return;
      }
      this.advance();
    }
  }

  private skipWs(): void {
    while (this.i < this.text.length && isWhitespace(this.text[this.i] ?? '')) {
      this.advance();
    }
  }

  private advance(): void {
    const c = this.text[this.i];
    this.i++;
    if (c === '\n') {
      this.line++;
      this.col = 1;
    } else {
      this.col++;
    }
  }

  private pos(): { line: number; column: number } {
    return { line: this.line, column: this.col };
  }

  private bail(message: string): never {
    throw new LocateError(`${message} (line ${String(this.line)}, col ${String(this.col)})`);
  }
}

class LocateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LocateError';
  }
}

function isWhitespace(c: string): boolean {
  return c === ' ' || c === '\t' || c === '\n' || c === '\r';
}

function escapePointer(segment: string): string {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}
