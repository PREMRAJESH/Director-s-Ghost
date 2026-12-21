# Demo Architecture, Export & Security Notes

> Note: The root `README.md` is intentionally kept untouched. Project-specific notes for offline/demo mode, export formats, and dependency audit status live here.

## 1. Security & `npm audit` Status

- **Production dependencies (`157` packages)**: **0 advisories** (0 critical, 0 high, 0 moderate, 0 low).
- **Removed legacy packages**: `@heyputer/puter.js` and `exceljs` were removed in Slice G cleanup; XLSX generation uses `fflate` (which `jspdf` also depends on) as a writer-only OOXML package builder.
- **Dev-only advisories (`4` moderate)**:
  - `vite-plugin-pwa@2.0.0` -> `workbox-build` -> `glob` / `minimatch` (4 moderate ReDoS / glob-traversal advisories).
  - Intentionally left as-is without downgrading `vite-plugin-pwa` to `1.1.0` because these packages run only in local build tooling (`devDependencies`) and are never shipped in the runtime bundle.

## 2. Export Format Guarantees & Font Encoding

- **PDF Exports (`jsPDF`)**:
  - Uses standard PDF Type1 fonts (`helvetica`, `courier`) with zero remote CDN font fetches.
  - Latin and Western European accented characters (`Élodie`, `Brûlé`) render natively via WinAnsiEncoding.
  - Non-WinAnsi scripts (**Devanagari, Gujarati, Arabic, CJK**) cannot be shaped by Type1 PDF fonts. `detectUnsupportedPdfScripts()` scans export payloads and surfaces a clear warning banner inside Handoff when unsupported scripts are present, recommending **UTF-8 CSV**, **UTF-8 XLSX**, or **Crew One-Sheet browser print (`window.print()`)**.
- **XLSX Exports (`fflate` OOXML Writer)**:
  - Generates valid ECMA-376 OOXML (`[Content_Types].xml`, `_rels/.rels`, `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`, `xl/styles.xml`, `xl/worksheets/sheet1..5.xml`) with `t="inlineStr"` cells, explicit `<dimension>`, `<cols>` widths, frozen header panes (`ySplit="1"`), and status cell styles.

## 3. Demo Mode & Simulated Services (Slice H)

All persistence and collaboration in this build run locally in the browser (IndexedDB + in-memory fallback) with **zero remote servers, zero network APIs, and zero real authentication**:

- **Mock AI Provider**: `MockAIProvider` runs deterministic script-derived analysis, shot planning, continuity checks, and placeholder frame assignment locally.
- **Simulated Users & Role Switcher**: Top-bar role switching (`Owner`, `Director`, `Cinematographer`, `Producer`, `Reviewer`, `Viewer`) and collaborator presence badges (`Presence-lite`) simulate multi-user permissions without OAuth or session tokens.
- **Simulated Review Share Links**: Share links (`#/review-link/<token>`) work strictly inside the local demo workspace using seeded/stored project state. Optional passcodes store only a deterministic SHA-256/FNV salted hash (`passcodeHash`), never plaintext.
- **Immutable Audit Log**: Every workspace/project mutation appends an `AuditLogEntry` in the repository layer (`appendAuditEvent`) with actor, timestamp, entity, and before/after summary; no update or delete API exists for audit entries.
