export const FORM_STORAGE_KEY = 'letterloom-form-data'

type StringRecord = Record<string, string>

interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function defaultStorage(): StorageLike | undefined {
  return typeof window === 'undefined' ? undefined : window.localStorage
}

export function loadFormData<T extends StringRecord>(defaults: T, storage = defaultStorage()): T {
  try {
    const raw = storage?.getItem(FORM_STORAGE_KEY)
    if (!raw) return defaults

    const parsed: unknown = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return defaults

    const merged = { ...defaults }
    for (const key of Object.keys(defaults) as Array<keyof T>) {
      const value = (parsed as Record<string, unknown>)[key as string]
      if (typeof value === 'string') merged[key] = value as T[keyof T]
    }
    return merged
  } catch {
    return defaults
  }
}

export function saveFormData(data: StringRecord, storage = defaultStorage()): void {
  try {
    storage?.setItem(FORM_STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Storage may be unavailable (private browsing) or full; losing persistence is fine
  }
}
