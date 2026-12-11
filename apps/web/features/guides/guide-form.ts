/**
 * Guides (TL-10, #63): the rules the panel and the server action share, free of Zod so the client
 * bundle doesn't load it (see field-types.ts). The database repeats them as CHECKs on `guides`.
 */

/** Matches the `guides` bucket and `guides.file_size` (25 MB). */
export const GUIDE_MAX_BYTES = 26_214_400
export const GUIDE_TITLE_MAX = 120

/** Same pattern as the `guides.youtube_url` CHECK: watch links and youtu.be short links only. */
const YOUTUBE_PATTERN =
  /^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})([&?][^\s]*)?$/

/** The 11-character video id from a YouTube link the database accepts, or null. */
export function youtubeIdOf(url: string): string | null {
  return YOUTUBE_PATTERN.exec(url.trim())?.[3] ?? null
}

/** Accepts a link typed without `https://` («youtube.com/watch?v=…»), as people often paste. */
export function normalizeYoutubeUrl(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  return /^https?:\/\//i.test(trimmed)
    ? trimmed.replace(/^http:/i, 'https:')
    : `https://${trimmed.replace(/^\/+/, '')}`
}

/** The privacy-enhanced player, the only video host the CSP allows. */
export function youtubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0`
}

/** An uploaded PDF in the model's folder, waiting to be saved with the guide. */
export type GuideFile = { path: string; name: string; size: number }

/** What the panel holds. `file` is the PDF already uploaded (new, or the guide's current one). */
export type GuideDraft = {
  title: string
  templateId: string
  file: GuideFile | null
  youtubeUrl: string
  planIds: string[]
}

export type GuideField = 'title' | 'template' | 'file' | 'youtube'

export type GuideError =
  'titleRequired' | 'titleTooLong' | 'templateRequired' | 'contentRequired' | 'youtubeInvalid'

export type GuideValues = {
  title: string
  templateId: string
  file: GuideFile | null
  youtubeUrl: string | null
  planIds: string[]
}

export type GuideCheck =
  { ok: true; value: GuideValues } | { ok: false; field: GuideField; error: GuideError }

/** «Ficheiro PDF» on the device: refused before uploading if not a PDF or too large. */
export type FileProblem = 'notPdf' | 'tooLarge' | 'empty'

export function checkPdfFile(file: {
  name: string
  type: string
  size: number
}): FileProblem | null {
  if (file.size === 0) return 'empty'
  if (file.size > GUIDE_MAX_BYTES) return 'tooLarge'
  const looksPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  return looksPdf ? null : 'notPdf'
}

/** Checks the draft in the order the panel shows the fields. */
export function readGuideDraft(draft: GuideDraft): GuideCheck {
  const title = draft.title.trim()
  if (!title) return { ok: false, field: 'title', error: 'titleRequired' }
  if (title.length > GUIDE_TITLE_MAX) return { ok: false, field: 'title', error: 'titleTooLong' }
  if (!draft.templateId) return { ok: false, field: 'template', error: 'templateRequired' }

  const youtube = normalizeYoutubeUrl(draft.youtubeUrl)
  if (youtube && !youtubeIdOf(youtube)) {
    return { ok: false, field: 'youtube', error: 'youtubeInvalid' }
  }
  if (!draft.file && !youtube) return { ok: false, field: 'file', error: 'contentRequired' }

  return {
    ok: true,
    value: {
      title,
      templateId: draft.templateId,
      file: draft.file,
      youtubeUrl: youtube || null,
      planIds: [...new Set(draft.planIds)],
    },
  }
}
