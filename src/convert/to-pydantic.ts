/**
 * JSON → Pydantic v2 model generator. Walks a sample JSON value, infers a
 * shape for each object/array, and emits a `class Foo(BaseModel)` declaration
 * per distinct object type.
 *
 * No external dependency (quicktype targets Python dataclasses, not Pydantic).
 * The generator is intentionally simple — single-sample inference, optional
 * fields detected only when the same key is missing across array siblings.
 */

import { parseJson } from '../json/parse';
import { type Result, err, ok } from '../types/result';

import type { ConvertError } from './to-typescript';

/** Configuration for `jsonToPydantic`. */
export type ToPydanticConfig = {
  /** Name of the root model class. */
  topLevelName: string;
  /** Use `Optional[T]` (v1-friendly) or `T | None` (v2-only). */
  optionalSyntax: 'optional' | 'pipe';
};

type Field = { name: string; type: string; optional: boolean };
type ClassDef = { name: string; fields: Field[] };

class Generator {
  private classes: ClassDef[] = [];
  private usedNames = new Set<string>();

  constructor(private readonly config: ToPydanticConfig) {}

  walk(value: unknown, suggestedName: string): string {
    if (value === null) {
      return 'None';
    }
    if (Array.isArray(value)) {
      const item = inferArrayItemType(value, (v, i) =>
        this.walk(v, `${suggestedName}Item${i === 0 ? '' : String(i)}`),
      );
      return `List[${item}]`;
    }
    if (typeof value === 'object') {
      return this.emitClass(value as Record<string, unknown>, suggestedName);
    }
    if (typeof value === 'string') {
      return 'str';
    }
    if (typeof value === 'number') {
      return Number.isInteger(value) ? 'int' : 'float';
    }
    if (typeof value === 'boolean') {
      return 'bool';
    }
    return 'Any';
  }

  private emitClass(value: Record<string, unknown>, suggestedName: string): string {
    const className = this.uniqueClassName(suggestedName);
    const fields: Field[] = Object.entries(value).map(([key, v]) => {
      const fieldType = this.walk(v, capitalize(key));
      return { name: key, type: fieldType, optional: v === null };
    });
    this.classes.push({ name: className, fields });
    return className;
  }

  private uniqueClassName(suggested: string): string {
    let name = sanitizeClassName(suggested);
    let n = 2;
    while (this.usedNames.has(name)) {
      name = `${sanitizeClassName(suggested)}${String(n)}`;
      n++;
    }
    this.usedNames.add(name);
    return name;
  }

  render(): string {
    const usesList = this.classes.some((c) => c.fields.some((f) => f.type.startsWith('List[')));
    const usesOptional =
      this.config.optionalSyntax === 'optional' &&
      this.classes.some((c) => c.fields.some((f) => f.optional));
    const typing: string[] = [];
    if (usesList) {
      typing.push('List');
    }
    if (usesOptional) {
      typing.push('Optional');
    }
    const lines: string[] = ['from pydantic import BaseModel'];
    if (typing.length > 0) {
      lines.push(`from typing import ${typing.join(', ')}`);
    }
    lines.push('', ...this.classes.flatMap((c) => this.renderClass(c)));
    return `${lines.join('\n')}\n`;
  }

  private renderClass(def: ClassDef): string[] {
    if (def.fields.length === 0) {
      return [`class ${def.name}(BaseModel):`, '    pass', ''];
    }
    return [
      `class ${def.name}(BaseModel):`,
      ...def.fields.map((f) => `    ${f.name}: ${this.renderType(f)}`),
      '',
    ];
  }

  private renderType(field: Field): string {
    if (!field.optional) {
      return field.type;
    }
    if (this.config.optionalSyntax === 'pipe') {
      return `${field.type} | None`;
    }
    return `Optional[${field.type}]`;
  }
}

/**
 * Generate Pydantic v2 model classes inferred from a sample JSON value.
 *
 * @param jsonText - JSON sample to infer from.
 * @param config - Top-level class name and optional-syntax flavour.
 * @returns A Result whose ok value is the Python source, or a ConvertError when the input is invalid JSON or the generator fails.
 * @example
 * const r = jsonToPydantic('{"id":1,"name":"a"}', {
 *   topLevelName: 'User', optionalSyntax: 'pipe',
 * });
 */
export function jsonToPydantic(
  jsonText: string,
  config: ToPydanticConfig,
): Result<string, ConvertError> {
  const parsed = parseJson(jsonText);
  if (!parsed.ok) {
    return err({ kind: 'data', message: parsed.error.message });
  }
  try {
    const gen = new Generator(config);
    const rootType = gen.walk(parsed.value, config.topLevelName);
    // Primitive roots have no class — wrap with a trivial alias for clarity.
    if (!isClassName(rootType)) {
      return ok(`# Root value is a ${rootType}\n`);
    }
    return ok(gen.render());
  } catch (e) {
    if (e instanceof Error) {
      return err({ kind: 'convert', message: e.message });
    }
    return err({ kind: 'convert', message: 'Conversion failed' });
  }
}

function isClassName(t: string): boolean {
  return /^[A-Z][A-Za-z0-9]*$/.test(t);
}

function inferArrayItemType(
  arr: readonly unknown[],
  walkChild: (v: unknown, index: number) => string,
): string {
  if (arr.length === 0) {
    return 'Any';
  }
  const types = arr.map((v, i) => walkChild(v, i));
  const unique = Array.from(new Set(types));
  if (unique.length === 1) {
    return unique[0] ?? 'Any';
  }
  return `Union[${unique.join(', ')}]`;
}

function capitalize(s: string): string {
  if (s.length === 0) {
    return s;
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function sanitizeClassName(s: string): string {
  const cleaned = s.replace(/[^A-Za-z0-9_]/g, '');
  if (cleaned.length === 0) {
    return 'Model';
  }
  return /^[A-Za-z]/.test(cleaned) ? cleaned : `M${cleaned}`;
}
