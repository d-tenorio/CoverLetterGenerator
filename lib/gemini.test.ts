import { describe, expect, test, vi } from 'vitest'
import { mapGeminiError, withRetry } from './gemini'

function statusError(status: number, message = `HTTP ${status}`) {
  const error = new Error(message) as Error & { status: number }
  error.status = status
  return error
}

describe('withRetry', () => {
  test('returns the result on first success without sleeping', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined)

    const result = await withRetry(async () => 'ok', { sleep })

    expect(result).toBe('ok')
    expect(sleep).not.toHaveBeenCalled()
  })

  test('retries after a 503 and returns the eventual success', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined)
    let attempts = 0
    const flaky = async () => {
      attempts++
      if (attempts === 1) throw statusError(503)
      return 'ok'
    }

    const result = await withRetry(flaky, { sleep })

    expect(result).toBe('ok')
    expect(attempts).toBe(2)
    expect(sleep).toHaveBeenCalledTimes(1)
  })

  test('backs off exponentially between retries', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined)
    let attempts = 0
    const flaky = async () => {
      attempts++
      if (attempts <= 2) throw statusError(503)
      return 'ok'
    }

    await withRetry(flaky, { sleep, baseDelayMs: 1000 })

    expect(sleep.mock.calls.map(call => call[0])).toEqual([1000, 2000])
  })

  test('retries 429 rate-limit errors', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined)
    let attempts = 0
    const flaky = async () => {
      attempts++
      if (attempts === 1) throw statusError(429)
      return 'ok'
    }

    const result = await withRetry(flaky, { sleep })

    expect(result).toBe('ok')
    expect(attempts).toBe(2)
  })

  test('does not retry non-retryable errors', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined)
    let attempts = 0
    const broken = async () => {
      attempts++
      throw statusError(400, 'bad request')
    }

    await expect(withRetry(broken, { sleep })).rejects.toThrow('bad request')
    expect(attempts).toBe(1)
    expect(sleep).not.toHaveBeenCalled()
  })

  test('gives up after exhausting retries and throws the last error', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined)
    let attempts = 0
    const alwaysDown = async () => {
      attempts++
      throw statusError(503, 'still overloaded')
    }

    await expect(withRetry(alwaysDown, { sleep, retries: 2 })).rejects.toThrow('still overloaded')
    expect(attempts).toBe(3)
  })
})

describe('mapGeminiError', () => {
  test('maps 503 to a 503 with an overloaded message', () => {
    const mapped = mapGeminiError(statusError(503))

    expect(mapped.status).toBe(503)
    expect(mapped.message).toMatch(/overloaded|busy/i)
  })

  test('maps 429 to a 429 with a rate-limit message', () => {
    const mapped = mapGeminiError(statusError(429))

    expect(mapped.status).toBe(429)
    expect(mapped.message).toMatch(/rate limit|too many/i)
  })

  test('maps unknown errors to a generic 500', () => {
    const mapped = mapGeminiError(new Error('boom'))

    expect(mapped.status).toBe(500)
    expect(mapped.message).toBe('Failed to generate cover letter. Please try again.')
  })
})
