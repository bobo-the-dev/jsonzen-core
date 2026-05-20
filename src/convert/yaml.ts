import { parse as yamlParse, stringify as yamlStringify } from 'yaml';

import { parseJson } from '../json/parse';
import { MAX_YAML_ALIAS_COUNT, MAX_YAML_BYTES } from '../limits';
import { type Result, err, ok } from '../types/result';

import type { ConvertError } from './to-typescript';

/**
 * JSON ↔ YAML conversion. The same `YamlConfig` drives both directions;
 * flags only relevant to one direction are ignored on the other.
 */

/** Direction discriminator passed to the bidirectional YAML entry point. */
export type YamlDirection = 'json-to-yaml' | 'yaml-to-json';

/** Configuration for `jsonToYaml` and `yamlToJson`. */
export type YamlConfig = {
  /** Spaces per indentation level when emitting YAML. */

  indent: 2 | 4;
  /** Sort keys alphabetically when emitting YAML. */
  sortKeys: boolean;
  /** Emit `---` document marker at the top of YAML output. */
  documentMarker: boolean;
};

/**
 * Convert a JSON document to YAML.
 *
 * @param jsonText - JSON source to convert.
 * @param config - Indent, sort, and document-marker options.
 * @returns A Result whose ok value is the YAML text, or a ConvertError when the input is invalid JSON.
 * @example
 * const r = jsonToYaml('{"a":1}', { indent: 2, sortKeys: false, documentMarker: false });
 */
export function jsonToYaml(jsonText: string, config: YamlConfig): Result<string, ConvertError> {
  const parsed = parseJson(jsonText);
  if (!parsed.ok) {
    return err({ kind: 'data', message: parsed.error.message });
  }
  // yaml.stringify on plain JSON values is total; any thrown error here would
  // be a library bug, not user input. We don't catch it so it surfaces in dev.
  const body = yamlStringify(parsed.value, {
    indent: config.indent,
    sortMapEntries: config.sortKeys,
  });
  const out = config.documentMarker ? `---\n${body}` : body;
  return ok(out);
}

/**
 * Convert a YAML document to a pretty-printed JSON string.
 *
 * @param yamlText - YAML source to convert.
 * @param _config - Accepted for API symmetry with `jsonToYaml`; currently unused.
 * @returns A Result whose ok value is the JSON text, or a ConvertError when the input is empty, exceeds the byte cap, or fails to parse.
 * @example
 * const r = yamlToJson('a: 1\n', { indent: 2, sortKeys: false, documentMarker: false });
 */
export function yamlToJson(yamlText: string, _config: YamlConfig): Result<string, ConvertError> {
  if (yamlText.trim().length === 0) {
    return err({ kind: 'data', message: 'YAML input is empty.' });
  }
  // Pre-parse byte cap. yaml@2 accepts arbitrary nesting + alias expansion;
  // a 1 MiB anchor-bombed payload can otherwise hang the worker.
  if (yamlText.length > MAX_YAML_BYTES) {
    const bytes = new TextEncoder().encode(yamlText).length;
    if (bytes > MAX_YAML_BYTES) {
      return err({
        kind: 'data',
        message: `YAML input is ${(bytes / 1024 / 1024).toFixed(1)} MB. Parser cap is ${(MAX_YAML_BYTES / 1024 / 1024).toFixed(0)} MB — trim the input.`,
      });
    }
  }
  try {
    const value: unknown = yamlParse(yamlText, { maxAliasCount: MAX_YAML_ALIAS_COUNT });
    return ok(`${JSON.stringify(value, null, 2)}\n`);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Conversion failed';
    return err({ kind: 'data', message });
  }
}
