'use client'

import { ChevronRight, UserPlus } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useRef, useState, useTransition } from 'react'

import { Banner } from '@/components/states/banner'
import { EmptyState } from '@/components/states/empty-state'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DetailRow } from '@/components/ui/detail-row'
import { Input } from '@/components/ui/input'
import { RadioCards } from '@/components/ui/radio-cards'
import { Switch } from '@/components/ui/switch'
import { Tag } from '@/components/ui/tag'
import { toast } from '@/components/ui/toaster'
import { PagePanel } from '@/features/shell/right-panel'
import { formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'

import { addPersonAction, savePersonAction, setActiveAction, type TeamResult } from './actions'
import {
  matchesFilter,
  readFilter,
  TEAM_FILTERS,
  type Role,
  type TeamFilter,
  type TeamPerson,
  type TeamSector,
} from './types'

const ROLES: readonly Role[] = ['tecnico', 'team_lead', 'consulta']
const FILTER_LABEL = {
  all: 'filterAll',
  tecnico: 'filterTecnico',
  team_lead: 'filterLead',
  consulta: 'filterConsulta',
  'no-access': 'filterNoAccess',
  inactive: 'filterInactive',
} as const satisfies Record<TeamFilter, string>

/**
 * Team TL-03 (Figma 56:801): filters, the team table (cards on phones) and the person in the
 * right panel; «Adicionar pessoa» opens the same panel empty. The selected filter and person
 * live in the URL (`?filter=…&person=<id|new>`), so a reload or a link keeps them.
 */
export function TeamView({
  people,
  sectors,
  meId,
}: {
  people: readonly TeamPerson[]
  sectors: readonly TeamSector[]
  meId: string
}) {
  const t = useTranslations('team')
  const tRoles = useTranslations('firstAccess.roles')
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const filter = readFilter(params.get('filter'))
  const selected = params.get('person')
  const visible = people.filter((person) => matchesFilter(person, filter))
  const open =
    selected === 'new' ? 'new' : (people.find((person) => person.id === selected) ?? null)
  const sectorName = new Map(sectors.map((sector) => [sector.id, sector.name]))

  const hrefWith = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    const query = next.toString()
    return `${pathname}${query ? `?${query}` : ''}` as Route
  }

  // Esc or ✕ closes the panel; focus goes back to the row that opened it.
  const lastOpened = useRef<string | null>(null)
  useEffect(() => {
    if (selected) {
      lastOpened.current = selected
      return
    }
    const id = lastOpened.current
    if (!id) return
    lastOpened.current = null
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-person-row="${CSS.escape(id)}"]`)?.focus()
    })
  }, [selected])

  const close = () => {
    router.replace(hrefWith({ person: null }), { scroll: false })
  }

  const accessTags = (person: TeamPerson) => {
    if (person.role === 'team_lead') return [<Tag key="all">{t('allSectors')}</Tag>]
    if (person.role === 'consulta') return [<Tag key="view">{t('viewOnly')}</Tag>]
    if (person.sectorIds.length === 0) return [<Tag key="none">{t('noAccess')}</Tag>]
    return person.sectorIds.map((id) => (
      <Tag key={id} tone="brand">
        {sectorName.get(id) ?? '—'}
      </Tag>
    ))
  }

  return (
    <>
      <nav aria-label={t('filters')} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {TEAM_FILTERS.map((option) => {
          const count = people.filter((person) => matchesFilter(person, option)).length
          const current = option === filter
          return (
            <Link
              key={option}
              href={hrefWith({ filter: option === 'all' ? null : option })}
              aria-current={current ? 'page' : undefined}
              scroll={false}
              className={cn(
                'flex min-h-control-lg shrink-0 items-center gap-2 rounded-sm px-3 type-label-sm transition-colors duration-(--duration-hover) ease-standard desktop:min-h-control-sm',
                current ? 'bg-bg-selected text-text-brand' : 'text-text-primary hover:bg-bg-muted',
              )}
            >
              {t(FILTER_LABEL[option])}
              <span className="type-mono-sm text-text-tertiary">{count}</span>
            </Link>
          )
        })}
      </nav>

      {visible.length === 0 ? (
        <EmptyState title={t('empty')} description={t('emptyBody')} className="py-8" />
      ) : (
        <div className="overflow-hidden rounded-md border border-border-default">
          <div
            aria-hidden="true"
            className="hidden h-9 items-center gap-4 border-b border-border-default bg-bg-subtle px-4 type-label-xs text-text-secondary tablet:flex"
          >
            <span className="flex-1">{t('colPerson')}</span>
            <span className="w-16">{t('colWorkId')}</span>
            <span className="w-24">{t('colRole')}</span>
            <span className="w-44">{t('colAccess')}</span>
            <span className="w-4" />
          </div>
          <ul>
            {visible.map((person) => {
              const current = selected === person.id
              return (
                <li key={person.id} className="border-b border-border-default last:border-b-0">
                  <Link
                    href={hrefWith({ person: person.id })}
                    scroll={false}
                    data-person-row={person.id}
                    aria-current={current ? 'true' : undefined}
                    aria-label={t('open', { name: person.fullName })}
                    className={cn(
                      'flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors duration-(--duration-hover) ease-standard tablet:h-15 tablet:flex-nowrap tablet:py-0',
                      current ? 'bg-bg-selected' : 'hover:bg-bg-subtle',
                      !person.isActive && 'opacity-70',
                    )}
                  >
                    <span className="flex min-w-0 flex-1 basis-full items-center gap-2.5 tablet:basis-0">
                      <Avatar initials={person.initials} />
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span
                          className={cn(
                            'truncate type-label',
                            current ? 'text-text-brand' : 'text-text-primary',
                          )}
                        >
                          {person.fullName}
                        </span>
                        <span className="truncate type-body-sm text-text-secondary">
                          {person.email}
                        </span>
                      </span>
                    </span>
                    <span className="hidden w-16 type-mono text-text-primary tablet:block">
                      {person.workIdLast4}
                    </span>
                    <span className="w-24 max-tablet:w-auto">
                      {person.isActive ? (
                        <Tag>{tRoles(person.role)}</Tag>
                      ) : (
                        <Tag>{t('inactive')}</Tag>
                      )}
                    </span>
                    <span className="flex flex-wrap gap-1 tablet:w-44">{accessTags(person)}</span>
                    <ChevronRight
                      aria-hidden="true"
                      className="ml-auto size-4 shrink-0 text-icon-default tablet:ml-0"
                    />
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {open === 'new' ? (
        <AddPersonPanel
          sectors={sectors}
          onClose={close}
          onAdded={(id) => {
            router.replace(hrefWith({ person: id, filter: null }), { scroll: false })
          }}
        />
      ) : open ? (
        <PersonPanel
          key={open.id}
          person={open}
          sectors={sectors}
          isMe={open.id === meId}
          onClose={close}
        />
      ) : (
        <PagePanel open={false} title="" onClose={close} footer={null}>
          {null}
        </PagePanel>
      )}
    </>
  )
}

/** «Adicionar pessoa» in the page header. */
export function AddPersonButton() {
  const t = useTranslations('team')
  const params = useSearchParams()
  const pathname = usePathname()
  const next = new URLSearchParams(params)
  next.set('person', 'new')
  return (
    <Button asChild>
      <Link href={`${pathname}?${next.toString()}` as Route} scroll={false}>
        <UserPlus aria-hidden="true" className="size-4" />
        {t('add')}
      </Link>
    </Button>
  )
}

function errorMessage(t: ReturnType<typeof useTranslations<'team'>>, result: TeamResult) {
  if (result.ok) return ''
  if (result.error === 'duplicate') return t('errorDuplicate')
  if (result.error === 'invalid') return t('errorInvalid')
  return t('errorGeneric')
}

/** Role cards and, for técnicos, sector access switches (shared by edit and add). */
function RoleAndAccess({
  role,
  onRole,
  sectorIds,
  onSectors,
  sectors,
  roleLocked,
}: {
  role: Role
  onRole: (role: Role) => void
  sectorIds: readonly string[]
  onSectors: (ids: string[]) => void
  sectors: readonly TeamSector[]
  roleLocked: boolean
}) {
  const t = useTranslations('team')
  const tRoles = useTranslations('firstAccess.roles')
  return (
    <>
      <section className="flex flex-col gap-2">
        <h3 className="type-overline text-text-tertiary">{t('groupProfile')}</h3>
        <RadioCards
          label={t('groupProfile')}
          value={role}
          disabled={roleLocked}
          options={ROLES.map((option) => ({
            value: option,
            label: tRoles(option),
            description: t(`roleBody.${option}`),
          }))}
          onChange={onRole}
        />
      </section>
      <section className="flex flex-col gap-1">
        <h3 className="type-overline text-text-tertiary">{t('groupAccess')}</h3>
        {role === 'tecnico' ? (
          <>
            <p className="type-body-sm text-text-secondary">{t('accessBody')}</p>
            {sectors.map((sector) => (
              <div key={sector.id} className="border-b border-border-default">
                <Switch
                  label={sector.name}
                  checked={sectorIds.includes(sector.id)}
                  onCheckedChange={(on) => {
                    onSectors(
                      on ? [...sectorIds, sector.id] : sectorIds.filter((id) => id !== sector.id),
                    )
                  }}
                />
              </div>
            ))}
          </>
        ) : (
          <p className="type-body-sm text-text-secondary">
            {role === 'team_lead' ? t('accessLead') : t('accessConsulta')}
          </p>
        )}
      </section>
    </>
  )
}

function PersonPanel({
  person,
  sectors,
  isMe,
  onClose,
}: {
  person: TeamPerson
  sectors: readonly TeamSector[]
  isMe: boolean
  onClose: () => void
}) {
  const t = useTranslations('team')
  const tRoles = useTranslations('firstAccess.roles')
  const locale = useLocale() === 'en' ? 'en' : 'pt'
  const router = useRouter()
  const [fullName, setFullName] = useState(person.fullName)
  const [role, setRole] = useState<Role>(person.role)
  const [sectorIds, setSectorIds] = useState<string[]>(person.sectorIds)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [saving, startSaving] = useTransition()
  const [changingAccess, startAccess] = useTransition()

  const save = () => {
    setError(null)
    startSaving(async () => {
      const result = await savePersonAction(person.id, { fullName, role, sectorIds })
      if (result.ok) {
        toast.success(t('saved', { name: fullName.trim() }))
        router.refresh()
      } else setError(errorMessage(t, result))
    })
  }

  const setActive = (active: boolean) => {
    startAccess(async () => {
      const result = await setActiveAction(person.id, active)
      setConfirming(false)
      if (result.ok) {
        toast.success(t(active ? 'reactivated' : 'deactivated', { name: person.fullName }))
        router.refresh()
      } else toast.error(t('errorGeneric'))
    })
  }

  return (
    <PagePanel
      open
      title={person.fullName}
      subtitle={t('panelSubtitle', { workId: person.workIdLast4, role: tRoles(person.role) })}
      onClose={onClose}
      footer={
        <>
          {isMe ? null : person.isActive ? (
            <ConfirmDialog
              open={confirming}
              onOpenChange={setConfirming}
              tone="destructive"
              title={t('confirmTitle', { name: person.fullName })}
              message={t('confirmMessage')}
              confirmLabel={t('deactivate')}
              cancelLabel={t('cancel')}
              confirming={changingAccess}
              onConfirm={() => {
                setActive(false)
              }}
              trigger={<Button variant="secondary">{t('deactivate')}</Button>}
            />
          ) : (
            <Button
              variant="secondary"
              loading={changingAccess}
              onClick={() => {
                setActive(true)
              }}
            >
              {t('reactivate')}
            </Button>
          )}
          <Button onClick={save} loading={saving}>
            {t('save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        <Input
          label={t('name')}
          value={fullName}
          onChange={(event) => {
            setFullName(event.target.value)
          }}
          autoComplete="off"
        />
        <RoleAndAccess
          role={role}
          onRole={setRole}
          sectorIds={sectorIds}
          onSectors={setSectorIds}
          sectors={sectors}
          roleLocked={isMe}
        />
        <section className="flex flex-col">
          <h3 className="type-overline text-text-tertiary">{t('groupDetails')}</h3>
          <dl>
            <DetailRow label={t('email')} value={person.email} />
            <DetailRow label={t('workId')} value={person.workIdLast4} mono />
            {person.addedBy ? (
              <DetailRow
                label={t('addedBy')}
                value={t('addedByValue', {
                  name: person.addedBy,
                  date: formatShortDate(person.addedAt, locale),
                })}
              />
            ) : null}
          </dl>
        </section>
      </div>
    </PagePanel>
  )
}

function AddPersonPanel({
  sectors,
  onClose,
  onAdded,
}: {
  sectors: readonly TeamSector[]
  onClose: () => void
  onAdded: (id: string) => void
}) {
  const t = useTranslations('team')
  const router = useRouter()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [workId, setWorkId] = useState('')
  const [role, setRole] = useState<Role>('tecnico')
  const [sectorIds, setSectorIds] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [adding, startAdding] = useTransition()

  const add = () => {
    setError(null)
    startAdding(async () => {
      const result = await addPersonAction({ fullName, email, workId, role, sectorIds })
      if (result.ok) {
        toast.success(t('added', { name: fullName.trim() }))
        router.refresh()
        onAdded(result.id)
      } else setError(errorMessage(t, result))
    })
  }

  return (
    <PagePanel
      open
      title={t('addTitle')}
      subtitle={t('addSubtitle')}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button onClick={add} loading={adding}>
            {t('addSubmit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error ? <Banner tone="error" title={error} /> : null}
        <Input
          label={t('name')}
          value={fullName}
          onChange={(event) => {
            setFullName(event.target.value)
          }}
          autoComplete="off"
          required
        />
        <Input
          label={t('email')}
          type="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
          }}
          autoComplete="off"
          required
        />
        <Input
          label={t('workId')}
          helper={t('workIdHelper')}
          value={workId}
          onChange={(event) => {
            setWorkId(event.target.value)
          }}
          autoComplete="off"
          required
        />
        <RoleAndAccess
          role={role}
          onRole={setRole}
          sectorIds={sectorIds}
          onSectors={setSectorIds}
          sectors={sectors}
          roleLocked={false}
        />
      </div>
    </PagePanel>
  )
}
