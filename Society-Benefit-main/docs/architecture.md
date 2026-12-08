# Architecture Documentation

## Design Philosophy

CareBeacon uses a **modular monolith** with strict inward dependency direction enforced automatically via `dependency-cruiser` (`.dependency-cruiser.cjs`):

- **`src/domain/`**: Pure TypeScript domain models, Unicode/injection normalization, deterministic emergency pre-screening, clinical/hazard verification rules, conservative risk assessment, and safety action filtering. Has **zero** dependencies on React, Next.js, browser APIs, or `@google/genai`.
- **`src/application/`**: Orchestrates the 9-stage triage pipeline (`processTriageRequest`) against narrow port interfaces (`TriageExtractorPort`, `ExternalVerifierPort`). Never imports concrete infrastructure adapters or UI code.
- **`src/infrastructure/`**: Implements ports for `@google/genai` (`GeminiTriageExtractor`), non-production test fixture extraction (`TestFixtureTriageExtractor`), public APIs (`openfda-medication-verifier.ts`, `nws-weather-verifier.ts`), sliding-window rate limiting, and the composition root (`triage-service-factory.ts`).
- **`src/features/` & `src/app/`**: Feature-encapsulated React 19 UI modules (`input-capture`, `action-plan`, `triage-workspace`) exporting public surfaces via `index.ts` barrels, plus Next.js App Router pages and API handlers.

## Data Flow

```mermaid
sequenceDiagram
  participant User
  participant UI as TriageWorkspace (Client)
  participant API as POST /api/triage
  participant UC as processTriageRequest
  participant Gem as GeminiTriageExtractor
  participant Ver as Rules + OpenFDA/NWS/Open-Meteo

  User->>UI: Enter text / voice / attachments
  UI->>UI: Local red-flag pre-screen
  UI->>API: Validated JSON payload
  API->>API: Origin, Content-Type, Size & Rate-Limit checks
  API->>UC: Invoke use case
  UC->>UC: Magic-byte check + Unicode normalize
  UC->>Gem: Multimodal structured extraction (untrusted data boundary)
  Gem-->>UC: Zod-validated GeminiExtraction
  UC->>Ver: Concurrent rule + public API verification
  Ver-->>UC: EvidenceRecord[] with freshness & conflicts
  UC->>UC: Risk assessment + safety action policy
  UC-->>API: VerifiedActionPlan
  API-->>UI: JSON response + X-Request-Id
```

## Architectural Trade-Offs

1. **No database by default**: Avoiding default persistence minimizes sensitive medical/legal PII exposure and satisfies privacy-by-default. Outcome export occurs client-side after explicit human confirmation.
2. **Process-local rate limiting**: `SlidingWindowRateLimiter` protects single-node deployments without external Redis overhead; multi-instance production deployments should front `/api/triage` with a shared gateway or distributed store.
3. **Dev-only test fixture mode**: `APP_TEST_FIXTURE_MODE` is strictly blocked when `NODE_ENV === 'production'`, guaranteeing live production builds never substitute hardcoded fixtures for Gemini.
