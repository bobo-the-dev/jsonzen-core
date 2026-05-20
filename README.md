<div align="center">

<img src="./docs/og.png" alt="@jsonzen/core — Pure-TypeScript JSON engine" width="720" />

<h1>@jsonzen/core</h1>

<p>
  <em>Pure-TypeScript JSON engine. One package.</em><br/>
  <em>Parse · validate · diff · query · convert.</em>
</p>

<p>
  <a href="https://www.npmjs.com/package/@jsonzen/core"><img src="https://img.shields.io/npm/v/@jsonzen/core?color=d4ff3a&labelColor=0a0a0b&style=for-the-badge" alt="npm" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-d4ff3a?labelColor=0a0a0b&style=for-the-badge" alt="MIT" /></a>
  <a href="https://github.com/bobo-the-dev/jsonzen-core/actions/workflows/ci.yml"><img src="https://github.com/bobo-the-dev/jsonzen-core/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="./CONTRIBUTING.md"><img src="./docs/badges/coverage.svg" alt="coverage" /></a>
</p>

</div>

---

## Install

```bash
pnpm add @jsonzen/core
```

<sub>or <code>npm i @jsonzen/core</code> · <code>yarn add @jsonzen/core</code> · <code>bun add @jsonzen/core</code></sub>

---

## Why

Every JSON tool you reach for in an editor — parse, format, validate, diff,
query, convert, encrypt — wrapped in one tree-shakable package with
`Result<T, E>` instead of throws and zero browser coupling. Runs in Node, edge
runtimes, workers, or the browser. The same code powers
[jsonzen.dev](https://jsonzen.dev) and the
[jsonzen CLI](https://npmjs.com/package/jsonzen).

---

## What's in the box

<table>
<tr>
<td width="33%" valign="top">

**`@jsonzen/core/json`**

<sub>Parse, format, minify, validate, diff, equal, flatten, mutate.</sub>

<code>parseJson · validateJson · diffJson</code>

</td>
<td width="33%" valign="top">

**`@jsonzen/core/jwt`**

<sub>Decode header, payload, and claims. No signature verification.</sub>

<code>decodeJwt</code>

</td>
<td width="33%" valign="top">

**`@jsonzen/core/query`**

<sub>JSONPath and JMESPath behind a single API.</sub>

<code>runQuery · pathToJsonPath</code>

</td>
</tr>
<tr>
<td valign="top">

**`@jsonzen/core/convert`**

<sub>YAML, CSV, TypeScript, Zod, Pydantic, JSON Schema (both directions).</sub>

<code>jsonToYaml · jsonToSchema · jsonFromSchema</code>

</td>
<td valign="top">

**`@jsonzen/core/crypto`**

<sub>Argon2id key derivation + XChaCha20-Poly1305 envelopes.</sub>

<code>deriveMasterKey · encryptSnippet · decryptSnippet</code>

</td>
<td valign="top">

**`@jsonzen/core/share`**

<sub>URL-fragment share links, plain or password-protected. Zero server state.</sub>

<code>encodeShare · encodePasswordShare</code>

</td>
</tr>
<tr>
<td valign="top">

**`@jsonzen/core/tools`**

<sub>Canonical tool registry shared with the web app and CLI.</sub>

<code>NAV_TOOLS · groupedNavTools</code>

</td>
<td valign="top">

**`@jsonzen/core/types`**

<sub>`Result<T, E>` discriminated union plus `ok` and `err` constructors.</sub>

<code>Result · ok · err</code>

</td>
<td valign="top">

**`@jsonzen/core/config`**

<sub>Per-tool config shapes and their `DEFAULTS` literal.</sub>

<code>FormatConfig · CsvConfig · YamlConfig</code>

</td>
</tr>
</table>

<sub>Every subpath is tree-shakable. Import only what you need:
<code>import { parseJson } from '@jsonzen/core/json'</code>.</sub>

---

## Quick start

_Parse and format a JSON document. Five lines. No exceptions thrown._

```ts
import { formatJson } from '@jsonzen/core/json';

const result = formatJson('{"port":8080,"host":"localhost"}', { indent: 2 });
if (result.ok) {
  console.log(result.value);
}
```

Every operation that can fail returns a `Result<T, E>` —
`{ ok: true, value }` on success, `{ ok: false, error }` on failure. Type
narrowing does the rest.

---

## Examples

<details open>
<summary><strong>Run a JSONPath query</strong></summary>

```ts
import { runQuery } from '@jsonzen/core/query';

const result = runQuery({
  language: 'jsonpath',
  query: '$.users[*].email',
  jsonText: JSON.stringify({ users: [{ email: 'a@x' }, { email: 'b@x' }] }),
});
if (result.ok) {
  console.log(result.value.matches); // ['a@x', 'b@x']
}
```

JMESPath users pass `language: 'jmespath'` and write the expression in
JMESPath syntax. Same `Result` shape.

</details>

<details>
<summary><strong>Validate against a Draft 2020-12 schema</strong></summary>

```ts
import { validateJson } from '@jsonzen/core/json';

const result = validateJson(
  '{"port": 8080}',
  JSON.stringify({
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: { port: { type: 'integer' } },
    required: ['port'],
  }),
);
if (result.ok) {
  console.log(result.value.valid); // true
}
```

Draft-07 and Draft-2019-09 are auto-detected from the schema's `$schema`
header. Schemas above the depth/node caps short-circuit with a typed
error before Ajv ever sees them.

</details>

<details>
<summary><strong>Encrypt and decrypt with a vault master key</strong></summary>

```ts
import {
  deriveMasterKey,
  encryptSnippet,
  decryptSnippet,
  generateSalt,
} from '@jsonzen/core/crypto';

const salt = generateSalt();
const masterKey = deriveMasterKey('correct horse battery staple', salt);
const envelope = encryptSnippet(masterKey, JSON.stringify({ secret: 1 }));
const plaintext = decryptSnippet(masterKey, envelope);
// plaintext === '{"secret":1}'
```

Argon2id derivation, XChaCha20-Poly1305 ciphertext, per-snippet data
keys wrapped with the master key so passphrase rotation only rewrites
the small wrapper — not every ciphertext.

</details>

<details>
<summary><strong>Convert JSON to TypeScript types</strong></summary>

```ts
import { jsonToTypeScript } from '@jsonzen/core/convert';

const result = jsonToTypeScript('{"name":"alice","age":30,"roles":["admin","editor"]}', {
  topLevelName: 'User',
  exportType: 'interface',
});
if (result.ok) {
  console.log(result.value);
  // export interface User { name: string; age: number; roles: string[]; }
}
```

The same module ships `jsonToZodSchema`, `jsonToPydantic`, and
`jsonToSchema` for JSON Schema inference.

</details>

<details>
<summary><strong>Diff two documents and walk the changes</strong></summary>

```ts
import { diffJson } from '@jsonzen/core/json';

const result = diffJson('{"a":1,"b":2}', '{"a":1,"b":3,"c":4}');
if (result.ok) {
  for (const change of result.value.changes) {
    console.log(change.kind, change.path, change.before, '→', change.after);
    // modified /b 2 → 3
    // added    /c undefined → 4
  }
}
```

`kind` is `'added' | 'removed' | 'modified'`. `path` is a JSON Pointer.
`arrayMatching: 'value'` switches array diffs from index-by-index to
LCS-style.

</details>

---

## Design rules

**Pure logic only.** Every public function is deterministic and
side-effect-free. No `fetch`, no `localStorage`, no `console.log`. Safe in the
browser, Node, edge runtimes, or workers.

**Result types over throws.** Operations that can fail return `Result<T, E>` —
the `ok: boolean`-discriminated union from `@jsonzen/core/types` — instead of
throwing. Crypto is the one exception: it throws on tampered ciphertext because
there is nothing the caller can usefully do besides treat the input as hostile.

**No DOM, no React, no globals.** Build once, run anywhere.

<sub>Enforced by an ESLint rule set with <code>complexity ≤ 8</code>, no <code>any</code>, no non-null assertions, no <code>console.log</code>, 95 % line and branch coverage on every file, and JSDoc on every public export. See <a href="./CONTRIBUTING.md">CONTRIBUTING.md</a>.</sub>

---

## API reference

Every public export ships JSDoc — hover any symbol in your editor for a
summary, `@param` list, `@returns` shape, and `@example` block on the
primary entry points. Start with the subpath entry point:

- [json](./src/json/parse.ts) — `parseJson`, `formatJson`, `validateJson`, `diffJson`, `jsonDeepEqual`, `flattenJson`, `mutate`
- [jwt](./src/jwt/decode.ts) — `decodeJwt`
- [query](./src/query/query.ts) — `runQuery`, `pathToJsonPath`, `pathToJmesPath`
- [convert](./src/convert/yaml.ts) — yaml · csv · typescript · zod · pydantic · json-schema (both directions)
- [crypto](./src/crypto/master-key.ts) — `deriveMasterKey`, `encryptSnippet`, `decryptSnippet`, recovery flow
- [share](./src/share/encode.ts) — `encodeShare`, `decodeShareAuto`, password-protected variants
- [types](./src/types/result.ts) — `Result<T, E>`, `ok`, `err`

---

### Versioning

Semver. The current major is `1`. Breaking changes — exports removed,
return-shape changes — only land on a major bump.

### Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). `pnpm validate` must be green
before any PR (format + lint + typecheck + 95 % coverage + build).

### License

[MIT](./LICENSE) © JSONZen.
