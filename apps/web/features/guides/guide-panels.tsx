'use client'

import { CirclePlay, ExternalLink, FileText, Play, Upload, X } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useRef, useState, useTransition } from 'react'

import { Banner } from '@/components/states/banner'
import { Button, IconButton } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectItem } from '@/components/ui/select'
import { toast } from '@/components/ui/toaster'
import { PagePanel } from '@/features/shell/right-panel'
import { cn } from '@/lib/utils'

import {
  discardUploadAction,
  prepareGuideUploadAction,
  removeGuideAction,
  saveGuideAction,
  type GuideResult,
} from './actions'
import {
  checkPdfFile,
  GUIDE_TITLE_MAX,
  readGuideDraft,
  youtubeEmbedUrl,
  youtubeIdOf,
  type FileProblem,
  type GuideDraft,
  type GuideError,
  type GuideField,
} from './guide-form'
import { formatFileSize, type Guide } from './types'

type Translate = ReturnType<typeof useTranslations<'guides'>>

/** What the panels need of each model: its machines (for the helper) and plans (to link). */
export type GuideModel = {
  id: string
  name: string
  machines: number
  plans: { id: string; name: string }[]
}

const GUIDE_ERROR: Record<GuideError, Parameters<Translate>[0]> = {
  titleRequired: 'errorTitle',
  titleTooLong: 'errorTitleLong',
  templateRequired: 'errorModel',
  contentRequired: 'errorContent',
  youtubeInvalid: 'errorYoutube',
}

const FILE_ERROR: Record<FileProblem | 'upload', Parameters<Translate>[0]> = {
  notPdf: 'errorNotPdf',
  tooLarge: 'errorTooLarge',
  empty: 'errorEmptyFile',
  upload: 'errorUpload',
}

function useGuidesHref() {
  const params = useSearchParams()
  return (changes: Record<string, string | null>): Route => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    const query = next.toString()
    return `/guides${query ? `?${query}` : ''}` as Route
  }
}

/**
 * The panels on Guias (#63): a guide open (`?guide=<id>`) for everyone, and TL-10 «Adicionar
 * guia» or editing (`?edit=new | <id>`) for the Team Lead. Docked from 1440 px, floating at
 * 1280–1439 px, a sheet below.
 */
export function GuidePanels({
  guides,
  models,
  isLead,
}: {
  guides: readonly Guide[]
  models: readonly GuideModel[]
  isLead: boolean
}) {
  const params = useSearchParams()
  const router = useRouter()
  const hrefWith = useGuidesHref()
  const close = () => {
    router.replace(hrefWith({ guide: null, edit: null }), { scroll: false })
  }

  const edit = params.get('edit')
  if (isLead && edit) {
    const guide = edit === 'new' ? null : guides.find((candidate) => candidate.id === edit)
    if (guide !== undefined && models.length > 0) {
      return (
        <GuideEditor
          key={guide?.id ?? 'new'}
          guide={guide}
          models={models}
          defaultModelId={params.get('model')}
          onClose={close}
        />
      )
    }
  }
  const open = guides.find((candidate) => candidate.id === params.get('guide'))
  if (open) {
    return (
      <GuideViewer
        guide={open}
        planNames={
          models
            .find((model) => model.id === open.templateId)
            ?.plans.filter((plan) => open.planIds.includes(plan.id))
            .map((plan) => plan.name) ?? []
        }
        editHref={isLead ? hrefWith({ guide: null, edit: open.id }) : null}
        onClose={close}
      />
    )
  }
  // Keeps the panel mounted so it can animate out.
  return (
    <PagePanel open={false} title="" onClose={close} footer={null}>
      {null}
    </PagePanel>
  )
}

/** A guide open: the video plays here; the PDF opens in the device's own viewer (TD-032). */
function GuideViewer({
  guide,
  planNames,
  editHref,
  onClose,
}: {
  guide: Guide
  planNames: readonly string[]
  editHref: Route | null
  onClose: () => void
}) {
  const t = useTranslations('guides')
  const locale = useLocale() === 'en' ? 'en' : 'pt'
  const videoId = guide.youtubeUrl ? youtubeIdOf(guide.youtubeUrl) : null

  return (
    <PagePanel
      open
      title={guide.title}
      subtitle={t('viewerSubtitle', { model: guide.modelName })}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} className={editHref ? undefined : 'flex-1'}>
            {t('close')}
          </Button>
          {editHref ? (
            <Button asChild className="flex-1">
              <Link href={editHref} scroll={false}>
                {t('editGuide')}
              </Link>
            </Button>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {videoId ? (
          <section className="flex flex-col gap-2">
            <h3 className="type-overline text-text-tertiary">{t('video')}</h3>
            <VideoPlayer id={videoId} title={guide.title} />
          </section>
        ) : null}
        {guide.file ? (
          <section className="flex flex-col gap-2">
            <h3 className="type-overline text-text-tertiary">{t('pdfFile')}</h3>
            <div className="flex items-center gap-3 rounded-md border border-border-default p-3">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-bg-subtle text-icon-default [&_svg]:size-5"
              >
                <FileText />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="type-body break-all text-text-primary">{guide.file.name}</span>
                <span className="type-mono-sm text-text-tertiary">
                  {t('metaPdf', { size: formatFileSize(guide.file.size, locale) })}
                </span>
              </span>
            </div>
            <Button variant="secondary" asChild>
              <a href={`/guides/${guide.id}/pdf`} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" />
                {t('openPdf')}
              </a>
            </Button>
            <p className="type-body-sm text-text-secondary">{t('openPdfHelp')}</p>
          </section>
        ) : null}
        <section className="flex flex-col gap-2">
          <h3 className="type-overline text-text-tertiary">{t('shownOn')}</h3>
          {planNames.length === 0 ? (
            <p className="type-body-sm text-text-secondary">{t('shownOnNone')}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {planNames.map((name) => (
                <li key={name} className="type-body text-text-primary">
                  {name}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PagePanel>
  )
}

/** Sends the file straight to the bucket through the one-time URL, reporting progress. */
function uploadWithProgress(
  url: string,
  file: File,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<boolean> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest()
    request.open('PUT', url)
    request.setRequestHeader('content-type', 'application/pdf')
    request.setRequestHeader('x-upsert', 'false')
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total)
    }
    request.onload = () => {
      resolve(request.status >= 200 && request.status < 300)
    }
    request.onerror = () => {
      resolve(false)
    }
    request.onabort = () => {
      resolve(false)
    }
    signal.addEventListener('abort', () => {
      request.abort()
    })
    request.send(file)
  })
}

type Upload =
  | { state: 'idle' }
  | { state: 'uploading'; name: string; size: number; progress: number }
  | { state: 'done'; path: string; name: string; size: number }

/** TL-10 «Adicionar guia» (Figma 161:3246), and editing a guide (not drawn: TD-032). */
function GuideEditor({
  guide,
  models,
  defaultModelId,
  onClose,
}: {
  guide: Guide | null
  models: readonly GuideModel[]
  defaultModelId: string | null
  onClose: () => void
}) {
  const t = useTranslations('guides')
  const locale = useLocale() === 'en' ? 'en' : 'pt'
  const router = useRouter()
  const hrefWith = useGuidesHref()
  const formRef = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const chooseButton = useRef<HTMLButtonElement>(null)
  const abort = useRef<AbortController | null>(null)
  const startModel =
    guide?.templateId ??
    models.find((model) => model.id === defaultModelId)?.id ??
    models[0]?.id ??
    ''
  const [draft, setDraft] = useState<Omit<GuideDraft, 'file'>>({
    title: guide?.title ?? '',
    templateId: startModel,
    youtubeUrl: guide?.youtubeUrl ?? '',
    planIds: guide?.planIds ?? [],
  })
  const [upload, setUpload] = useState<Upload>(() =>
    guide?.file && guide.storagePath
      ? { state: 'done', path: guide.storagePath, name: guide.file.name, size: guide.file.size }
      : { state: 'idle' },
  )
  const [fieldError, setFieldError] = useState<{ field: GuideField; message: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [saving, startSaving] = useTransition()
  const [removing, startRemoving] = useTransition()

  const model = models.find((candidate) => candidate.id === draft.templateId)
  const errorOf = (field: GuideField) =>
    fieldError?.field === field ? fieldError.message : undefined

  const showError = (field: GuideField, message: string) => {
    setFieldError({ field, message })
    const target =
      field === 'file'
        ? chooseButton.current
        : formRef.current?.querySelector<HTMLInputElement>(`input[name="${field}"]`)
    target?.focus()
  }

  /** The PDF the guide will point at: the current one, or the one just uploaded. */
  const fileForSave = (): GuideDraft['file'] =>
    upload.state === 'done' ? { path: upload.path, name: upload.name, size: upload.size } : null

  /** × or Cancelar: stops an upload, and deletes a new file the guide never pointed at. */
  const dropUpload = () => {
    abort.current?.abort()
    if (upload.state === 'done' && upload.path !== guide?.storagePath) {
      void discardUploadAction(upload.path)
    }
    setUpload({ state: 'idle' })
  }

  const pickFile = async (file: File) => {
    setFieldError(null)
    const problem = checkPdfFile(file)
    if (problem) {
      showError('file', t(FILE_ERROR[problem]))
      return
    }
    if (!draft.templateId) {
      showError('template', t('errorModel'))
      return
    }
    dropUpload()
    setUpload({ state: 'uploading', name: file.name, size: file.size, progress: 0 })
    const prepared = await prepareGuideUploadAction({
      templateId: draft.templateId,
      name: file.name,
      type: file.type,
      size: file.size,
    })
    if (!prepared.ok) {
      setUpload({ state: 'idle' })
      showError('file', t(FILE_ERROR[prepared.error === 'generic' ? 'upload' : prepared.error]))
      return
    }
    const controller = new AbortController()
    abort.current = controller
    const ok = await uploadWithProgress(
      prepared.signedUrl,
      file,
      (progress) => {
        setUpload((current) => (current.state === 'uploading' ? { ...current, progress } : current))
      },
      controller.signal,
    )
    if (controller.signal.aborted) return
    if (!ok) {
      setUpload({ state: 'idle' })
      showError('file', t('errorUpload'))
      return
    }
    setUpload({ state: 'done', path: prepared.path, name: file.name, size: file.size })
  }

  const fail = (result: GuideResult) => {
    if (result.ok) return
    if ('field' in result) {
      showError(result.field, t(GUIDE_ERROR[result.error]))
      return
    }
    if (result.error === 'notPdf') {
      setUpload({ state: 'idle' })
      showError('file', t('errorNotPdf'))
      return
    }
    setError(result.error === 'notFound' ? t('errorGone') : t('errorGeneric'))
    if (result.error === 'notFound') router.refresh()
  }

  const save = () => {
    setError(null)
    if (upload.state === 'uploading') {
      showError('file', t('errorStillUploading'))
      return
    }
    const file = fileForSave()
    const checked = readGuideDraft({ ...draft, file })
    if (!checked.ok) {
      showError(checked.field, t(GUIDE_ERROR[checked.error]))
      return
    }
    setFieldError(null)
    startSaving(async () => {
      const result = await saveGuideAction({
        ...(guide ? { id: guide.id } : {}),
        ...draft,
        file,
      })
      if (!result.ok) {
        fail(result)
        return
      }
      toast.success(
        guide
          ? t('saved', { title: checked.value.title })
          : t('added', { title: checked.value.title }),
      )
      router.replace(hrefWith({ edit: null, guide: result.id }), { scroll: false })
      router.refresh()
    })
  }

  const remove = () => {
    if (!guide) return
    startRemoving(async () => {
      const result = await removeGuideAction(guide.id)
      setConfirming(false)
      if (result.ok) {
        toast.success(t('removed', { title: guide.title }))
        router.replace(hrefWith({ edit: null, guide: null }), { scroll: false })
        router.refresh()
      } else fail(result)
    })
  }

  const cancel = () => {
    dropUpload()
    onClose()
  }

  return (
    <PagePanel
      open
      title={guide ? t('editTitle') : t('addGuide')}
      subtitle={t('editorSubtitle', { model: model?.name ?? '' })}
      onClose={cancel}
      footer={
        <>
          {guide ? (
            <ConfirmDialog
              open={confirming}
              onOpenChange={setConfirming}
              trigger={<Button variant="secondary">{t('removeGuide')}</Button>}
              tone="destructive"
              title={t('removeTitle', { title: guide.title })}
              message={t('removeMessage')}
              impact={t('removeImpact', { count: guide.planIds.length })}
              confirmLabel={t('removeGuide')}
              cancelLabel={t('cancel')}
              onConfirm={remove}
              confirming={removing}
            />
          ) : (
            <Button variant="secondary" onClick={cancel}>
              {t('cancel')}
            </Button>
          )}
          <Button className="flex-1" onClick={save} loading={saving}>
            {t('saveGuide')}
          </Button>
        </>
      }
    >
      <div ref={formRef} className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        <Input
          name="title"
          label={t('guideTitle')}
          value={draft.title}
          maxLength={GUIDE_TITLE_MAX}
          error={errorOf('title')}
          onChange={(event) => {
            setDraft((current) => ({ ...current, title: event.target.value }))
          }}
          autoComplete="off"
          required
        />
        <Select
          label={t('model')}
          value={draft.templateId}
          error={errorOf('template')}
          helper={model ? t('modelHelper', { machines: model.machines }) : undefined}
          disabled={upload.state !== 'idle' || guide !== null}
          onValueChange={(templateId) => {
            setDraft((current) => ({ ...current, templateId, planIds: [] }))
          }}
        >
          {models.map((candidate) => (
            <SelectItem key={candidate.id} value={candidate.id}>
              {candidate.name}
            </SelectItem>
          ))}
        </Select>
        <section className="flex flex-col gap-2">
          <h3 className="type-overline text-text-tertiary">{t('pdfFile')}</h3>
          <input
            ref={fileInput}
            // The visible «Escolher PDF» button opens it; kept out of the Tab order.
            tabIndex={-1}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            aria-label={t('choosePdf')}
            aria-invalid={errorOf('file') ? true : undefined}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void pickFile(file)
            }}
          />
          {upload.state === 'idle' ? (
            <button
              type="button"
              ref={chooseButton}
              onClick={() => fileInput.current?.click()}
              className={cn(
                'flex min-h-20 w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed px-4 py-3 text-center transition-colors duration-(--duration-hover) ease-standard hover:bg-bg-subtle',
                errorOf('file') ? 'border-status-danger-dot' : 'border-border-strong',
              )}
            >
              <Upload aria-hidden="true" className="size-5 text-icon-default" />
              <span className="type-label text-text-primary">{t('choosePdf')}</span>
              <span className="type-body-sm text-text-secondary">{t('choosePdfHelp')}</span>
            </button>
          ) : (
            <div className="flex flex-col gap-2 rounded-md border border-border-default p-3">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-bg-subtle text-icon-default [&_svg]:size-5"
                >
                  <FileText />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="type-body break-all text-text-primary">{upload.name}</span>
                  <span className="type-mono-sm text-text-tertiary" aria-live="polite">
                    {upload.state === 'uploading'
                      ? t('uploading', { percent: Math.round(upload.progress * 100) })
                      : t('metaPdf', { size: formatFileSize(upload.size, locale) })}
                  </span>
                </span>
                <IconButton
                  label={upload.state === 'uploading' ? t('cancelUpload') : t('removePdf')}
                  icon={<X />}
                  onClick={dropUpload}
                />
              </div>
              {upload.state === 'uploading' ? (
                <div
                  role="progressbar"
                  aria-label={t('uploadProgress')}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(upload.progress * 100)}
                  className="h-1 overflow-hidden rounded-full bg-bg-muted"
                >
                  <div
                    className="h-full rounded-full bg-action-primary transition-[width] duration-(--duration-micro) ease-standard"
                    style={{ width: `${String(Math.round(upload.progress * 100))}%` }}
                  />
                </div>
              ) : null}
            </div>
          )}
          {errorOf('file') ? (
            <p role="alert" className="text-status-danger-text type-body-sm">
              {errorOf('file')}
            </p>
          ) : null}
        </section>
        <Input
          name="youtube"
          label={t('youtube')}
          icon={<CirclePlay />}
          inputMode="url"
          placeholder="youtube.com/watch?v=…"
          value={draft.youtubeUrl}
          error={errorOf('youtube')}
          helper={t('youtubeHelper')}
          onChange={(event) => {
            setDraft((current) => ({ ...current, youtubeUrl: event.target.value }))
          }}
          autoComplete="off"
        />
        <section className="flex flex-col gap-2">
          <h3 className="type-overline text-text-tertiary">{t('linkPlans')}</h3>
          {model && model.plans.length > 0 ? (
            <ul className="flex flex-col">
              {model.plans.map((plan) => (
                <li key={plan.id}>
                  <Checkbox
                    label={plan.name}
                    checked={draft.planIds.includes(plan.id)}
                    onCheckedChange={(checked) => {
                      setDraft((current) => ({
                        ...current,
                        planIds:
                          checked === true
                            ? [...current.planIds, plan.id]
                            : current.planIds.filter((id) => id !== plan.id),
                      }))
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="type-body-sm text-text-secondary">{t('noPlans')}</p>
          )}
          <p className="type-body-sm text-text-secondary">{t('linkPlansHelp')}</p>
        </section>
      </div>
    </PagePanel>
  )
}

/**
 * The video loads only when asked: a play button first, then the youtube-nocookie player. Nothing
 * is fetched from YouTube until then (floor Wi-Fi, privacy), and the third-party player's own
 * markup stays out of the page until someone wants it.
 */
function VideoPlayer({ id, title }: { id: string; title: string }) {
  const t = useTranslations('guides')
  const [playing, setPlaying] = useState(false)
  return (
    <div className="aspect-video overflow-hidden rounded-md border border-border-default bg-bg-subtle">
      {playing ? (
        <iframe
          src={`${youtubeEmbedUrl(id)}&autoplay=1`}
          title={t('videoTitle', { title })}
          className="size-full"
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setPlaying(true)
          }}
          className="flex size-full flex-col items-center justify-center gap-2 text-text-primary transition-colors duration-(--duration-hover) ease-standard hover:bg-bg-muted"
        >
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-full bg-action-primary text-action-primary-text [&_svg]:size-5"
          >
            <Play />
          </span>
          <span className="type-label">{t('playVideo')}</span>
        </button>
      )}
    </div>
  )
}
