import { describe, expect, test } from 'vitest'
import { FORM_STORAGE_KEY, loadFormData, saveFormData } from './form-storage'

const DEFAULTS = {
  fullName: '',
  coverLetterLength: 'one page',
  positionTitle: '',
}

function fakeStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    dump: () => Object.fromEntries(store),
  }
}

describe('saveFormData / loadFormData', () => {
  test('round-trips saved values', () => {
    const storage = fakeStorage()
    const data = { fullName: 'Jane Doe', coverLetterLength: 'two pages', positionTitle: 'Engineer' }

    saveFormData(data, storage)
    const loaded = loadFormData(DEFAULTS, storage)

    expect(loaded).toEqual(data)
  })

  test('returns defaults when storage is empty', () => {
    expect(loadFormData(DEFAULTS, fakeStorage())).toEqual(DEFAULTS)
  })

  test('returns defaults on corrupt JSON', () => {
    const storage = fakeStorage({ [FORM_STORAGE_KEY]: '{not json' })

    expect(loadFormData(DEFAULTS, storage)).toEqual(DEFAULTS)
  })

  test('returns defaults when the stored value is not an object', () => {
    const storage = fakeStorage({ [FORM_STORAGE_KEY]: '"just a string"' })

    expect(loadFormData(DEFAULTS, storage)).toEqual(DEFAULTS)
  })

  test('falls back per-key when stored data is missing keys', () => {
    const storage = fakeStorage({ [FORM_STORAGE_KEY]: JSON.stringify({ fullName: 'Jane Doe' }) })

    const loaded = loadFormData(DEFAULTS, storage)

    expect(loaded).toEqual({ ...DEFAULTS, fullName: 'Jane Doe' })
  })

  test('drops keys that are not in the defaults', () => {
    const storage = fakeStorage({
      [FORM_STORAGE_KEY]: JSON.stringify({ fullName: 'Jane Doe', legacyField: 'stale' }),
    })

    const loaded = loadFormData(DEFAULTS, storage)

    expect(loaded).toEqual({ ...DEFAULTS, fullName: 'Jane Doe' })
    expect(loaded).not.toHaveProperty('legacyField')
  })

  test('ignores stored values that are not strings', () => {
    const storage = fakeStorage({
      [FORM_STORAGE_KEY]: JSON.stringify({ fullName: 42, positionTitle: 'Engineer' }),
    })

    expect(loadFormData(DEFAULTS, storage)).toEqual({ ...DEFAULTS, positionTitle: 'Engineer' })
  })

  test('returns defaults when getItem throws', () => {
    const storage = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {},
    }

    expect(loadFormData(DEFAULTS, storage)).toEqual(DEFAULTS)
  })

  test('does not throw when setItem throws', () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }

    expect(() => saveFormData(DEFAULTS, storage)).not.toThrow()
  })
})
