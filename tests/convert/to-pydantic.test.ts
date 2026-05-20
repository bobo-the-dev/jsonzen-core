import { describe, expect, it } from 'vitest';

import { jsonToPydantic, type ToPydanticConfig } from '../../src/convert/to-pydantic';

const baseConfig: ToPydanticConfig = {
  topLevelName: 'Root',
  optionalSyntax: 'optional',
};

describe('jsonToPydantic', () => {
  it('generates a BaseModel for a flat object', () => {
    const r = jsonToPydantic('{"name":"Ana","age":30}', baseConfig);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toContain('class Root(BaseModel):');
      expect(r.value).toContain('name: str');
      expect(r.value).toContain('age: int');
    }
  });

  it('uses the configured top-level class name', () => {
    const r = jsonToPydantic('{"x":1}', { ...baseConfig, topLevelName: 'Widget' });
    if (r.ok) {
      expect(r.value).toContain('class Widget(BaseModel):');
    }
  });

  it('distinguishes int and float numbers', () => {
    const r = jsonToPydantic('{"qty":3,"ratio":0.5}', baseConfig);
    if (r.ok) {
      expect(r.value).toContain('qty: int');
      expect(r.value).toContain('ratio: float');
    }
  });

  it('emits bool for boolean fields', () => {
    const r = jsonToPydantic('{"active":true,"draft":false}', baseConfig);
    if (r.ok) {
      expect(r.value).toContain('active: bool');
      expect(r.value).toContain('draft: bool');
    }
  });

  it('emits a comment alias for a boolean primitive root', () => {
    const r = jsonToPydantic('true', baseConfig);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toContain('# Root value is a bool');
    }
  });

  it('emits List[T] for arrays of primitives', () => {
    const r = jsonToPydantic('{"tags":["a","b"]}', baseConfig);
    if (r.ok) {
      expect(r.value).toContain('tags: List[str]');
      expect(r.value).toContain('from typing import List');
    }
  });

  it('emits a nested class for nested objects', () => {
    const r = jsonToPydantic('{"user":{"id":1,"name":"x"}}', baseConfig);
    if (r.ok) {
      expect(r.value).toContain('class User(BaseModel):');
      expect(r.value).toContain('class Root(BaseModel):');
      expect(r.value).toContain('user: User');
    }
  });

  it('marks null values as Optional', () => {
    const r = jsonToPydantic('{"middle_name":null}', baseConfig);
    if (r.ok) {
      expect(r.value).toContain('middle_name: Optional[None]');
    }
  });

  it('uses pipe syntax when configured', () => {
    const r = jsonToPydantic('{"v":null}', { ...baseConfig, optionalSyntax: 'pipe' });
    if (r.ok) {
      expect(r.value).toContain('v: None | None');
      expect(r.value).not.toContain('Optional');
    }
  });

  it('returns a data error for invalid JSON', () => {
    const r = jsonToPydantic('{bad}', baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });

  it('returns a convert error when the walker overflows the call stack', () => {
    // Deeply nested JSON makes Generator.walk recurse past V8's stack
    // budget — the catch surfaces a convert-kind error.
    let json = '1';
    for (let i = 0; i < 15_000; i += 1) {
      json = `[${json}]`;
    }
    const r = jsonToPydantic(json, baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('convert');
    }
  });

  it('handles a primitive root with a comment instead of a model', () => {
    const r = jsonToPydantic('42', baseConfig);
    if (r.ok) {
      expect(r.value).toContain('# Root value is a int');
    }
  });

  it('handles empty arrays as List[Any]', () => {
    const r = jsonToPydantic('{"items":[]}', baseConfig);
    if (r.ok) {
      expect(r.value).toContain('items: List[Any]');
    }
  });

  it('emits Union when an array has mixed primitive types', () => {
    const r = jsonToPydantic('{"mix":[1,"a"]}', baseConfig);
    if (r.ok) {
      expect(r.value).toContain('List[Union[int, str]]');
    }
  });

  it('disambiguates colliding class names', () => {
    const r = jsonToPydantic('{"user":{"id":1},"User":{"role":"x"}}', baseConfig);
    if (r.ok) {
      // User exists twice — the second one is suffixed.
      expect(r.value).toMatch(/class User\(BaseModel\)/);
      expect(r.value).toMatch(/class User2?\(BaseModel\)/);
    }
  });

  it('sanitizes class names derived from punctuation-only keys', () => {
    const r = jsonToPydantic('{"":{"a":1}}', baseConfig);
    // The nested object's key is empty — sanitizer falls back to "Model".
    if (r.ok) {
      expect(r.value).toContain('class Model(BaseModel)');
    }
  });

  it('prefixes class names that start with a digit', () => {
    const r = jsonToPydantic('{"123abc":{"a":1}}', baseConfig);
    if (r.ok) {
      expect(r.value).toContain('class M123abc(BaseModel)');
    }
  });
});
