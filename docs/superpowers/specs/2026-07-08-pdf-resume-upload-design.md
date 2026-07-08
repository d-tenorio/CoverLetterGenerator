# PDF Resume Upload — Design

Date: 2026-07-08
Status: Approved by David ("sgtm")

## Problem

Users can only paste their resume as text. The existing file upload reads
`.txt/.doc/.docx` files with `FileReader.readAsText`, which produces garbage
for the binary Word formats and cannot handle PDF at all. Users should be able
to upload a PDF (or .docx/.txt) resume and have its text used for the AI call.

## Decisions (made with David)

1. **Fill the textarea:** parsing happens immediately on upload and the
   extracted text populates the resume textarea, where the user can review and
   edit it before generating. Applies to every allowed format.
2. **Server-side parsing:** a new API route does the extraction. Keeps the
   client bundle small and the logic unit-testable in Node.

## Architecture

```
file input (page.tsx)
  └─ POST /api/parse-resume  (multipart/form-data, field "file")
       └─ lib/parse-resume.ts  parseResume(buffer, filename) → string
            ├─ .pdf  → pdf-parse
            ├─ .docx → mammoth (extractRawText)
            └─ .txt  → UTF-8 decode
       ← { text } on success / { error } with real HTTP status on failure
  └─ response text fills the resume textarea
```

The generate flow (`/api/generate-cover-letter`) is untouched.

## Components

- **`lib/parse-resume.ts`** — pure parsing module. Dispatches on file
  extension (lowercased). Throws typed errors: `UnsupportedFileTypeError`,
  `EmptyTextError`. Light whitespace normalization (collapse 3+ newlines,
  trim). New runtime deps: `pdf-parse`, `mammoth`. Import
  `pdf-parse/lib/pdf-parse.js` directly to avoid its debug-mode file read.
- **`app/api/parse-resume/route.ts`** — thin HTTP wrapper. Reads FormData,
  validates, calls `parseResume`, maps errors to statuses.
- **`app/page.tsx`** — `handleFileUpload` becomes async: FormData POST,
  fill textarea on success, alert server message on failure, `isParsing`
  state shows "Extracting text…" while in flight. `accept=".txt,.pdf,.docx"`;
  helper text updated. Footer date updated to Jul 8, 2026 (same commit,
  per request).

## Validation & errors

| Case | Status | Message (shown to user) |
|---|---|---|
| No file in form data | 400 | Please choose a file to upload. |
| File over 1 MB | 400 | File is too large (max 1MB). |
| Unsupported extension (incl. legacy `.doc`) | 400 | Only .txt, .pdf, and .docx files are supported. Please convert .doc files to PDF or .docx. |
| PDF/docx with no extractable text (e.g. scanned) | 422 | Couldn't find any text in this file — it may be a scanned image. Please paste your resume text instead. |
| Unexpected parser failure | 500 | Failed to read this file. Please paste your resume text instead. |

Legacy `.doc` support is intentionally dropped: no reliable JS parser exists,
and the current behavior (binary read as text) is silently broken.

## Testing (TDD, vitest)

No binary fixtures in git — tests construct files in memory:

- PDF built at test time with `pdf-lib` (devDependency).
- Minimal `.docx` built as a zip (`[Content_Types].xml` + `word/document.xml`).

**`lib/parse-resume.test.ts`:** extracts PDF text; extracts docx text; decodes
txt; rejects unsupported extensions; throws `EmptyTextError` for a textless PDF.

**Route tests:** call the exported `POST` with constructed `Request` objects —
happy path (txt), missing file (400), oversize (400), unsupported type (400).

## Out of scope

- OCR for scanned PDFs.
- Legacy `.doc` parsing.
- Persisting uploads (files are parsed in memory and discarded).
