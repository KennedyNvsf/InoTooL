import { describe, expect, it } from 'vitest'

import { HEALTH_STATES } from '@inotool/domain'

import en from '../../messages/en.json'
import pt from '../../messages/pt.json'

import { HEALTH_MESSAGE_KEY, TONE_BY_HEALTH, TONE_CLASSES } from './tone'

describe('status tone', () => {
  it('maps every health state to its tone (red only for overdue)', () => {
    expect(TONE_BY_HEALTH).toEqual({
      ok: 'ok',
      due_soon: 'warning',
      overdue: 'danger',
      no_plan: 'neutral',
    })
    const danger = HEALTH_STATES.filter((state) => TONE_BY_HEALTH[state] === 'danger')
    expect(danger).toEqual(['overdue'])
  })

  it('has the Figma health words in PT and a translation in EN', () => {
    const words = HEALTH_STATES.map((state) => pt.health[HEALTH_MESSAGE_KEY[state]])
    expect(words).toEqual(['Em atraso', 'A vencer', 'Em dia', 'Sem plano'])
    for (const state of HEALTH_STATES) expect(en.health[HEALTH_MESSAGE_KEY[state]]).toBeTruthy()
  })

  it('pairs each tone with its status background and text colour', () => {
    expect(TONE_CLASSES.danger).toBe('bg-status-danger-bg text-status-danger-fg')
    expect(TONE_CLASSES.neutral).toBe('bg-status-neutral-bg text-status-neutral-fg')
  })
})
