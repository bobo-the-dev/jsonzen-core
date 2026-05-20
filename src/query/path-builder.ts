/**
 * Build a JSONPath or JMESPath query string from a structural path into a
 * JSON document. Object keys are strings; array indices are numbers; the
 * root path is the empty array.
 */

/** A single step in a structural path: object key (string) or array index (number). */
export type PathSegment = string | number;

/**
 * JS identifier rules for the bare-key form of JSONPath / JMESPath.
 * Anything else gets bracket-quoted. Conservative — we don't try to
 * support unicode identifiers because both query languages disagree on
 * the exact rules and the bracket form is always safe.
 */
const SAFE_IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * Turn a path like `['users', 0, 'name']` into a JSONPath expression
 * (`$.users[0].name`). Object keys that aren't safe identifiers are
 * bracket-quoted with single quotes; embedded single quotes are
 * backslash-escaped.
 */
export function pathToJsonPath(path: readonly PathSegment[]): string {
  let out = '$';
  for (const seg of path) {
    if (typeof seg === 'number') {
      out += `[${String(seg)}]`;
      continue;
    }
    if (SAFE_IDENT.test(seg)) {
      out += `.${seg}`;
    } else {
      out += `['${escapeSingleQuoted(seg)}']`;
    }
  }
  return out;
}

/**
 * Turn a path into a JMESPath expression. JMESPath has no leading `$`,
 * uses backticks for nothing here, and uses double-quoted bracket form
 * for non-identifier keys.
 */
export function pathToJmesPath(path: readonly PathSegment[]): string {
  if (path.length === 0) {
    return '@';
  }
  const parts: string[] = [];
  for (const seg of path) {
    if (typeof seg === 'number') {
      parts.push(`[${String(seg)}]`);
      continue;
    }
    const quoted = SAFE_IDENT.test(seg) ? seg : `"${escapeDoubleQuoted(seg)}"`;
    parts.push(parts.length === 0 ? quoted : `.${quoted}`);
  }
  return parts.join('');
}

function escapeSingleQuoted(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function escapeDoubleQuoted(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}
