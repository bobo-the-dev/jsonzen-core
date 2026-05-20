# Changelog

All notable changes to `@jsonzen/core` are documented here. This project
follows [Semantic Versioning](https://semver.org/).

## 1.0.0 — unreleased

First release of `@jsonzen/core` as a standalone MIT package, extracted from
the JSONZen monorepo.

### Changed

- License is now MIT (was proprietary).
- Source maps are re-enabled in the published tarball so downstream stack
  traces point at original `.ts` lines.

### Removed

- `@jsonzen/core/auth` subpath and the `PlanTier` / `featuresFor` /
  `effectivePlan` / `nextPeriodEnd` / `PLAN_LABEL` exports moved to the
  proprietary JSONZen web app, where they actually belong. No downstream
  consumer outside the monorepo was using them.
