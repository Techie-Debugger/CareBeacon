# Testing Strategy & Verification

## Test Layers

1. **Unit Tests (`tests/unit/`)**:
   - `normalize-input.test.ts`: Env production safety guard, log PII/secret redaction across message and metadata, error normalization, Unicode normalization, prompt injection detection, canonical base64 + magic-byte file signature checks across all 8 MIME types.
   - `safety-policies.test.ts`: Emergency red-flag pre-screening (911/988/Poison Control including multi-line life-support shutoff), clinical drug-interaction & compound hazard rules, all 5 risk levels, unsafe action blocking, and 4-bucket epistemic ledger construction.
   - `infrastructure-security.test.ts`: Sliding-window rate limiter with bounded active-key eviction, config-reactive rate-limiter factory, composition root missing-key error, direct pipeline execution.
   - `triage-workspace.test.tsx` & `input-controls.test.tsx`: React Testing Library behavioral tests covering scenario loading, attachments, mocked SpeechRecognition dictation (including synchronous start failure), error recovery, stale-abort race protection, clarification retry preservation, cancellation, epistemic filters, and modal `Tab`/`Shift+Tab` focus trap & restoration.
2. **Contract Tests (`tests/contract/`)**:
   - `gemini-adapter.test.ts`: Structured JSON schema validation, multimodal inline parts, bounded retry on 429, fail-fast `TimeoutError`/`AbortError` mapping (`504`), 401/403 non-retry mapping, and malformed/empty response handling.
   - `external-verifiers.test.ts`: OpenFDA label/boxed-warning parsing, Open-Meteo geocoding + NWS alerts aggregation, case-insensitive deduplication, punctuation-only query guards, and graceful `UNAVAILABLE_FALLBACK` degradation.
   - `live-gemini.smoke.test.ts`: Opt-in live Gemini API smoke test (`RUN_LIVE_GEMINI_SMOKE=true`).
3. **Integration Tests (`tests/integration/triage-api.test.ts`)**:
   - Tests `/api/health` and `/api/triage` end-to-end including spoofed attachments (`400`), wrong `Content-Type` (`415`), malformed JSON (`400`), invalid `Content-Length` (`400`), streaming oversized payload without `Content-Length` (`413`), disallowed `Origin` (`403`), `ALLOWED_ORIGINS` match (`200`), and rate limiting (`429` with `Retry-After`).
4. **End-to-End & Accessibility (`tests/e2e/`, `tests/accessibility/`)**:
   - Playwright across `desktop-chromium` and `mobile-chromium` (`Pixel 7`) verifying intake, triage plan rendering, error recovery via Retry, keyboard Escape handling, and `@axe-core/playwright` WCAG 2.2 AA compliance.
5. **Mutation Testing (`stryker.config.mjs`)**:
   - Runs StrykerJS against `src/domain/policies/*.ts` with an enforced 85% break threshold.
