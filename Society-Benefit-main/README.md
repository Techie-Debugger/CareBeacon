# CareBeacon

**Universal Unstructured-to-Verified Action Bridge for Health, Hazard & Civic Triage**

CareBeacon converts messy, unstructured real-world inputs—caregiver notes, voice transcripts, medication bottle photos, utility shutoff PDFs, and severe weather/traffic reports—into structured, evidence-verified, risk-assessed, and policy-filtered action plans powered by the official Google Gen AI SDK (`@google/genai`).

---

## 1. Societal Problem & Target Users

In acute moments—elderly medication confusion, flash flooding near downed power lines, or a 48-hour utility disconnection notice for a home oxygen user—citizens and caregivers face fragmented public systems while holding unstructured notes, photos, or letters.

**Target Users:**

- Family caregivers managing complex medication lists or sudden symptoms
- Residents navigating severe weather, flooding, or electrical/transit hazards
- Households facing urgent utility disconnections or civic relief deadlines
- Community navigators and intake volunteers triaging mixed-format distress notes

---

## 2. Core Functionality & 9-Stage Workflow

1. **Input Capture**: Accepts typed/pasted text, live browser voice dictation (with full text fallback), location context, and up to 3 attachments (`PNG`, `JPEG`, `WEBP`, `PDF`, `WAV`, `MP3`, `OGG`, `WEBM`, max 4 MB each).
2. **Normalization**: Enforces Unicode NFC normalization, strips control characters, preserves source modality references, and scans for instruction-override phrasing.
3. **Intent Extraction & 4. Structured Transformation**: Calls Gemini (`gemini-4-hydrogen` by default, configurable via `GEMINI_MODEL`) with JSON Schema-constrained multimodal extraction (`GeminiExtractionSchema`).
4. **Independent Verification**: Verifies claims concurrently against deterministic clinical/hazard safety policies and live public APIs (**OpenFDA Drug Labeling API**, **Open-Meteo Geocoding & Forecast**, and **US National Weather Service Alerts**).
5. **Risk Assessment**: Classifies `CRITICAL`, `HIGH`, `MODERATE`, `LOW`, or `UNKNOWN` conservatively, separating **Verified Facts**, **User-Reported**, **AI Inferences**, and **Missing Information**.
6. **Action Policy & Authorization**: Blocks unsafe AI directives (e.g., autonomous dosage changes or entering floodwater), surfaces immediate 911/988/Poison Control contacts for critical red flags, and gates consequential exports behind human confirmation.
7. **Action Presentation**: Renders accessible, high-contrast status cards, evidence provenance ledger, and epistemic filters.
8. **Outcome Handling**: Supports inline missing-detail clarification + re-verification, request cancellation, error retry, and human-confirmed JSON brief export.

---

## 3. Gemini's Role

Gemini (`@google/genai`) serves strictly as the **multimodal structured extraction engine** inside `src/infrastructure/gemini/gemini-triage-extractor.ts`. Uploaded documents, images, audio clips, and text are wrapped as **untrusted data**, validated with Zod v4 (`GeminiExtractionSchema`), and never trusted as clinical, legal, or emergency authority. Deterministic domain policies in `src/domain/policies/` independently verify risks and filter actions.

---

## 4. Technology Stack

- **Framework**: Next.js 16 (`16.4.6`) with React 19 (`19.3.1`) & TypeScript 5.9 (strict mode)
- **AI SDK**: Official `@google/genai` (`3.6.1`), default model `gemini-4-hydrogen`
- **Validation**: Zod v4 (`4.6.7`) + magic-byte file signature verification
- **Styling & Icons**: Tailwind CSS v4 + `lucide-react`
- **Testing**: Vitest 5 + React Testing Library + Playwright + `@axe-core/playwright` + StrykerJS 10
- **Static Analysis**: ESLint 10 (`typescript-eslint` strictTypeChecked), Prettier, Knip, `dependency-cruiser`, `jscpd`, AST complexity check

---

## 5. Architecture Overview

```mermaid
flowchart LR
  UI["Presentation Layer\n(src/app, src/features)"] -->|"POST /api/triage"| API["Next.js API Route\n(Origin, Size, Rate Limit)"]
  API --> UC["Application Use Case\n(processTriageRequest)"]
  UC --> DOM["Pure Domain Layer\n(Normalization, Rules, Risk, Action Policy)"]
  UC -->|"TriageExtractorPort"| GEM["Gemini Adapter\n(@google/genai)"]
  UC -->|"ExternalVerifierPort"| EXT["Public API Verifiers\n(OpenFDA, NWS, Open-Meteo)"]
```

See [docs/architecture.md](docs/architecture.md) for enforced boundary rules and trade-offs.

---

## 6. Repository Structure

```text
.github/workflows/ci.yml        CI pipeline (quality, tests, E2E, a11y, mutation)
docs/                           Architecture, security, testing, a11y, perf, quality report
scripts/                        Complexity/length gate, secret scanner, pipeline benchmark
src/
  app/                          Next.js App Router pages & API routes (/api/triage, /api/health)
  application/                  Use-case orchestration & narrow port contracts
  domain/                       Pure domain models, normalization, verification & safety policies
  features/                     Feature-encapsulated UI modules (input-capture, action-plan, triage-workspace)
  infrastructure/               Gemini adapter, OpenFDA/NWS/Open-Meteo adapters, rate limiter, composition root
  shared/                       Env config, typed AppError, redacting logger, Zod & magic-byte schemas
tests/
  unit/                         Domain, security, and React component behavioral tests
  contract/                     Gemini adapter & external verifier contract tests (+ opt-in live smoke)
  integration/                  API route & full-pipeline integration tests
  e2e/                          Playwright desktop & mobile end-to-end journeys
  accessibility/                Playwright + axe-core WCAG 2.2 AA scans
```

---

## 7. Prerequisites, Installation & Configuration

- **Node.js**: 22 LTS (`v22.20.0` verified) and npm 10+
- **Install dependencies**:
  ```bash
  npm ci
  ```
- **Environment configuration**: Copy `.env.example` to `.env.local` and set your server-side `GEMINI_API_KEY`:
  ```bash
  cp .env.example .env.local
  ```
  Key variables:
  - `GEMINI_API_KEY` (required in production; never exposed to browser bundles)
  - `GEMINI_MODEL` (default: `gemini-4-hydrogen`)
  - `LIVE_VERIFICATION_ENABLED` (`true` by default for OpenFDA/NWS/Open-Meteo checks)

---

## 8. Development, Build & Verification Commands

```bash
npm run dev                  # Start development server
npm run build                # Build optimized production bundle
npm run start                # Start production server

npm run format:check         # Prettier check
npm run lint                 # ESLint strict type-aware + complexity check
npm run typecheck            # TypeScript tsc --noEmit
npm run check:architecture   # dependency-cruiser boundary check
npm run check:unused         # Knip unused files/exports/deps check
npm run check:duplication    # jscpd duplication check (<3% threshold)
npm run check:complexity     # Source length & cognitive complexity check
npm run test                 # Unit, contract, and integration tests
npm run test:coverage        # Vitest with enforced coverage thresholds
npm run test:e2e             # Playwright desktop + mobile E2E tests
npm run test:a11y            # Playwright + axe-core WCAG 2.2 AA scans
npm run test:mutation        # StrykerJS mutation testing on domain safety policies
npm run security:check       # npm audit (high/critical) + secret scan
npm run verify               # Full deterministic verification gate + production build
```

Opt-in live Gemini integration smoke check (requires `GEMINI_API_KEY`):

```bash
RUN_LIVE_GEMINI_SMOKE=true npm run test:live-smoke
```

---

## 9. Security, Accessibility & Limitations

- **Security & Privacy**: Magic-byte signature inspection rejects spoofed uploads; `GEMINI_API_KEY` remains strictly server-side; logs redact emails, phone numbers, SSNs, and key patterns; uploaded documents are not persisted on disk or database by default. See [docs/security.md](docs/security.md).
- **Accessibility**: Built toward WCAG 2.2 AA with skip links, semantic landmarks, visible focus rings, `aria-live` announcements, Escape-key modal handling with focus restoration, and pattern/icon indicators alongside color. See [docs/accessibility.md](docs/accessibility.md).
- **Known Limitations**: Not a substitute for medical, legal, or emergency dispatch professionals; process-local rate limiting applies per server instance; emergency helpline numbers shown (`911`, `988`, `1-800-222-1222`, `211`) target US/Canada scopes.

---

## 10. Demonstration Scenarios

Three clearly labeled **Synthetic Data** demonstration buttons are built into the UI:

1. **Caregiver Medication & Symptom Note** (Warfarin + Ibuprofen + Tylenol + chest tightness)
2. **Flooded Road & Downed Power Line** (Austin, TX flash flood & electrical clearance)
3. **48-Hour Utility Shutoff + Oxygen Need** (Chicago, IL winter disconnection & medical baseline)

For deployment, configure `GEMINI_API_KEY` and `ALLOWED_ORIGINS` on any Node.js 22 hosting platform supporting Next.js (`npm run build && npm run start`).
