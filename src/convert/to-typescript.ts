import { parseJson } from '../json/parse';
import { type Result, err, ok } from '../types/result';

/** Configuration for `jsonToTypeScript`. */
export type ToTypeScriptConfig = {
  topLevelName: string;
  /** Use `type` aliases or `interface` declarations. */
  preferInterface: boolean;
  /** Use `?: T` vs `: T | undefined` for optional fields. */
  questionMarkOptional: boolean;
};

/** Shared error shape used by every `jsonTo*` converter. */
export type ConvertError = {
  kind: 'data' | 'convert';
  message: string;
};

/**
 * Generate TypeScript type definitions inferred from a sample JSON value.
 *
 * @param jsonText - JSON sample to infer from.
 * @param config - Top-level type name, declaration flavour, and optional-field syntax.
 * @returns A Result whose ok value is the TypeScript source, or a ConvertError when the input is invalid JSON or quicktype fails.
 * @example
 * const r = await jsonToTypeScript('{"id":1}', {
 *   topLevelName: 'Root', preferInterface: false, questionMarkOptional: true,
 * });
 */
export async function jsonToTypeScript(
  jsonText: string,
  config: ToTypeScriptConfig,
): Promise<Result<string, ConvertError>> {
  const parsed = parseJson(jsonText);
  if (!parsed.ok) {
    return err({ kind: 'data', message: parsed.error.message });
  }
  // Import the submodules directly instead of `quicktype-core`'s index — its
  // top-level barrel re-exports NodeIO, which does `require('node:fs')` and
  // breaks Turbopack's browser bundle (webpack's resolve.fallback masks it in
  // production but Turbopack ignores webpack config). The `.js` extension is
  // required for Node ESM resolution from the published @jsonzen/core build.
  const { quicktype } = await import('quicktype-core/dist/Run.js');
  const { InputData, jsonInputForTargetLanguage } =
    await import('quicktype-core/dist/input/Inputs.js');
  const jsonInput = jsonInputForTargetLanguage('typescript');
  try {
    await jsonInput.addSource({
      name: config.topLevelName,
      samples: [JSON.stringify(parsed.value)],
    });
  } catch (e) {
    return err({ kind: 'convert', message: messageOf(e) });
  }
  const inputData = new InputData();
  inputData.addInput(jsonInput);
  try {
    const { lines } = await quicktype({
      inputData,
      lang: 'typescript',
      rendererOptions: {
        'just-types': 'true',
        'prefer-types': config.preferInterface ? 'false' : 'true',
        'prefer-unions': 'true',
        'nice-property-names': 'true',
      },
    });
    return ok(lines.join('\n'));
  } catch (e) {
    return err({ kind: 'convert', message: messageOf(e) });
  }
}

function messageOf(e: unknown): string {
  if (e instanceof Error) {
    return e.message;
  }
  return 'Conversion failed';
}
