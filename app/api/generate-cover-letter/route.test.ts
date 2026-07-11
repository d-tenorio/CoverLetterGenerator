import { describe, expect, test } from 'vitest'
import { maxDuration } from './route'

describe('generate-cover-letter route config', () => {
  // Guards against 504 gateway timeouts: a non-streaming Gemini call must be
  // given more than the platform's short default function timeout to finish.
  test('sets maxDuration well above the default gateway timeout', () => {
    expect(maxDuration).toBeGreaterThanOrEqual(60)
  })
})
