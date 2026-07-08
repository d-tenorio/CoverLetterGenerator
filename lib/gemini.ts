const RETRYABLE_STATUSES = [429, 503]

interface RetryOptions {
  retries?: number
  baseDelayMs?: number
  sleep?: (ms: number) => Promise<void>
}

const defaultSleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

function getStatus(error: unknown): number | undefined {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status: unknown }).status
    if (typeof status === 'number') return status
  }
  return undefined
}

export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const { retries = 2, baseDelayMs = 1000, sleep = defaultSleep } = options

  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (error) {
      const status = getStatus(error)
      const retryable = status !== undefined && RETRYABLE_STATUSES.includes(status)
      if (!retryable || attempt >= retries) throw error
      await sleep(baseDelayMs * 2 ** attempt)
    }
  }
}

export function mapGeminiError(error: unknown): { status: number; message: string } {
  switch (getStatus(error)) {
    case 503:
      return { status: 503, message: 'The AI service is temporarily overloaded. Please try again in a moment.' }
    case 429:
      return { status: 429, message: 'Rate limit reached. Please wait a minute and try again.' }
    default:
      return { status: 500, message: 'Failed to generate cover letter. Please try again.' }
  }
}
