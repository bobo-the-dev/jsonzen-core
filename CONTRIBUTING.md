# Contributing to @jsonzen/core

Thanks for considering a contribution.

## Dev setup

```bash
pnpm install
pnpm test
pnpm build
```

## House rules

- **Pure TypeScript only.** No React, no `window`, no `document`. Every file
  in `src/` must run unchanged in plain Node 20+.
- **95% line + branch coverage** on every file in `src/`.
  `pnpm test:coverage` must stay green.
- **Cyclomatic complexity ≤ 8** on every function. The ESLint
  `complexity` rule fails CI above that — break large functions into
  composable helpers instead of disabling the rule.
- **JSDoc on every public export.** Summary + `@param` + `@returns`
  (and `@throws` if applicable). The ESLint `jsdoc/require-jsdoc` rule
  fails CI on missing docs. Document the contract above the
  declaration; don't add WHAT-comments inside function bodies.
- **No `any`, no non-null `!`, no `console.log`.** Use type guards and
  result-objects (`{ ok: true, value }` / `{ ok: false, error }`) for
  expected failures.
- **One concern per commit.** Conventional-commit prefix preferred
  (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`).
- **Commit the regenerated coverage badge.** `pnpm test:coverage`
  rewrites `docs/badges/coverage.svg` from the latest report. If your
  change moved coverage, include the updated SVG in the same commit.

## Before opening a PR

```bash
pnpm validate
```

This runs `format:check`, `lint`, `typecheck`, `test:coverage`, and
`build` in sequence. All five must be green.

## Releases

Maintainers cut releases by pushing a `v*` tag. CI builds and publishes to
npm automatically.
