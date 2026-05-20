import { parseJson } from '../json/parse';
import { type Result, err, ok } from '../types/result';

import type { ConvertError } from './to-typescript';

/** Configuration for `jsonToZodSchema`. */
export type ToZodConfig = {
  schemaName: string;
  /** Whether to wrap the schema in `export ` so it can be imported. */
  withExport: boolean;
};

/**
 * Generate a Zod schema inferred from a sample JSON value.
 *
 * @param jsonText - JSON sample to infer from.
 * @param config - Variable name and export flag.
 * @returns A Result whose ok value is the TypeScript source declaring the Zod schema, or a ConvertError when the input is invalid JSON or the generator fails.
 * @example
 * const r = await jsonToZodSchema('{"id":1}', { schemaName: 'User', withExport: true });
 */
export async function jsonToZodSchema(
  jsonText: string,
  config: ToZodConfig,
): Promise<Result<string, ConvertError>> {
  const parsed = parseJson(jsonText);
  if (!parsed.ok) {
    return err({ kind: 'data', message: parsed.error.message });
  }
  try {
    const mod = await import('json-to-zod');
    const code = mod.jsonToZod(parsed.value, config.schemaName, config.withExport);
    return ok(code);
  } catch (e) {
    if (e instanceof Error) {
      return err({ kind: 'convert', message: e.message });
    }
    return err({ kind: 'convert', message: 'Conversion failed' });
  }
}
