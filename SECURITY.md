# Security & Architecture Overview

Director's Ghost currently runs as a **client-only single-page application** (React, TypeScript, Vite, Three.js, IndexedDB, jsPDF, pdfjs-dist, fflate) with **no production backend server**. This document describes the threat model, what is genuinely enforced in the browser, what is simulated for demo purposes, remaining known risks, and key rotation guidance.

## Threat Model

- **Untrusted Inputs**: Uploaded screenplay files (`.fountain`, `.fdx`, `.txt`, `.pdf`, `.docx`), uploaded reference images (`.png`, `.jpg`, `.webp`), imported JSON workspace backups and approved-snapshot bundles, user-entered screenplay/comment/note text, and external review link tokens/passcodes.
- **Trust Boundary**: Everything runs in the user's browser tab. There is no server-side session authority, database, or secret vault. Any local state in IndexedDB or `localStorage` can be inspected or edited by the local user.
- **Sensitive Data Paths**: Screenplay text, project notes, exported spreadsheets/PDFs, and any API keys if a backend proxy is later introduced.

## Real Client-Side Safeguards vs. Simulated Controls

### Real Safeguards Enforced in Code
- **Zero browser-embedded secrets & local-only AI default**: No `VITE_`-prefixed secrets exist in source or built bundles. Direct third-party browser calls (`gen.pollinations.ai`, HuggingFace inference) were removed from `src/legacy/providerFallback.ts`. `localOnlyAI` defaults to `true` in Demo Controls, keeping all generation local/mocked unless a server-side proxy is deployed.
- **Screenplay parser hardening**: Enforces actual `byteLength` limits (5 MB), PDF page caps (300 pages), and parsed element caps (12,000 elements). Rejects FDX/XML `<!DOCTYPE` and `<!ENTITY` declarations and safely bounds numeric XML character references. Validates DOCX ZIP archives before extraction (entry count cap 500, single-entry cap 10 MB, total uncompressed cap 20 MB, compression-ratio cap 100, rejects path traversal/absolute paths/drive letters/null bytes). Runs `pdfjs-dist` with `isEvalSupported: false` and disposes PDF documents after reading.
- **Reference image upload hardening**: Permits only PNG, JPEG, and WebP validated by magic bytes (matching declared MIME type), explicitly rejects SVG/SVGZ by extension, MIME, and disguised content signatures, caps dimensions (8192 px) and total pixel area (40 MP), re-encodes through `<canvas>` to strip embedded metadata, and revokes object URLs in `finally`.
- **JSON & snapshot import hardening**: `parseSafeJson` enforces a 15 MB size ceiling, nesting depth limit (32), and blocks `__proto__`, `constructor`, and `prototype` keys. Strict Zod schemas reject unknown keys and cap array/string lengths. Approved snapshots verify canonical 16-hex content hashes before applying. Workspace backups require at least one `Owner` member and preserve the local append-only audit log.
- **Safe rendering & linting**: Removed `innerHTML` usage in the 3D viewport (`replaceChildren()`), confirmed zero `dangerouslySetInnerHTML` usage across `src/`, and enabled `"react/no-danger": "error"` in `.oxlintrc.json`.
- **Spreadsheet & PDF export safety**: Neutralizes spreadsheet formula injection in CSV and XLSX exports by prefixing string cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` with a leading `'`, while preserving UTF-8 BOM, XML escaping (`&apos;`), and numeric values. PDF text fields strip control characters, collapse whitespace, enforce length caps, and avoid embedding internal asset IDs in fallback slates.
- **Browser & offline storage hardening**: Added HTTP security headers in `vercel.json` (`Content-Security-Policy` with `frame-ancestors 'none'` and no `unsafe-eval`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `X-Frame-Options: DENY`) and matching `<meta>` tags in `index.html` (excluding `frame-ancestors`, which only applies via HTTP headers). Tightened Workbox precaching to exclude arbitrary `.json` files, set `runtimeCaching: []`, and added `navigateFallbackDenylist: [/^\/api\//]`.
- **Resilience & cleanup**: Added explicit `QuotaExceededError`, `SecurityError`, `VersionError`, `onblocked`, and `onversionchange` handling plus a pre-migration backup helper in `IndexedDBRepository`. Wrapped Board Viewport, 3D Pre-Viz Stage, Animatic Player, and Handoff Export in scoped `ErrorBoundary` components. Added Three.js geometry/line/render-list disposal and Web Audio one-shot node disconnection on `ended`.
- **Share-link comparison & lockout hygiene**: Uses constant-time token and passcode comparison (`constantTimeEqual`), returns an identical error message for invalid, revoked, and expired links, hides link metadata until unlocked, and locks out repeated passcode attempts after 5 failures for 60 seconds.

### Simulated Controls (Not Real Security Until a Backend Exists)
- **Role-Based Access Control (RBAC)**: Client-side UI/logic guard only — labeled `SIMULATED, NOT ENFORCED`.
- **Share Links, Expiry & Revocation**: Stored locally in browser state — labeled `SIMULATED, NOT ENFORCED`.
- **Passcode Hashing**: Uses client-side SHA-256 (fast hash) for demo behavior only — labeled `SIMULATED, NOT ENFORCED`. Production deployment must replace this with server-side salted slow hashing (Argon2id/bcrypt/PBKDF2) and unguessable 128+ bit tokens validated on a server.
- **Audit Log**: Append-only in the repository layer (`enforceAppendOnlyAuditLog`), but local browser storage can still be edited by the user — clearly flagged in Settings.
- **Demo Authentication**: Local convenience toggle to switch between Landing and Studio views; not real user authentication.

## Remaining Known Risks & Gaps

1. **No backend server**: Access control, share links, revocation, passcodes, and audit immutability cannot be cryptographically enforced solely in the browser. A backend API (with server-side sessions, secret storage, rate limiting, and slow passcode hashing) is required before multi-user production use with confidential scripts.
2. **Development-only dependency advisories**: `npm audit --omit=dev` reports **0 vulnerabilities**. Full `npm audit` reports **4 moderate** dev-only advisories under `vite-plugin-pwa@2.0.0 -> workbox-build -> glob/minimatch`. `vite-plugin-pwa` was intentionally kept on its current version rather than downgraded; weekly Dependabot monitoring is enabled in `.github/dependabot.yml`.
3. **End-to-end browser automation**: Playwright is not installed in this workspace, so automated verification covers unit, parser, export, security, and SSR rendering tests via Vitest (`98/98` passing) rather than headless Chromium click-through tests.
4. **Legacy directory**: `src/legacy/` is excluded from `tsconfig.app.json` and `.oxlintrc.json` and is not imported by the active application. Direct browser API key calls were still cleaned from `src/legacy/providerFallback.ts`, and `src/legacy/puterClient.ts` remains unused.

## Key Rotation Statement

A scan of the active source tree, built `dist/` bundle, and git commit history found **0 embedded API keys or tokens** (`VITE_HUGGINGFACE`, `VITE_GEMINI`, `VITE_GROQ`, `AIzaSy`, `hf_*`, `gsk_*`). If you previously stored or tested personal HuggingFace, Gemini, or Groq keys outside this repository or in an earlier local `.env` file, rotate those keys from each provider's dashboard as a precaution and keep all future keys strictly in server-side environment variables listed in `.env.local.example` (never prefixed with `VITE_`).

## Audit Checklist Changelog (Items 1–24)

1. Removed `VITE_` secret lookups and confirmed zero keys in `src/` and `dist/`.
2. Kept mocked local generation clearly labeled with no direct browser secret calls.
3. Updated `.gitignore` for `.env*`, added server-only `.env.local.example`, scanned git history (0 hits).
4. Added `"Local-only / No external AI"` toggle (default ON) and third-party screenplay warning in Demo Controls.
5. Added bounded timeout, exponential backoff, `AbortController` cancellation, and failure states in job engine and fallback helpers.
6. Hardened Fountain/FDX/TXT/PDF/DOCX imports (real byte size, page/element caps, XXE/DOCTYPE blocking, zip-bomb & traversal checks, `isEvalSupported: false`, PDF cleanup).
7. Hardened reference image uploads (PNG/JPEG/WebP magic bytes, SVG rejection, dimension/pixel caps, canvas metadata stripping, object URL revocation).
8. Hardened JSON backup & snapshot imports (`parseSafeJson`, prototype pollution blocking, strict Zod schemas, snapshot content-hash verification, Owner requirement).
9. Verified safe text rendering, replaced `innerHTML` with `replaceChildren()`, enabled `"react/no-danger": "error"`.
10. Added CSV/XLSX formula-injection neutralization preserving UTF-8 BOM, XML escaping, and numeric cells, plus malicious payload tests.
11. Added PDF field sanitization, control-character stripping, length truncation, and removed internal asset IDs from fallback slates.
12. Labeled RBAC, share links, passcodes, expiry, and revocation `"SIMULATED, NOT ENFORCED"` with persistent Demo Mode status indicator.
13. Added constant-time token/passcode comparison, identical invalid/expired/revoked errors, and 5-attempt / 60s lockout.
14. Kept audit log append-only in repository code and flagged local storage editability in Settings UI.
15. Added strict CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and `X-Frame-Options` headers in `vercel.json` and matching `<meta>` tags in `index.html`.
16. Confirmed no external CDN assets/fonts; narrowed Workbox precaching, disabled runtime caching, and denylisted `/api/` navigation fallbacks.
17. Verified `npm audit --omit=dev` (0 vulnerabilities), noted 4 dev-only moderate advisories under `vite-plugin-pwa`, removed unused `html2canvas` dependency, committed lockfile updates, added `.github/dependabot.yml`.
18. Hardened `IndexedDBRepository` with explicit quota/private-mode/version error messages, `onblocked`/`onversionchange` handling, and pre-migration backup export.
19. Audited controls and routes via smoke tests and clean TypeScript/lint builds; kept all existing features intact without UI redesign.
20. Wrapped Board Viewport, 3D Pre-Viz Stage, Animatic Player, and Handoff Export in scoped `ErrorBoundary` components.
21. Strengthened Three.js disposal (meshes/lines/render lists) and disconnected one-shot Web Audio nodes on `ended`.
22. Verified undo/redo, lock guards, and approval invalidation remain green in existing tests.
23. Added `src/tests/securityAudit.test.ts` (18 security tests) and noted Playwright is unavailable in this environment.
24. Verified clean `tsc -b && vite build`, `oxlint` (0 warnings, 0 errors), and `vitest run` (16 files, 98 tests passed).
