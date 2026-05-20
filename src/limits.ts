/**
 * Central place for input-size and parser-resource caps. Every parser
 * surface in this package consults one of these constants so a single
 * value change propagates everywhere.
 *
 * Numbers are conservative: large enough that real users don't hit them,
 * small enough that an attacker can't freeze the tab or exhaust memory.
 */

const MIB = 1024 * 1024;

/** Upper bound for any JSON input we'll attempt to parse. */
export const MAX_JSON_BYTES = 5 * MIB;

/** Upper bound for YAML input — yaml@2 alias-expansion makes this stricter than JSON. */
export const MAX_YAML_BYTES = 1 * MIB;

/** Max alias references the YAML parser will resolve before giving up. Defends billion-laughs. */
export const MAX_YAML_ALIAS_COUNT = 16;

/** Upper bound for CSV row count after parse. */
export const MAX_CSV_ROWS = 100_000;

/** Upper bound for any single CSV cell length. */
export const MAX_CSV_CELL_BYTES = 1 * MIB;

/** Max characters of a JSONPath / JMESPath query string. */
export const MAX_QUERY_LENGTH = 1024;

/** Max number of matches a query can return before we truncate. */
export const MAX_QUERY_RESULTS = 10_000;

/** Max nesting depth permitted in a user-supplied JSON Schema before we refuse to compile. */
export const MAX_SCHEMA_DEPTH = 32;

/** Max total node count in a user-supplied JSON Schema before we refuse to compile. */
export const MAX_SCHEMA_NODES = 5_000;
