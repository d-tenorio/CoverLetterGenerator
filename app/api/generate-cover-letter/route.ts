import { NextResponse } from 'next/server'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { mapGeminiError, withRetry } from '@/lib/gemini'
import { iterableToReadableStream } from '@/lib/stream'

// Cover-letter generation is a non-streaming Gemini call that can take tens of
// seconds (2.5 Flash "thinking" + large PDF-extracted resumes + retry backoff).
// Without this the function inherits Vercel's short default timeout and the
// gateway kills it with FUNCTION_INVOCATION_TIMEOUT (504). 60s is the max on
// Hobby and safe on every plan.
export const maxDuration = 60

export async function POST(req: Request) {
  const apiKey = process.env.GOOGLE_API_KEY;

  if (!apiKey) {
    console.error('GOOGLE_API_KEY is not set.')
    return NextResponse.json(
      { error: 'Server is not configured with an API key. Set GOOGLE_API_KEY in .env.' },
      { status: 500 }
    )
  }

  const genAI = new GoogleGenerativeAI(apiKey as string)

  const data = await req.json()

  try {
   const prompt = `
      Act as an expert Career Consultant and Executive Copywriter. Write a high-conversion, professional cover letter for ${data.fullName} applying for the ${data.positionTitle} role at ${data.companyName}.

      INPUT DATA:
      - Job Description: ${data.roleDescription}
      - Applicant's Resume: ${data.resume}
      - Company Context/Recent News: ${data.companyDetails}

      WRITING GUIDELINES:
      1. THE HOOK: Do NOT start with generic phrases like "I am writing to express my interest." Start with a strong opening that connects ${data.fullName}'s top expertise directly to ${data.companyName}'s current needs or mission.
      2. EVIDENCE: Select 2-3 specific achievements from the resume that include metrics (e.g., %, $, or time saved). 
      3. TECHNICAL PROBLEM-SOLVING: Include a brief mention of a specific coding challenge or technical problem solved from the resume to demonstrate problem-solving skills.
      4. CULTURE & AGILITY: Emphasize a collaborative approach, experience with Agile development, and a passion for continuous learning.
      5. THE "WHY": Use the provided Company Details to explain exactly why ${data.fullName} is interested in ${data.companyName} specifically (e.g., their recent products or industry leadership).

      STRICT CONSTRAINTS:
      - LENGTH: Strictly no longer than ${data.coverLetterLength}.
      - HONESTY: Do NOT mention any skills or experiences not found in the resume. Do not hallucinate details.
      - NO Markdown: Use standard paragraph spacing and plain text only.
      - TONE: Professional, confident, and warm.
      - CALL TO ACTION: End with a proactive request for an interview.

      Format the response as a formal business letter.
    `;

    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' })
    // Acquire the stream inside the try: in @google/generative-ai the promise
    // rejects on HTTP errors (400/429/503) *before* any bytes are sent, so
    // withRetry still retries transient failures and the catch below can still
    // return a JSON error. Only once the stream is flowing do we commit to a
    // streaming response — which keeps the Vercel gateway fed and avoids 504s.
    const { stream } = await withRetry(() => model.generateContentStream(prompt))
    const body = iterableToReadableStream(stream, chunk => chunk.text())

    return new Response(body, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  } catch (error) {
    console.error('Error generating cover letter:', error)
    const { status, message } = mapGeminiError(error)
    return NextResponse.json({ error: message }, { status })
  }
}

