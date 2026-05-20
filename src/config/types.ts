/**
 * Per-tool configuration shapes. Each tool exports a typed `Config` plus a
 * literal `DEFAULTS` record.
 */

/** Configuration for `formatJson`. */
export type FormatConfig = {
  indent: 2 | 4 | '\t';
  sortKeys: boolean;
  trailingNewline: boolean;
  escapeNonAscii: boolean;
};

/** Configuration for `minifyJson`. */
export type MinifyConfig = {
  sortKeys: boolean;
  trailingNewline: boolean;
  escapeNonAscii: boolean;
};

/** Configuration for `validateJson`. */
export type ValidateConfig = {
  /** `all-errors` collects every Ajv error; `fail-fast` stops at the first. */
  mode: 'all-errors' | 'fail-fast';
  /** Enable Ajv's strict mode (unknown keywords and formats become errors). */
  strict: boolean;
  /** Allow Ajv to coerce primitive types in the data to match the schema. */
  coerceTypes: boolean;
  /** Apply `default` values from the schema to absent properties. */
  useDefaults: boolean;
  /** Include the schema fragment alongside each error. */
  verbose: boolean;
};

/** Configuration for the tree view. */
export type TreeConfig = {
  /** Initial expansion depth; `all` expands every level. */
  initialDepth: 1 | 2 | 3 | 'all';
  sortKeys: boolean;
  /** Show a type badge next to each value. */
  showTypes: boolean;
  /** Hide properties whose value is `null`. */
  hideNull: boolean;
  /** Show array length and object key counts. */
  showCounts: boolean;
};

/** Configuration for `diffJson`. */
export type DiffConfig = {
  /** `position` compares arrays index-by-index; `value` matches by structural equality. */
  arrayMatching: 'position' | 'value';
  /** Treat `1` and `"1"` as equal. */
  coerceTypes: boolean;
  /** Compare strings case-insensitively. */
  ignoreCase: boolean;
  /** Collapse runs of whitespace when comparing strings. */
  ignoreWhitespace: boolean;
  /** Stop recursing past this depth (use `Infinity` for unbounded). */
  depthLimit: number;
  /**
   * Drives the in-editor highlighting layer.
   *   - `line` (default): per-line LCS diff, like git's side-by-side view.
   *   - `semantic`: per-JSON-pointer highlights from the structural diff.
   *   - `off`: no editor highlighting; the change list below is still rendered.
   */
  inlineHighlight: 'line' | 'semantic' | 'off';
};

/** Configuration for `decodeJwt` presentation. */
export type JwtConfig = {
  timezone: 'utc' | 'local';
  claimLabels: 'full' | 'short';
  signatureFormat: 'hidden' | 'short' | 'full';
  dateFormat: 'iso' | 'utc-string' | 'relative';
  /** Strip a leading `Bearer ` prefix before decoding. */
  stripBearer: boolean;
};

/** Maps each tool id to its config shape. */
export type ToolConfigMap = {
  format: FormatConfig;
  minify: MinifyConfig;
  validate: ValidateConfig;
  tree: TreeConfig;
  diff: DiffConfig;
  jwt: JwtConfig;
};

/** Discriminator over the configurable tools. */
export type ToolConfigId = keyof ToolConfigMap;

/** Default configuration values applied when a tool starts with no overrides. */
export const DEFAULTS: ToolConfigMap = {
  format: { indent: 2, sortKeys: false, trailingNewline: false, escapeNonAscii: false },
  minify: { sortKeys: false, trailingNewline: false, escapeNonAscii: false },
  validate: {
    mode: 'all-errors',
    strict: false,
    coerceTypes: false,
    useDefaults: false,
    verbose: false,
  },
  tree: {
    initialDepth: 2,
    sortKeys: false,
    showTypes: false,
    hideNull: false,
    showCounts: true,
  },
  diff: {
    arrayMatching: 'position',
    coerceTypes: false,
    ignoreCase: false,
    ignoreWhitespace: false,
    depthLimit: Number.POSITIVE_INFINITY,
    inlineHighlight: 'line',
  },
  jwt: {
    timezone: 'utc',
    claimLabels: 'full',
    signatureFormat: 'short',
    dateFormat: 'utc-string',
    stripBearer: true,
  },
};

/** Prefix used when persisting per-tool config to local storage. */
export const STORAGE_KEY_PREFIX = 'jsonzen:config:';
/** Bumped if the persisted config layout changes. */
export const STORAGE_VERSION = 1;
