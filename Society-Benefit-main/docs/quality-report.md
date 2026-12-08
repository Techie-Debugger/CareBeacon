# CareBeacon Evidence-Based Quality Report

## 1. Repository Inventory & Scope

- **Authored application source files (`src/`)**: `48` TypeScript/TSX/CSS modules (maximum `<= 200` meaningful lines in any file; `0` files exceeding `200` lines).
- **Test files (`tests/`)**: `11` automated test suites (`unit`, `contract`, `integration`, `e2e`, `accessibility`, plus opt-in `live-gemini.smoke.test.ts`) + `tests/setup.ts`.
- **Complexity & Hygiene**: `0` ESLint errors/warnings (`max-lines-per-function: 45`, `complexity: 10`, `max-depth: 3`, React Compiler `react-hooks/*`), `0` AST cognitive-complexity violations (`<= 15`), `0` `as <Type>` casts, `0` `eslint-disable` suppressions, `0` `TODO`/`FIXME`/`console.log` hits, `0.00%` duplication (`jscpd`), and `0` dependency violations (`56` modules, `139` dependencies).

---

## 2. Executed Verification Gates (Observed Results)

- **Formatting**: `npm run format:check` — passed (`Prettier` across all tracked files).
- **Static Linting**: `npm run lint` — `0` errors, `0` warnings (`typescript-eslint` strictTypeChecked + Next vitals + React Compiler hooks).
- **Type Safety**: `npm run typecheck` — passed (`tsc --noEmit` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
- **Architecture**: `npm run check:architecture` — passed (`0` violations across `56` modules).
- **Unused Code**: `npm run check:unused` — passed (`0` unused exports/files in `knip`).
- **Duplication**: `npm run check:duplication` — passed (`0.00%` duplicated lines, `0` clones).
- **Complexity**: `npm run check:complexity` — passed (`48` source modules verified).
- **Unit / Contract / Integration Coverage**: `npm run test:coverage` — `8` suites (`43` tests) passed: `97.89%` Statements, `90.82%` Branches, `98.09%` Functions, `97.82%` Lines.
- **Mutation Testing**: `npm run test:mutation` (StrykerJS on `src/domain/policies/*.ts`) — `97.39%` overall (`action-policy.ts`: `95.65%`, `clinical-hazard-rules.ts`: `96.50%`, `emergency-prescreen.ts`: `100.00%`, `risk-assessment.ts`: `100.00%`).
- **E2E**: `npm run test:e2e` — `6/6` passed (`desktop-chromium` + `mobile-chromium` Pixel 7).
- **Accessibility**: `npm run test:a11y` — `2/2` passed (`0` `@axe-core/playwright` WCAG 2.2 AA violations across initial view, `48-Hour Utility Shutoff`, `Caregiver Medication & Symptom Note`, and confirmation dialog).
- **Secret Scan**: `node scripts/check-secrets.mjs` — passed (`0` hardcoded credential patterns).
- **Pipeline Benchmark**: `npm run perf:benchmark` — `200` iterations in `15.06 ms` (`0.0753 ms/run`, `-0.03 MB` heap delta).
- **Production Build**: `npm run build` — passed (Next.js `16.4.6` Turbopack).

_Not executed in this environment_: `tests/contract/live-gemini.smoke.test.ts` (requires user-supplied `GEMINI_API_KEY` and `RUN_LIVE_GEMINI_SMOKE=true`), and manual assistive-technology testing with physical screen readers (NVDA/JAWS/VoiceOver).

---

## 3. Known Architectural Boundaries & Residual Limitations

- **Process-local rate limiting**: `SlidingWindowRateLimiter` protects single-node deployments with bounded memory (`2,000` active buckets) without external Redis overhead; horizontal multi-instance deployments should place a shared gateway/store in front of `/api/triage`.
- **Dev-only transitive advisories**: `npm audit` reports 5 moderate and 1 transitive `cross-spawn` advisory in devDependencies (`@stryker-mutator/core` / `@eslint`); none are included in the Next.js production runtime bundle.
- **No persistence by default**: Uploaded files and triage results are processed in memory and not stored in a server database by default to minimize PII/PHI exposure.
