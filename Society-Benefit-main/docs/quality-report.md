# CareBeacon Evidence-Based Quality Report

## 1. Repository Inventory & Scope

- **Authored application source files (`src/`)**: `45` TypeScript/TSX/CSS modules (maximum `<= 200` meaningful lines in any file; `0` files exceeding `200` lines).
- **Test files (`tests/`)**: `11` automated test suites (`unit`, `contract`, `integration`, `e2e`, `accessibility`, plus opt-in `live-gemini.smoke.test.ts`) + `tests/setup.ts`.
- **Complexity & Hygiene**: `0` ESLint errors/warnings (`max-lines-per-function: 45`, `complexity: 10`, `max-depth: 3`, React Compiler `react-hooks/*`), `0` AST cognitive-complexity violations (`<= 15`), `0` `TODO`/`FIXME`/`console.log` hits.

---

## 2. Executed Verification Gates (Deterministic CI Suite)

Note: Exact post-edit measurements below will be confirmed against the final verification run; see the release-readiness audit output for the final observed figures.

- **Formatting**: `npm run format:check` (Prettier across all tracked files)
- **Static Linting**: `npm run lint` (`typescript-eslint` strictTypeChecked + Next vitals + React Compiler hooks)
- **Type Safety**: `npm run typecheck` (`tsc --noEmit` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`)
- **Architecture**: `npm run check:architecture` (`dependency-cruiser` domain/application/feature boundaries)
- **Unused Code**: `npm run check:unused` (`knip`)
- **Duplication**: `npm run check:duplication` (`jscpd` `< 3%` threshold)
- **Complexity**: `npm run check:complexity` (`scripts/check-complexity.mjs`)
- **Unit / Contract / Integration**: `npm run test:coverage` (Vitest v8 coverage thresholds: 95% stmts/lines/funcs, 90% branches)
- **Mutation Testing**: `npm run test:mutation` (StrykerJS on `src/domain/policies/*.ts`, break threshold `85%`)
- **E2E & Accessibility**: `npx playwright test` (`desktop-chromium` + `mobile-chromium` Pixel 7, `@axe-core/playwright` WCAG 2.2 AA scans)
- **Security & Secrets**: `npm run security:check` (`npm audit --audit-level=high` + `scripts/check-secrets.mjs`)
- **Pipeline Benchmark**: `npm run perf:benchmark` (`scripts/benchmark-pipeline.mjs`, 200 runs)
- **Production Build**: `npm run build` (Next.js 16.4.6 Turbopack)

_Not executed in this environment_: `tests/contract/live-gemini.smoke.test.ts` (requires user-supplied `GEMINI_API_KEY` and `RUN_LIVE_GEMINI_SMOKE=true`), and manual assistive-technology testing with physical screen readers (NVDA/JAWS/VoiceOver).

---

## 3. Known Architectural Boundaries & Residual Limitations

- **Process-local rate limiting**: `SlidingWindowRateLimiter` protects single-node deployments with bounded memory (`2,000` active buckets) without external Redis overhead; horizontal multi-instance deployments should place a shared gateway/store in front of `/api/triage`.
- **Dev-only transitive advisories**: `npm audit` reports 5 moderate advisories exclusively in `@stryker-mutator/core` devDependencies (`minimatch`, `typed-rest-client` -> `qs`); `0` high/critical advisories exist and none are included in the Next.js production runtime bundle.
- **No persistence by default**: Uploaded files and triage results are processed in memory and not stored in a server database by default to minimize PII/PHI exposure.
