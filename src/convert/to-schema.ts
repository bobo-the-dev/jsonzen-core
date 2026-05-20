/**
 * JSON → JSON Schema (Draft 2020-12) inference.
 *
 * Walks a sample value and produces a schema that describes it. For arrays of
 * objects, the schemas of all items are merged so the `items` schema accepts
 * every observed shape. Optional fields are detected by recording which keys
 * appear in some items but not all.
 *
 * Out of scope: format detection beyond `date-time`, regex pattern inference,
 * enum collection across siblings — these are explicit opt-ins in real
 * schema-writing workflows and we don't guess.
 */

import { parseJson } from '../json/parse';
import { type Result, err, ok } from '../types/result';

import type { ConvertError } from './to-typescript';

/** Configuration for `jsonToSchema`. */
export type ToSchemaConfig = {
  /** Schema draft URL emitted in the `$schema` field. */
  draft: '2020-12' | '07';
  /** Add `title` to nested object schemas (derived from the parent key). */
  includeTitles: boolean;
  /** Mark every observed field as `required`. */
  markRequired: boolean;
};

type JsonSchema = Record<string, unknown>;

const SCHEMA_URL: Record<ToSchemaConfig['draft'], string> = {
  '2020-12': 'https://json-schema.org/draft/2020-12/schema',
  '07': 'http://json-schema.org/draft-07/schema#',
};

const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/;

/**
 * Infer a JSON Schema document that describes the given sample JSON value.
 *
 * @param jsonText - JSON sample to infer from.
 * @param config - Draft version and title/required emission flags.
 * @returns A Result whose ok value is the pretty-printed schema, or a ConvertError when the input is invalid JSON.
 * @example
 * const r = jsonToSchema('[{"id":1}]', {
 *   draft: '2020-12', includeTitles: false, markRequired: true,
 * });
 */
export function jsonToSchema(
  jsonText: string,
  config: ToSchemaConfig,
): Result<string, ConvertError> {
  const parsed = parseJson(jsonText);
  if (!parsed.ok) {
    return err({ kind: 'data', message: parsed.error.message });
  }
  try {
    const body = inferSchema(parsed.value, config, undefined);
    const schema: JsonSchema = { $schema: SCHEMA_URL[config.draft], ...body };
    return ok(`${JSON.stringify(schema, null, 2)}\n`);
  } catch (e) {
    if (e instanceof Error) {
      return err({ kind: 'convert', message: e.message });
    }
    return err({ kind: 'convert', message: 'Conversion failed' });
  }
}

function inferSchema(
  value: unknown,
  config: ToSchemaConfig,
  parentKey: string | undefined,
): JsonSchema {
  if (value === null) {
    return { type: 'null' };
  }
  if (Array.isArray(value)) {
    return inferArray(value, config);
  }
  if (typeof value === 'object') {
    return inferObject(value as Record<string, unknown>, config, parentKey);
  }
  return inferPrimitive(value);
}

function inferPrimitive(value: unknown): JsonSchema {
  if (typeof value === 'string') {
    return ISO_DATETIME.test(value) ? { type: 'string', format: 'date-time' } : { type: 'string' };
  }
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { type: 'integer' } : { type: 'number' };
  }
  if (typeof value === 'boolean') {
    return { type: 'boolean' };
  }
  return {};
}

function inferArray(value: readonly unknown[], config: ToSchemaConfig): JsonSchema {
  if (value.length === 0) {
    return { type: 'array' };
  }
  const itemSchemas = value.map((v) => inferSchema(v, config, undefined));
  const merged = mergeSchemas(itemSchemas);
  return { type: 'array', items: merged };
}

function inferObject(
  value: Record<string, unknown>,
  config: ToSchemaConfig,
  parentKey: string | undefined,
): JsonSchema {
  const properties: Record<string, JsonSchema> = {};
  for (const [k, v] of Object.entries(value)) {
    properties[k] = inferSchema(v, config, k);
  }
  const schema: JsonSchema = { type: 'object', properties };
  if (config.markRequired) {
    schema.required = Object.keys(value);
  }
  if (config.includeTitles && parentKey !== undefined) {
    schema.title = parentKey;
  }
  return schema;
}

/**
 * Merge a set of sibling schemas into one that accepts all of them. If they're
 * all the same shape we return that shape; otherwise we wrap them in `oneOf`.
 */
function mergeSchemas(schemas: readonly JsonSchema[]): JsonSchema {
  // Callers only pass schemas derived from a non-empty array, so schemas[0]
  // is always defined.
  const first = schemas[0] ?? {};
  if (schemas.every((s) => deepEqualJson(s, first))) {
    return first;
  }
  if (schemas.every((s) => s.type === 'object')) {
    return mergeObjectSchemas(schemas);
  }
  return { oneOf: dedupeSchemas(schemas) };
}

function mergeObjectSchemas(schemas: readonly JsonSchema[]): JsonSchema {
  const { propsByKey, presentByKey } = collectObjectProps(schemas);
  const mergedProps: Record<string, JsonSchema> = {};
  const required: string[] = [];
  for (const [k, list] of Object.entries(propsByKey)) {
    mergedProps[k] = mergeSchemas(list);
    if ((presentByKey[k] ?? 0) === schemas.length) {
      required.push(k);
    }
  }
  const out: JsonSchema = { type: 'object', properties: mergedProps };
  if (required.length > 0) {
    out.required = required;
  }
  return out;
}

function collectObjectProps(schemas: readonly JsonSchema[]): {
  propsByKey: Record<string, JsonSchema[]>;
  presentByKey: Record<string, number>;
} {
  const propsByKey: Record<string, JsonSchema[]> = {};
  const presentByKey: Record<string, number> = {};
  for (const s of schemas) {
    const props = (s.properties ?? {}) as Record<string, JsonSchema>;
    for (const [k, v] of Object.entries(props)) {
      propsByKey[k] ??= [];
      propsByKey[k].push(v);
      presentByKey[k] = (presentByKey[k] ?? 0) + 1;
    }
  }
  return { propsByKey, presentByKey };
}

function dedupeSchemas(schemas: readonly JsonSchema[]): JsonSchema[] {
  const seen: string[] = [];
  const out: JsonSchema[] = [];
  for (const s of schemas) {
    const key = JSON.stringify(s);
    if (!seen.includes(key)) {
      seen.push(key);
      out.push(s);
    }
  }
  return out;
}

function deepEqualJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
