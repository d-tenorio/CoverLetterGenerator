import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const { generateContentStream } = vi.hoisted(() => ({
  generateContentStream: vi.fn(),
}))

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel() {
      return { generateContentStream }
    }
  },
}))

import { POST, maxDuration } from './route'

function postRequest(body: Record<string, unknown> = {}) {
  return new Request('http://localhost/api/generate-cover-letter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function statusError(status: number, message = `HTTP ${status}`) {
  const error = new Error(message) as Error & { status: number }
  error.status = status
  return error
}

async function* chunks(...texts: string[]) {
  for (const text of texts) yield { text: () => text }
}

describe('generate-cover-letter route config', () => {
  // Guards against 504 gateway timeouts: streaming plus adequate maxDuration.
  test('sets maxDuration well above the default gateway timeout', () => {
    expect(maxDuration).toBeGreaterThanOrEqual(60)
  })
})

describe('POST /api/generate-cover-letter', () => {
  beforeEach(() => {
    process.env.GOOGLE_API_KEY = 'test-key'
    generateContentStream.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('streams the generated chunks as the response body in order', async () => {
    generateContentStream.mockResolvedValue({ stream: chunks('Dear ', 'Hiring ', 'Manager') })

    const response = await POST(postRequest({ fullName: 'Ada' }))

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/plain')
    expect(await response.text()).toBe('Dear Hiring Manager')
  })

  test('returns a JSON error with the mapped status when generation keeps failing', async () => {
    vi.useFakeTimers()
    generateContentStream.mockRejectedValue(statusError(503))

    const promise = POST(postRequest({ fullName: 'Ada' }))
    await vi.runAllTimersAsync()
    const response = await promise

    expect(response.status).toBe(503)
    expect(response.headers.get('content-type')).toContain('application/json')
    const body = await response.json()
    expect(body.error).toMatch(/overloaded|busy/i)
  })

  test('returns a 500 JSON error when the API key is missing', async () => {
    delete process.env.GOOGLE_API_KEY

    const response = await POST(postRequest({ fullName: 'Ada' }))

    expect(response.status).toBe(500)
    const body = await response.json()
    expect(body.error).toMatch(/api key/i)
  })
})
