import { describe, expect, test } from 'vitest'
import { iterableToReadableStream } from './stream'

async function* fromArray<T>(items: T[]): AsyncIterable<T> {
  for (const item of items) yield item
}

async function readAllText(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let out = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    out += decoder.decode(value, { stream: true })
  }
  out += decoder.decode()
  return out
}

describe('iterableToReadableStream', () => {
  test('emits each extracted item as encoded UTF-8, concatenated in order', async () => {
    const chunks = [{ text: 'Dear ' }, { text: 'Hiring ' }, { text: 'Manager' }]

    const stream = iterableToReadableStream(fromArray(chunks), chunk => chunk.text)

    expect(await readAllText(stream)).toBe('Dear Hiring Manager')
  })

  test('propagates an iteration error to the stream consumer', async () => {
    async function* explodes(): AsyncIterable<{ text: string }> {
      yield { text: 'partial' }
      throw new Error('mid-stream boom')
    }

    const stream = iterableToReadableStream(explodes(), chunk => chunk.text)

    await expect(readAllText(stream)).rejects.toThrow('mid-stream boom')
  })
})
