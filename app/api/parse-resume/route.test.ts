import { describe, expect, test } from 'vitest'
import { POST } from './route'

function requestWithFile(file: File | null): Request {
  const formData = new FormData()
  if (file) formData.set('file', file)
  return new Request('http://localhost/api/parse-resume', { method: 'POST', body: formData })
}

describe('POST /api/parse-resume', () => {
  test('returns extracted text for a .txt upload', async () => {
    const file = new File(['Jane Doe\nFrontend Engineer'], 'resume.txt', { type: 'text/plain' })

    const response = await POST(requestWithFile(file))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.text).toBe('Jane Doe\nFrontend Engineer')
  })

  test('400 when no file is provided', async () => {
    const response = await POST(requestWithFile(null))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.error).toBe('Please choose a file to upload.')
  })

  test('400 when the file exceeds 1MB', async () => {
    const oversized = new File([new Uint8Array(1024 * 1024 + 1)], 'resume.txt', { type: 'text/plain' })

    const response = await POST(requestWithFile(oversized))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.error).toBe('File is too large (max 1MB).')
  })

  test('400 for unsupported types, mentioning .doc conversion', async () => {
    const doc = new File(['legacy'], 'resume.doc', { type: 'application/msword' })

    const response = await POST(requestWithFile(doc))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.error).toMatch(/\.doc files to PDF or \.docx/)
  })

  test('422 when no text can be extracted', async () => {
    const blank = new File(['   \n\n  '], 'resume.txt', { type: 'text/plain' })

    const response = await POST(requestWithFile(blank))
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.error).toMatch(/scanned image/i)
  })
})
