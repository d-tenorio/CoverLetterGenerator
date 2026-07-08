import { NextResponse } from 'next/server'
import { EmptyTextError, parseResume, UnsupportedFileTypeError } from '@/lib/parse-resume'

const MAX_FILE_SIZE = 1024 * 1024 // 1MB, as promised in the UI

export async function POST(req: Request) {
  const formData = await req.formData().catch(() => null)
  const file = formData?.get('file')

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Please choose a file to upload.' }, { status: 400 })
  }
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: 'File is too large (max 1MB).' }, { status: 400 })
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const text = await parseResume(bytes, file.name)
    return NextResponse.json({ text })
  } catch (error) {
    if (error instanceof UnsupportedFileTypeError) {
      return NextResponse.json(
        { error: 'Only .txt, .pdf, and .docx files are supported. Please convert .doc files to PDF or .docx.' },
        { status: 400 }
      )
    }
    if (error instanceof EmptyTextError) {
      return NextResponse.json(
        { error: "Couldn't find any text in this file — it may be a scanned image. Please paste your resume text instead." },
        { status: 422 }
      )
    }
    console.error('Error parsing resume file:', error)
    return NextResponse.json(
      { error: 'Failed to read this file. Please paste your resume text instead.' },
      { status: 500 }
    )
  }
}
