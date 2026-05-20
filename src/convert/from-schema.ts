import { parseJson, type ParseError } from '../json/parse';
import { type Result, err, ok } from '../types/result';

/**
 * Generate realistic-looking JSON sample data from a JSON Schema.
 *
 * The inverse of `to-schema`. Useful for fixture authoring, API
 * contract demos, and "what does my schema look like in practice?"
 * exploration.
 *
 * Deterministic when given a `seed` — same seed + same schema → same
 * output. Uses a tiny mulberry32 PRNG (no new dep), Ajv is not
 * required since we only need the schema object shape.
 */

/** Options for `jsonFromSchema`. */
export type MockOptions = {
  /** RNG seed for deterministic output. Default is a random seed. */
  seed?: number;
  /** Array length floor when schema doesn't constrain it. Default 1. */
  arrayMinItems?: number;
  /** Array length ceiling when schema doesn't constrain it. Default 3. */
  arrayMaxItems?: number;
  /** Pretty-print indent for the output JSON. Default 2. */
  prettyIndent?: number;
  /** Recursion ceiling — cycles bail at this depth. Default 5. */
  maxDepth?: number;
};

/** Error returned from `jsonFromSchema`. */
export type FromSchemaError = {
  kind: 'parse-error' | 'unresolvable-schema';
  message: string;
};

type Schema = Record<string, unknown>;

const DEFAULT_OPTIONS = {
  seed: 0,
  arrayMinItems: 1,
  arrayMaxItems: 3,
  prettyIndent: 2,
  maxDepth: 5,
};

/**
 * Generate a sample JSON value that conforms to the given JSON Schema.
 *
 * @param schemaText - JSON-encoded schema document.
 * @param options - Seed and array/depth bounds. Defaults give a deterministic short example.
 * @returns A Result whose ok value is the pretty-printed sample JSON, or a FromSchemaError when the schema is unparseable or not a top-level object.
 * @example
 * const r = jsonFromSchema('{"type":"object","properties":{"id":{"type":"integer"}}}', { seed: 1 });
 */
export function jsonFromSchema(
  schemaText: string,
  options: MockOptions = {},
): Result<string, FromSchemaError> {
  const parsed = parseJson(schemaText);
  if (!parsed.ok) {
    return err({ kind: 'parse-error', message: parseToMessage(parsed.error) });
  }
  if (typeof parsed.value !== 'object' || parsed.value === null || Array.isArray(parsed.value)) {
    return err({
      kind: 'unresolvable-schema',
      message: 'Top-level schema must be a JSON object.',
    });
  }
  const opts = { ...DEFAULT_OPTIONS, ...options, seed: options.seed ?? randomSeed() };
  const root = parsed.value as Schema;
  const ctx: GenCtx = { root, rng: mulberry32(opts.seed), depth: 0, opts };
  return ok(JSON.stringify(generateFromSchema(root, ctx), null, opts.prettyIndent));
}

function parseToMessage(p: ParseError): string {
  return `${p.message} (line ${String(p.line)}, col ${String(p.column)})`;
}

type GenCtx = {
  root: Schema;
  rng: () => number;
  depth: number;
  opts: typeof DEFAULT_OPTIONS;
};

const KEYWORD_RESOLVERS: ((schema: Schema, ctx: GenCtx) => { value: unknown } | null)[] = [
  resolveConst,
  resolveRefKeyword,
  resolveEnum,
  resolveBranch,
];

function generateFromSchema(schema: Schema, ctx: GenCtx): unknown {
  if (ctx.depth > ctx.opts.maxDepth) {
    return null;
  }
  for (const resolver of KEYWORD_RESOLVERS) {
    const hit = resolver(schema, ctx);
    if (hit !== null) {
      return hit.value;
    }
  }
  return generateByType(pickType(schema, ctx.rng), schema, ctx);
}

function resolveConst(schema: Schema): { value: unknown } | null {
  return 'const' in schema ? { value: schema.const } : null;
}

function resolveRefKeyword(schema: Schema, ctx: GenCtx): { value: unknown } | null {
  if (typeof schema.$ref !== 'string') {
    return null;
  }
  const target = resolveRef(schema.$ref, ctx.root);
  return { value: target === null ? null : generateFromSchema(target, descend(ctx)) };
}

function resolveEnum(schema: Schema, ctx: GenCtx): { value: unknown } | null {
  if (!Array.isArray(schema.enum) || schema.enum.length === 0) {
    return null;
  }
  return { value: schema.enum[Math.floor(ctx.rng() * schema.enum.length)] };
}

function resolveBranch(schema: Schema, ctx: GenCtx): { value: unknown } | null {
  for (const key of ['oneOf', 'anyOf'] as const) {
    const branches = schema[key];
    if (Array.isArray(branches) && branches.length > 0 && isSchema(branches[0])) {
      return { value: generateFromSchema(branches[0], descend(ctx)) };
    }
  }
  return null;
}

function generateByType(type: string, schema: Schema, ctx: GenCtx): unknown {
  switch (type) {
    case 'string':
      return generateString(schema);
    case 'integer':
    case 'number':
      return generateNumber(schema, type === 'integer', ctx.rng);
    case 'boolean':
      return ctx.rng() < 0.5;
    case 'null':
      return null;
    case 'array':
      return generateArray(schema, ctx);
    case 'object':
      return generateObject(schema, ctx);
    default:
      return null;
  }
}

function descend(ctx: GenCtx): GenCtx {
  return { ...ctx, depth: ctx.depth + 1 };
}

function isSchema(x: unknown): x is Schema {
  return typeof x === 'object' && x !== null;
}

function pickType(schema: Schema, rng: () => number): string {
  const t = schema.type;
  if (typeof t === 'string') {
    return t;
  }
  if (Array.isArray(t) && t.length > 0) {
    const picked: unknown = t[Math.floor(rng() * t.length)];
    return typeof picked === 'string' ? picked : 'string';
  }
  if (isSchema(schema.properties) || schema.additionalProperties !== undefined) {
    return 'object';
  }
  if (isSchema(schema.items)) {
    return 'array';
  }
  return 'string';
}

const STRING_FORMAT_EXAMPLES: Record<string, string> = {
  email: 'user@example.com',
  'date-time': new Date(0).toISOString(),
  date: '1970-01-01',
  time: '00:00:00',
  uuid: '00000000-0000-4000-8000-000000000000',
  uri: 'https://example.com',
  url: 'https://example.com',
  hostname: 'example.com',
  ipv4: '127.0.0.1',
  ipv6: '::1',
};

function generateString(schema: Schema): string {
  const format = typeof schema.format === 'string' ? schema.format : '';
  const formatted = STRING_FORMAT_EXAMPLES[format];
  if (formatted !== undefined) {
    return formatted;
  }
  return applyLengthBounds('sample string', schema);
}

function applyLengthBounds(value: string, schema: Schema): string {
  const { minLength, maxLength } = schema;
  if (typeof minLength === 'number' && value.length < minLength) {
    return value.padEnd(minLength, 'x');
  }
  if (typeof maxLength === 'number' && value.length > maxLength) {
    return value.slice(0, Math.max(0, maxLength));
  }
  return value;
}

function generateNumber(schema: Schema, integer: boolean, rng: () => number): number {
  const min = typeof schema.minimum === 'number' ? schema.minimum : 0;
  const max = typeof schema.maximum === 'number' ? schema.maximum : min + 100;
  const raw = min + rng() * (max - min);
  return integer ? Math.floor(raw) : Number(raw.toFixed(2));
}

function generateArray(schema: Schema, ctx: GenCtx): unknown[] {
  const min = typeof schema.minItems === 'number' ? schema.minItems : ctx.opts.arrayMinItems;
  const max = typeof schema.maxItems === 'number' ? schema.maxItems : ctx.opts.arrayMaxItems;
  const length = Math.max(min, Math.min(max, Math.floor(min + ctx.rng() * (max - min + 1))));
  const itemSchema: Schema = isSchema(schema.items) ? schema.items : {};
  const child = descend(ctx);
  return Array.from({ length }, () => generateFromSchema(itemSchema, child));
}

function generateObject(schema: Schema, ctx: GenCtx): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const props = isSchema(schema.properties) ? (schema.properties as Record<string, unknown>) : {};
  const required = Array.isArray(schema.required) ? (schema.required as string[]) : [];
  for (const key of Object.keys(props)) {
    addProperty(out, key, props[key], required.includes(key), ctx);
  }
  for (const key of required) {
    if (!(key in out)) {
      out[key] = null;
    }
  }
  return out;
}

function addProperty(
  out: Record<string, unknown>,
  key: string,
  sub: unknown,
  required: boolean,
  ctx: GenCtx,
): void {
  if (!required && ctx.rng() < 0.5) {
    return;
  }
  if (isSchema(sub)) {
    out[key] = generateFromSchema(sub, descend(ctx));
  }
}

function resolveRef(ref: string, root: Schema): Schema | null {
  if (!ref.startsWith('#/')) {
    return null;
  }
  const segments = ref.slice(2).split('/');
  let cursor: unknown = root;
  for (const seg of segments) {
    const key = seg.replace(/~1/g, '/').replace(/~0/g, '~');
    if (typeof cursor !== 'object' || cursor === null) {
      return null;
    }
    cursor = (cursor as Record<string, unknown>)[key];
  }
  return isSchema(cursor) ? cursor : null;
}

// Mulberry32 — small, fast, deterministic PRNG. Returns floats in [0, 1).
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomSeed(): number {
  return Math.floor(Math.random() * 0xffffffff);
}
