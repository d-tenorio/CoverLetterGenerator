/**
 * Bridges an async iterable (e.g. a Gemini `generateContentStream` result) into
 * a UTF-8 `ReadableStream` suitable for a streaming `Response` body. Iteration
 * errors are routed to the stream consumer via `controller.error`.
 */
export function iterableToReadableStream<T>(
  iterable: AsyncIterable<T>,
  extract: (item: T) => string,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const item of iterable) {
          controller.enqueue(encoder.encode(extract(item)))
        }
        controller.close()
      } catch (error) {
        controller.error(error)
      }
    },
  })
}
