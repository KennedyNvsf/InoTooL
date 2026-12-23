import { describe, expect, it } from 'vitest'

import { parsePush, pushTarget } from './push-message'

describe('parsePush', () => {
  it('reads the dispatcher message', () => {
    expect(
      parsePush({
        title: 'Em atraso',
        body: 'Atenção: …',
        url: 'https://app.test/my-tasks',
        tag: 't',
      }),
    ).toEqual({
      title: 'Em atraso',
      body: 'Atenção: …',
      url: 'https://app.test/my-tasks',
      tag: 't',
    })
  })

  it('shows nothing for a push that is not ours', () => {
    expect(parsePush(null)).toBeNull()
    expect(parsePush('hello')).toBeNull()
    expect(parsePush({ title: 'x' })).toBeNull()
  })

  it('falls back to the home page and a shared tag', () => {
    expect(parsePush({ title: 'x', body: 'y' })).toEqual({
      title: 'x',
      body: 'y',
      url: '/',
      tag: 'inotool',
    })
  })
})

describe('pushTarget', () => {
  const origin = 'https://inotool.example.test'

  it('opens the task on this app', () => {
    expect(pushTarget(`${origin}/my-tasks?panel=task&task=abc`, origin)).toBe(
      '/my-tasks?panel=task&task=abc',
    )
    expect(pushTarget('/my-tasks', origin)).toBe('/my-tasks')
  })

  it('never opens another site', () => {
    expect(pushTarget('https://evil.example/phish', origin)).toBe('/')
    expect(pushTarget('//evil.example/x', origin)).toBe('/')
    expect(pushTarget('javascript:alert(1)', origin)).toBe('/')
    expect(pushTarget(42, origin)).toBe('/')
  })
})
