import { describe, expect, it } from 'vitest';

import { pathToJmesPath, pathToJsonPath } from '../../src/query/path-builder';

describe('pathToJsonPath', () => {
  it('returns $ for an empty path', () => {
    expect(pathToJsonPath([])).toBe('$');
  });

  it('uses dot syntax for safe identifiers', () => {
    expect(pathToJsonPath(['users', 'name'])).toBe('$.users.name');
  });

  it('uses bracket index for numbers', () => {
    expect(pathToJsonPath(['users', 0, 'name'])).toBe('$.users[0].name');
  });

  it('bracket-quotes keys with spaces or hyphens', () => {
    expect(pathToJsonPath(['user-data'])).toBe("$['user-data']");
    expect(pathToJsonPath(['hello world'])).toBe("$['hello world']");
  });

  it('escapes embedded single quotes and backslashes', () => {
    expect(pathToJsonPath(["it's"])).toBe("$['it\\'s']");
    expect(pathToJsonPath(['back\\slash'])).toBe("$['back\\\\slash']");
  });

  it('handles digit-leading keys (not valid identifiers)', () => {
    expect(pathToJsonPath(['1stChoice'])).toBe("$['1stChoice']");
  });
});

describe('pathToJmesPath', () => {
  it('returns @ for an empty path (current node)', () => {
    expect(pathToJmesPath([])).toBe('@');
  });

  it('uses dot syntax between identifiers', () => {
    expect(pathToJmesPath(['users', 'name'])).toBe('users.name');
  });

  it('uses bracket index for numbers', () => {
    expect(pathToJmesPath(['users', 0, 'name'])).toBe('users[0].name');
  });

  it('starts with a bracket when path begins with an array index', () => {
    expect(pathToJmesPath([0, 'name'])).toBe('[0].name');
  });

  it('double-quotes keys with spaces or hyphens', () => {
    expect(pathToJmesPath(['users', 'first name'])).toBe('users."first name"');
  });

  it('escapes embedded double quotes and backslashes', () => {
    expect(pathToJmesPath(['say "hi"'])).toBe('"say \\"hi\\""');
    expect(pathToJmesPath(['back\\slash'])).toBe('"back\\\\slash"');
  });
});
