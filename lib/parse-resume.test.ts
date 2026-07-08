import JSZip from 'jszip'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { describe, expect, test } from 'vitest'
import { EmptyTextError, parseResume, UnsupportedFileTypeError } from './parse-resume'

async function buildPdf(lines: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const page = doc.addPage()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  lines.forEach((line, i) => {
    page.drawText(line, { x: 50, y: page.getHeight() - 50 - i * 20, size: 12, font })
  })
  return doc.save()
}

async function buildDocx(paragraphs: string[]): Promise<Uint8Array> {
  const zip = new JSZip()
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  )
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  )
  const body = paragraphs.map(p => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join('')
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${body}</w:body>
</w:document>`
  )
  return zip.generateAsync({ type: 'uint8array' })
}

describe('parseResume', () => {
  test('extracts text from a PDF', async () => {
    const pdf = await buildPdf(['Jane Doe - Frontend Engineer', 'Cut page load time by 40% at WidgetCo'])

    const text = await parseResume(pdf, 'resume.pdf')

    expect(text).toContain('Jane Doe - Frontend Engineer')
    expect(text).toContain('Cut page load time by 40% at WidgetCo')
  })

  test('extracts text from a .docx', async () => {
    const docx = await buildDocx(['Jane Doe', 'Led migration to TypeScript'])

    const text = await parseResume(docx, 'resume.docx')

    expect(text).toContain('Jane Doe')
    expect(text).toContain('Led migration to TypeScript')
  })

  test('decodes .txt as UTF-8', async () => {
    const txt = new TextEncoder().encode('Plain text résumé')

    const text = await parseResume(txt, 'resume.txt')

    expect(text).toBe('Plain text résumé')
  })

  test('is case-insensitive about the extension', async () => {
    const txt = new TextEncoder().encode('hello')

    await expect(parseResume(txt, 'RESUME.TXT')).resolves.toBe('hello')
  })

  test('rejects unsupported file types, including legacy .doc', async () => {
    const bytes = new TextEncoder().encode('irrelevant')

    await expect(parseResume(bytes, 'resume.doc')).rejects.toBeInstanceOf(UnsupportedFileTypeError)
    await expect(parseResume(bytes, 'photo.png')).rejects.toBeInstanceOf(UnsupportedFileTypeError)
    await expect(parseResume(bytes, 'noextension')).rejects.toBeInstanceOf(UnsupportedFileTypeError)
  })

  test('throws EmptyTextError for a PDF with no extractable text', async () => {
    const blankPdf = await buildPdf([])

    await expect(parseResume(blankPdf, 'scanned.pdf')).rejects.toBeInstanceOf(EmptyTextError)
  })

  test('collapses excessive blank lines', async () => {
    const txt = new TextEncoder().encode('First\n\n\n\n\nSecond')

    const text = await parseResume(txt, 'resume.txt')

    expect(text).toBe('First\n\nSecond')
  })
})
