import { describe, expect, it } from 'vitest'

import {
  checkPdfFile,
  GUIDE_MAX_BYTES,
  normalizeYoutubeUrl,
  readGuideDraft,
  youtubeIdOf,
  type GuideDraft,
} from './guide-form'

const FILE = { path: 't/f.pdf', name: 'Aneis_e_cursores_rev2.pdf', size: 1_100_000 }

function draft(overrides: Partial<GuideDraft> = {}): GuideDraft {
  return {
    title: 'Ajuste dos anéis e cursores',
    templateId: 't',
    file: FILE,
    youtubeUrl: '',
    planIds: ['p1'],
    ...overrides,
  }
}

describe('youtube links', () => {
  it('reads the video id from the links the database accepts', () => {
    expect(youtubeIdOf('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(youtubeIdOf('https://youtu.be/dQw4w9WgXcQ?t=30')).toBe('dQw4w9WgXcQ')
    expect(youtubeIdOf('https://youtube.com/watch?v=dQw4w9WgXcQ&list=x')).toBe('dQw4w9WgXcQ')
  })

  it('refuses other sites and malformed ids', () => {
    expect(youtubeIdOf('https://vimeo.com/123')).toBeNull()
    expect(youtubeIdOf('https://www.youtube.com/watch?v=short')).toBeNull()
    expect(youtubeIdOf('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBeNull()
  })

  it('adds https to a pasted link without it', () => {
    expect(normalizeYoutubeUrl(' youtube.com/watch?v=dQw4w9WgXcQ ')).toBe(
      'https://youtube.com/watch?v=dQw4w9WgXcQ',
    )
    expect(normalizeYoutubeUrl('http://youtu.be/dQw4w9WgXcQ')).toBe('https://youtu.be/dQw4w9WgXcQ')
    expect(normalizeYoutubeUrl('  ')).toBe('')
  })
})

describe('checkPdfFile', () => {
  it('accepts a PDF within 25 MB', () => {
    expect(checkPdfFile({ name: 'a.pdf', type: 'application/pdf', size: 10 })).toBeNull()
    expect(checkPdfFile({ name: 'A.PDF', type: '', size: GUIDE_MAX_BYTES })).toBeNull()
  })

  it('refuses other files, empty ones and anything over 25 MB', () => {
    expect(checkPdfFile({ name: 'a.docx', type: 'application/msword', size: 10 })).toBe('notPdf')
    expect(checkPdfFile({ name: 'a.pdf', type: 'application/pdf', size: 0 })).toBe('empty')
    expect(
      checkPdfFile({ name: 'a.pdf', type: 'application/pdf', size: GUIDE_MAX_BYTES + 1 }),
    ).toBe('tooLarge')
  })
})

describe('readGuideDraft', () => {
  it('accepts a PDF guide linked to plans', () => {
    expect(readGuideDraft(draft({ title: '  Ajuste  ', planIds: ['p1', 'p1'] }))).toEqual({
      ok: true,
      value: { title: 'Ajuste', templateId: 't', file: FILE, youtubeUrl: null, planIds: ['p1'] },
    })
  })

  it('accepts a video-only guide', () => {
    expect(readGuideDraft(draft({ file: null, youtubeUrl: 'youtu.be/dQw4w9WgXcQ' }))).toMatchObject(
      { ok: true, value: { youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ' } },
    )
  })

  it('points at the first field in error', () => {
    expect(readGuideDraft(draft({ title: ' ' }))).toMatchObject({ field: 'title' })
    expect(readGuideDraft(draft({ title: 'x'.repeat(121) }))).toMatchObject({
      error: 'titleTooLong',
    })
    expect(readGuideDraft(draft({ templateId: '' }))).toMatchObject({ field: 'template' })
    expect(readGuideDraft(draft({ youtubeUrl: 'https://vimeo.com/1' }))).toMatchObject({
      field: 'youtube',
      error: 'youtubeInvalid',
    })
    expect(readGuideDraft(draft({ file: null }))).toMatchObject({
      field: 'file',
      error: 'contentRequired',
    })
  })
})
