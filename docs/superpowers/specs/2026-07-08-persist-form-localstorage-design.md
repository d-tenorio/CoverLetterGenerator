# Persist Form Info in localStorage — Design

Date: 2026-07-08
Status: Approved by David ("sgtm")

## Problem

Every page refresh (or navigation away) wipes the form. Users re-enter their
name, resume, and preferred length for every application, when only the
job-specific fields (title, company, company details, role description)
actually change between uses.

## Behavior

- All seven form fields are saved to localStorage as the user types and
  restored on page load.
- Generating a letter or refreshing never clears the form; users overwrite
  the job-specific fields per application and leave personal info in place.
- The generated cover letter is NOT persisted — it is regenerable, and a
  stale letter alongside edited inputs would mislead.

## Components

- **`lib/form-storage.ts`** — pure, dependency-injected helpers:
  - `loadFormData(defaults, storage?)` — reads the storage key, JSON-parses,
    and merges over `defaults`, keeping only keys that exist in `defaults`
    with string values. Any failure (missing key, corrupt JSON, non-object
    payload, storage throwing) returns `defaults` unchanged.
  - `saveFormData(data, storage?)` — serializes and writes; swallows storage
    errors (private browsing, quota).
  - `storage` defaults to `window.localStorage`, guarded for SSR; tests
    inject a fake.
  - Storage key: `letterloom-form-data`. Value: JSON object of the seven
    string fields (`fullName`, `coverLetterLength`, `positionTitle`,
    `companyName`, `companyDetails`, `roleDescription`, `resume`).
- **`app/page.tsx`** — two effects:
  - On mount: `setFormData(prev => loadFormData(prev))`, then mark a
    `hydrated` flag. Loading in an effect (not initial state) avoids a
    Next.js SSR hydration mismatch.
  - On `formData` change: save, but only once `hydrated` — otherwise the
    save effect's first run would clobber stored data with defaults before
    the load's state update lands.

## Testing (TDD, vitest)

`lib/form-storage.test.ts` with an in-memory fake storage:
round-trip save/load; defaults on empty storage; defaults on corrupt JSON;
defaults on non-object JSON; missing keys fall back per-key; extra keys
dropped; non-string values ignored; `getItem` throwing → defaults;
`setItem` throwing → no crash.

React wiring is two one-line effects, verified by build + manual flow.

## Out of scope

- Persisting the generated letter.
- A "clear saved info" button (add later if wanted).
- Cross-device sync.
