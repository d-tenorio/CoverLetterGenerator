import mammoth from 'mammoth'
import { PDFParse } from 'pdf-parse'

export class UnsupportedFileTypeError extends Error {
  constructor(extension: string) {
    super(`Unsupported file type: ${extension || '(none)'}`)
    this.name = 'UnsupportedFileTypeError'
  }
}

export class EmptyTextError extends Error {
  constructor() {
    super('No extractable text found in file')
    this.name = 'EmptyTextError'
  }
}

async function extractPdfText(bytes: Uint8Array): Promise<string> {
  // pdf-parse transfers ownership of the array to its worker, so hand it a copy
  const parser = new PDFParse({ data: bytes.slice() })
  try {
    const result = await parser.getText({ pageJoiner: '' })
    return result.text
  } finally {
    await parser.destroy()
  }
}

async function extractDocxText(bytes: Uint8Array): Promise<string> {
  const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) })
  return result.value
}

function normalize(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function parseResume(bytes: Uint8Array, filename: string): Promise<string> {
  const dotIndex = filename.lastIndexOf('.')
  const extension = dotIndex === -1 ? '' : filename.slice(dotIndex + 1).toLowerCase()

  let raw: string
  switch (extension) {
    case 'pdf':
      raw = await extractPdfText(bytes)
      break
    case 'docx':
      raw = await extractDocxText(bytes)
      break
    case 'txt':
      raw = new TextDecoder('utf-8').decode(bytes)
      break
    default:
      throw new UnsupportedFileTypeError(extension)
  }

  const text = normalize(raw)
  if (!text) throw new EmptyTextError()
  return text
}
