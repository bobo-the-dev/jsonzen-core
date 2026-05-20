import Ajv, { type ErrorObject, type Options as AjvOptions } from 'ajv';
import Ajv2019 from 'ajv/dist/2019.js';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

import { MAX_SCHEMA_DEPTH, MAX_SCHEMA_NODES } from '../limits';
import { type Result, err, ok } from '../types/result';

import { parseJson } from './parse';

import type { ValidateConfig } from '../config/types';

// Ajv's default class only knows draft-07. Schemas declaring
// `$schema: "…/2019-09/schema"` need `Ajv2019`; `…/2020-12/schema` needs
// `Ajv2020`. Without the right constructor, compile() rejects with
// "no schema with key or ref ../2020-12/schema". We pick the constructor
// at compile time from the schema header so older draft-07 schemas keep
// working transparently and newer ones validate as their author intended.
const DRAFT_2020_HEADER = /draft[/-]2020-12/i;
const DRAFT_2019_HEADER = /draft[/-]2019-09/i;

type AjvCtor = typeof Ajv | typeof Ajv2019 | typeof Ajv2020;

function pickAjvClass(schema: unknown): AjvCtor {
  if (typeof schema !== 'object' || schema === null) {
    return Ajv;
  }
  const header = (schema as { $schema?: unknown }).$schema;
  if (typeof header !== 'string') {
    return Ajv;
  }
  if (DRAFT_2020_HEADER.test(header)) {
    return Ajv2020;
  }
  if (DRAFT_2019_HEADER.test(header)) {
    return Ajv2019;
  }
  return Ajv;
}

/** One Ajv error mapped onto a JSDoc-stable shape. */
export type ValidationError = {
  instancePath: string;
  schemaPath: string;
  keyword: string;
  message: string;
  params: Record<string, unknown>;
};

/** Result of running data against a compiled schema. */
export type ValidateResult = {
  valid: boolean;
  errors: ValidationError[];
};

/** Error returned by `validateJson` when an input could not be parsed or the schema could not be compiled. */
export type ValidateInputError = {
  kind: 'data' | 'schema';
  message: string;
  line?: number;
  column?: number;
};

const DEFAULT_CONFIG: ValidateConfig = {
  mode: 'all-errors',
  strict: false,
  coerceTypes: false,
  useDefaults: false,
  verbose: false,
};

// Cache compiled Ajv instances by (constructor, config) tuple. Most users
// don't change config often; this avoids re-creating Ajv on every keystroke.
// The cache key includes the Ajv class identity so a 2020-12 schema can't
// fall back to a draft-07 Ajv that happens to share a config hash.
const ajvCache = new Map<string, Ajv>();

function classKeyFor(AjvCtor: AjvCtor): string {
  if (AjvCtor === Ajv2020) {
    return '2020';
  }
  if (AjvCtor === Ajv2019) {
    return '2019';
  }
  return '07';
}

function getAjv(config: ValidateConfig, AjvCtor: AjvCtor): Ajv {
  const classKey = classKeyFor(AjvCtor);
  const key = `${classKey}:${JSON.stringify(config)}`;
  const cached = ajvCache.get(key);
  if (cached) {
    return cached;
  }
  const opts: AjvOptions = {
    allErrors: config.mode === 'all-errors',
    strict: config.strict,
    coerceTypes: config.coerceTypes,
    useDefaults: config.useDefaults,
    verbose: config.verbose,
    validateFormats: true,
  };
  const instance = new AjvCtor(opts);
  addFormats(instance);
  ajvCache.set(key, instance);
  return instance;
}

/**
 * Validate a JSON document against a JSON Schema using Ajv.
 *
 * @param dataText - JSON document to validate.
 * @param schemaText - JSON Schema document (draft-07, 2019-09, or 2020-12).
 * @param config - Ajv mode and option flags.
 * @returns A Result whose ok value reports `valid` plus any per-keyword errors, or a ValidateInputError when either input fails to parse or the schema cannot be compiled.
 * @example
 * const r = validateJson('{"a":1}', '{"type":"object"}');
 * if (r.ok) {
 *   console.log(r.value.valid);
 * }
 */
export function validateJson(
  dataText: string,
  schemaText: string,
  config: ValidateConfig = DEFAULT_CONFIG,
): Result<ValidateResult, ValidateInputError> {
  const data = parseJson(dataText);
  if (!data.ok) {
    return err({
      kind: 'data',
      message: data.error.message,
      line: data.error.line,
      column: data.error.column,
    });
  }
  const schema = parseJson(schemaText);
  if (!schema.ok) {
    return err({
      kind: 'schema',
      message: schema.error.message,
      line: schema.error.line,
      column: schema.error.column,
    });
  }
  const ajv = getAjv(config, pickAjvClass(schema.value));
  const compiled = compileSchema(ajv, schema.value);
  if (!compiled.ok) {
    return err({ kind: 'schema', message: compiled.error });
  }
  const validate = compiled.value;
  const valid = validate(data.value);
  const errors = (validate.errors ?? []).map(toValidationError);
  return ok({ valid: Boolean(valid), errors });
}

function compileSchema(ajv: Ajv, schema: unknown): Result<ReturnType<Ajv['compile']>, string> {
  if (!isAjvSchema(schema)) {
    return err('Schema must be a JSON object or boolean.');
  }
  // Bound depth + node count BEFORE handing the schema to Ajv. A
  // pathological schema (deeply nested allOf/anyOf/oneOf) can otherwise
  // hang ajv.compile for seconds and lock the worker.
  const sized = measureSchema(schema);
  if (sized.depth > MAX_SCHEMA_DEPTH) {
    return err(
      `Schema nesting depth ${String(sized.depth)} exceeds the ${String(MAX_SCHEMA_DEPTH)} limit. Flatten allOf / anyOf / oneOf chains.`,
    );
  }
  if (sized.nodes > MAX_SCHEMA_NODES) {
    return err(
      `Schema has ${String(sized.nodes)} nodes; the limit is ${String(MAX_SCHEMA_NODES)}. Trim the schema.`,
    );
  }
  try {
    return ok(ajv.compile(schema));
  } catch (e) {
    if (e instanceof Error) {
      return err(e.message);
    }
    return err('Failed to compile schema');
  }
}

function isAjvSchema(value: unknown): value is object | boolean {
  if (typeof value === 'boolean') {
    return true;
  }
  return typeof value === 'object' && value !== null;
}

type MeasureFrame = { value: unknown; depth: number };

// Walk a JSON-Schema-shaped value and report its max nesting depth and total
// node count. Bails as soon as either limit is exceeded so a giant schema
// doesn't burn time before being rejected.
function measureSchema(root: unknown): { depth: number; nodes: number } {
  let nodes = 0;
  let maxDepth = 0;
  const stack: MeasureFrame[] = [{ value: root, depth: 1 }];
  while (stack.length > 0) {
    const next = stack.pop();
    if (next === undefined) {
      break;
    }
    nodes += 1;
    if (next.depth > maxDepth) {
      maxDepth = next.depth;
    }
    if (nodes > MAX_SCHEMA_NODES || maxDepth > MAX_SCHEMA_DEPTH) {
      return { depth: maxDepth, nodes };
    }
    pushChildren(stack, next);
  }
  return { depth: maxDepth, nodes };
}

function pushChildren(stack: MeasureFrame[], frame: MeasureFrame): void {
  const { value, depth } = frame;
  if (Array.isArray(value)) {
    for (const item of value) {
      stack.push({ value: item, depth: depth + 1 });
    }
    return;
  }
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value as Record<string, unknown>)) {
      stack.push({ value: child, depth: depth + 1 });
    }
  }
}

function toValidationError(e: ErrorObject): ValidationError {
  return {
    instancePath: e.instancePath,
    schemaPath: e.schemaPath,
    keyword: e.keyword,
    message: e.message ?? 'Validation failed',
    params: e.params as Record<string, unknown>,
  };
}
