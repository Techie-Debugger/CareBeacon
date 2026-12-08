# Security & Privacy Posture

## Implemented Controls

- **Input, Streaming Body & Media Signature Validation**:
  - `POST /api/triage` enforces `Content-Type: application/json`, validates `Content-Length` if supplied, and reads the request stream through a byte-bounded reader (`readBoundedBodyText`, 18 MB limit) so chunked or missing-header payloads cannot exhaust memory.
  - `TriageRequestSchema` bounds text length (`12,000` chars), attachment count (`3`), and decoded file size (`4 MB` per file).
  - `decodeAndVerifyAttachmentSignature` validates canonical base64 structure and inspects actual **magic-byte file headers** (PNG, JPEG, WEBP, PDF, WAV, MP3 ID3/frame sync, OGG, WEBM) rather than trusting file extensions.
- **Abuse & Rate-Limit Protection**:
  - `SlidingWindowRateLimiter` enforces per-client sliding-window thresholds with bounded key tracking (`2,000` active buckets with expired-first + LRU eviction) and emits HTTP `Retry-After` headers on `429` responses.
- **Prompt Injection Defense**:
  - `TRIAGE_SYSTEM_INSTRUCTION` isolates user content inside `UNTRUSTED_USER_INPUT_START` / `UNTRUSTED_USER_INPUT_END` delimiters and forbids instruction overrides.
  - `detectPromptInjection` flags override attempts in domain state (`promptInjectionBlocked`), while deterministic safety policies (`action-policy.ts`) independently block unsafe prescriptions or hazardous advice.
- **SSRF, XSS, CSRF & Header Hardening**:
  - External verification adapters call only hardcoded, allowlisted public government/civic APIs (`api.fda.gov`, `geocoding-api.open-meteo.com`, `api.open-meteo.com`, `api.weather.gov`) using sanitized query parameters.
  - No `dangerouslySetInnerHTML` or raw HTML/Markdown rendering is used.
  - `POST /api/triage` validates `Origin` against same-host or `ALLOWED_ORIGINS`.
  - `next.config.ts` sets strict `Content-Security-Policy` (no `unsafe-eval` in production), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.
- **Credential & Log Hygiene**:
  - `GEMINI_API_KEY` is read exclusively in server-only configuration (`src/shared/configuration/env.ts`) and never sent to client components.
  - `redactSensitiveFields` masks API key patterns, Bearer tokens, emails, phone numbers, and SSNs across both log messages and `context.meta` string fields before emitting structured JSON logs.

## Vulnerability & Secret Scan Summary

- `scripts/check-secrets.mjs`: Scans tracked source/config/test files for API keys, private key headers, and Bearer tokens.
- `npm audit --audit-level=high`: Confirmed **0 high or critical** vulnerabilities. Five moderate transitive advisories exist exclusively inside dev-only tooling (`@stryker-mutator/core` -> `minimatch`, `typed-rest-client` -> `qs`) and are not shipped in the Next.js runtime bundle.
