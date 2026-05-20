/** Lifecycle marker that drives how a tool appears in the navigation. */
export type ToolState = 'live' | 'soon' | 'highlight' | 'feedback';

/** Catalogue entry describing one tool: identity, route slug, display labels, and lifecycle state. */
export type Tool = {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  description: string;
  state: ToolState;
};

/** The full ordered catalogue of tools shipped by the package. */
export const TOOLS: readonly Tool[] = [
  {
    id: 'format',
    slug: '/format',
    name: 'Format',
    shortName: 'Format',
    description: 'Pretty-print JSON with line-accurate errors. Sort keys on demand.',
    state: 'live',
  },
  {
    id: 'validate',
    slug: '/validate',
    name: 'Validate',
    shortName: 'Validate',
    description: 'Check a JSON document against a JSON Schema. Per-path error messages.',
    state: 'live',
  },
  {
    id: 'minify',
    slug: '/minify',
    name: 'Minify',
    shortName: 'Minify',
    description: 'Strip whitespace and shrink your JSON payload. Reports bytes saved.',
    state: 'live',
  },
  {
    id: 'tree',
    slug: '/tree',
    name: 'Tree View',
    shortName: 'Tree',
    description: 'Browse JSON as a collapsible tree. Drill into nested data without scrolling.',
    state: 'live',
  },
  {
    id: 'diff',
    slug: '/diff',
    name: 'Semantic Diff',
    shortName: 'Diff',
    description: 'Compare two JSON files by structure. Per-path adds, removes, modifications.',
    state: 'live',
  },
  {
    id: 'query',
    slug: '/query',
    name: 'JSONPath / JMESPath',
    shortName: 'Query',
    description: 'Run live JSONPath and JMESPath queries against your JSON.',
    state: 'live',
  },
  {
    id: 'equal',
    slug: '/equal',
    name: 'JSON Deep Equality',
    shortName: 'Equal',
    description:
      'Yes/no equivalence check between two JSON documents, with the first difference shown as a JSON Pointer.',
    state: 'live',
  },
  {
    id: 'flatten',
    slug: '/flatten',
    name: 'JSON Flatten / Unflatten',
    shortName: 'Flatten',
    description:
      'Convert nested JSON to a flat dot-path map and back. Bracket or index array notation.',
    state: 'live',
  },
  {
    id: 'from-schema',
    slug: '/from-schema',
    name: 'JSON Schema → Mock Data',
    shortName: 'Mock',
    description:
      'Generate realistic sample JSON from a schema. Deterministic with a seed; respects enum, format, ranges.',
    state: 'live',
  },
  {
    id: 'to-typescript',
    slug: '/to-typescript',
    name: 'JSON ↔ TypeScript',
    shortName: 'TypeScript',
    description:
      'Generate type definitions from sample JSON. Powered by quicktype. Reverse it too.',
    state: 'live',
  },
  {
    id: 'to-zod',
    slug: '/to-zod',
    name: 'JSON → Zod',
    shortName: 'Zod',
    description: 'Generate Zod runtime validators from JSON. TypeScript-first.',
    state: 'live',
  },
  {
    id: 'to-pydantic',
    slug: '/to-pydantic',
    name: 'JSON → Pydantic',
    shortName: 'Pydantic',
    description: 'Generate Pydantic v2 BaseModel classes from JSON. Python-first.',
    state: 'live',
  },
  {
    id: 'to-schema',
    slug: '/to-schema',
    name: 'JSON → JSON Schema',
    shortName: 'Schema',
    description: 'Infer a JSON Schema (Draft 2020-12) from sample JSON. Inverse of validate.',
    state: 'live',
  },
  {
    id: 'to-csv',
    slug: '/to-csv',
    name: 'JSON ↔ CSV',
    shortName: 'CSV',
    description: 'Convert flat JSON arrays to CSV and back. Configurable delimiter and header.',
    state: 'live',
  },
  {
    id: 'to-yaml',
    slug: '/to-yaml',
    name: 'JSON ↔ YAML',
    shortName: 'YAML',
    description: 'Round-trip JSON and YAML. Indent, sort-keys, document-marker toggles.',
    state: 'live',
  },
  {
    id: 'jwt',
    slug: '/jwt',
    name: 'JWT Decoder',
    shortName: 'JWT',
    description: 'Inspect header, payload, and expiry of any JWT. 100% client-side.',
    state: 'live',
  },
  {
    id: 'share',
    slug: '/share',
    name: 'Shareable URLs',
    shortName: 'Share',
    description:
      'Send a JSON snippet via URL. Payload lives in the fragment. Nothing on our servers.',
    state: 'live',
  },
];

/** Subset of `TOOLS` suitable for the primary navigation (excludes feedback-only entries). */
export const NAV_TOOLS: readonly Tool[] = TOOLS.filter((t) => t.state !== 'feedback');

/** Discriminator over the navigation groupings. */
export type NavGroupId = 'analyze' | 'inspect' | 'generate' | 'convert' | 'utility';

/** A named group of tools within the navigation. */
export type NavGroup = {
  id: NavGroupId;
  label: string;
  toolIds: readonly string[];
};

/** Ordered groupings used to render the navigation. */
export const NAV_GROUPS: readonly NavGroup[] = [
  { id: 'analyze', label: 'Analyze', toolIds: ['format', 'validate', 'minify'] },
  { id: 'inspect', label: 'Inspect', toolIds: ['tree', 'diff', 'equal', 'query'] },
  {
    id: 'generate',
    label: 'Generate',
    toolIds: ['to-typescript', 'to-zod', 'to-pydantic', 'to-schema', 'from-schema'],
  },
  { id: 'convert', label: 'Convert', toolIds: ['to-csv', 'to-yaml', 'flatten'] },
  { id: 'utility', label: 'Utility', toolIds: ['jwt', 'share'] },
];

/**
 * Resolve `NAV_GROUPS` against `TOOLS` so callers receive each group paired with its tool objects.
 *
 * @returns A list of `{ group, tools }` records in display order; unknown tool ids in a group are skipped.
 */
export function groupedNavTools(): readonly { group: NavGroup; tools: readonly Tool[] }[] {
  return NAV_GROUPS.map((group) => ({
    group,
    tools: group.toolIds
      .map((id) => TOOLS.find((t) => t.id === id))
      .filter((t): t is Tool => t !== undefined),
  }));
}

/** Static content for the feedback tile rendered at the end of the navigation grid. */
export const FEEDBACK_TILE = {
  title: "What's missing?",
  description: 'Tell us which tool you wish JSONZen had. We read every email.',
  href: 'mailto:support@bobothedev.com?subject=JSONZen%20tool%20request',
} as const;
