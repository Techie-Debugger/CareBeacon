# Accessibility Approach (WCAG 2.2 AA Target)

## Implemented Practices

- **Semantic Landmarks & Headings**: Single `<h1>` in `<header>`, skip-to-content link (`#main-content`), `<main>`, `<footer>`, and labeled `<section>` landmarks (`aria-labelledby`).
- **Keyboard Operability & Focus Management**:
  - All controls use native `<button>`, `<input>`, `<textarea>`, and `<a>` elements with `:focus-visible` outlines.
  - `ActionConfirmDialog` renders `role="dialog"` + `aria-modal="true"`, moves focus to the dialog close button on open, traps `Tab` / `Shift+Tab` focus inside the modal, closes on `Escape`, and restores focus to the triggering element on close.
- **Screen-Reader Support**:
  - Explicit `<label htmlFor=...>` associations on all text, location, voice transcript, and clarification inputs, with consistent `maxLength` bounds on both narrative and voice transcript fields.
  - `aria-live="polite"` status region announcing submission progress, scenario loads, cancellations, and completion risk level; `role="alert"` on error recovery and immediate emergency notices.
  - `aria-pressed` on toggleable voice dictation and epistemic filter buttons.
  - Semantic `<time dateTime=...>` timestamps in `EvidenceLedger`.
- **Non-Color Indicators & Reduced Motion**:
  - Risk levels (`RiskBadge`) and verification statuses pair distinct icons, borders, and explicit text labels rather than relying on color alone.
  - `globals.css` honors `@media (prefers-reduced-motion: reduce)`.
  - Voice input includes a full text transcript alternative; file upload uses an accessible button trigger.

## Verification Scope & Limitations

- Automated scans via `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) passed with **0 violations** on initial load, results view, and confirmation modal across both desktop and mobile viewports.
- **Limitation**: Automated `axe-core` verification does not guarantee full WCAG 2.2 AA conformance on its own; manual testing with physical screen readers (NVDA/JAWS/VoiceOver) was not automated in CI.
