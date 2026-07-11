# Stream Cover-Letter Generation — Design

Date: 2026-07-11
Status: Approved by David ("A sounds good")

## Problem

`/api/generate-cover-letter` buffers the entire Gemini response before
returning (`generateContent` + `NextResponse.json`). The Vercel gateway sees
zero bytes until generation fully completes, so a slow generation
(gemini-2.5-flash "thinking" + large PDF-extracted resumes + retry backoff)
exceeds the function timeout and the gateway kills the request with
`FUNCTION_INVOCATION_TIMEOUT` (HTTP 504).

An earlier fix raised `maxDuration` to 60s, which buys headroom. Streaming is
the durable fix: bytes flow to the client as they are produced, so the gateway
never sees an idle function, and the user sees the letter appear progressively.

## Behavior

- The success response streams plain text (`text/plain; charset=utf-8`); the
  client appends chunks to the on-screen letter as they arrive.
- The error contract is unchanged. All pre-generation failures (missing API
  key, 400, 429, 503-after-retries) still return JSON `{ error }` with the
  same status codes the client already handles.
- `maxDuration = 60` stays as belt-and-suspenders.

## Components

- **`app/api/generate-cover-letter/route.ts`**
  - Keep the pre-flight `GOOGLE_API_KEY` check (JSON 500) and `maxDuration`.
  - Acquire the stream inside the `try` via
    `withRetry(() => model.generateContentStream(prompt))`. In
    `@google/generative-ai@0.21.0`, `generateContentStream` returns a promise
    that **rejects on HTTP errors (400/429/503) at acquisition time, before
    any bytes are sent to the client** — so `withRetry` still retries 429/503,
    and `mapGeminiError` still maps failures to the existing JSON `{ error }` +
    status responses.
  - On success, return `new Response(readable, { headers: { 'Content-Type':
    'text/plain; charset=utf-8' } })`, where `readable` is a `ReadableStream`
    that iterates the SDK's `stream` async iterable and enqueues each
    `chunk.text()`. A rare mid-stream error calls `controller.error(err)`,
    aborting the response; the client surfaces it as a read failure.
- **`app/page.tsx` — `handleSubmit`**
  - On a non-OK response, keep today's path: `await response.json()` and
    `throw new Error(data.error ?? fallback)`.
  - On OK, reset `coverLetter` to `''`, then read `response.body` with a
    reader, `TextDecoder`-decode each chunk, and append to `coverLetter`
    state. The existing `<pre className="whitespace-pre-wrap">` renders it
    live. Guard for a null `response.body`.

## Streaming plumbing (extractable helper)

To keep `route.ts` focused and unit-testable, the chunk-iterable →
`ReadableStream` bridge lives in a small pure helper
`lib/stream.ts`: `iterableToReadableStream(iterable, extract)` — takes any
async iterable and a per-item `extract` fn, returns a `ReadableStream<Uint8Array>`
(UTF-8 encoded), and routes iteration errors to `controller.error`.

## Testing (TDD, vitest)

- **`lib/stream.test.ts`** — feed a fake async iterable of chunks; assert the
  readable emits the concatenated encoded text; assert a throwing iterable
  propagates to the stream consumer as an error.
- **`app/api/generate-cover-letter/route.test.ts`** (extend existing):
  - Mock `generateContentStream` to return an async-iterable of `{ text: () =>
    '...' }` chunks → `POST` returns a 200 whose body text is the concatenation.
  - Mock `generateContentStream` to reject with a 503-always → response is JSON
    `{ error }` with status 503 (retry + error contract preserved).
  - Keep the `maxDuration >= 60` guard test.
- Client streaming read verified by build + manual flow (redeploy to Vercel).

## Out of scope

- SSE / AI-SDK structured stream protocol (rejected: overkill for one plain
  text output).
- Disabling gemini-2.5-flash "thinking" (separate latency lever; needs the
  newer `@google/genai` SDK).
- Any change to the prompt, model, or `withRetry` semantics.
