import { describe, expect, it } from 'vitest'

import { cacheRuleFor, isPageRequest, needsOfflineRecache } from './cache-rules'

const facts = (
  path: string,
  destination = '',
  overrides: { sameOrigin?: boolean; method?: string } = {},
) => ({
  url: new URL(path, 'https://app.example.test'),
  sameOrigin: overrides.sameOrigin ?? true,
  method: overrides.method ?? 'GET',
  destination,
})

describe('cacheRuleFor', () => {
  it('caches hashed build files first from the cache', () => {
    expect(cacheRuleFor(facts('/_next/static/chunks/app-123.js', 'script'))).toBe('static')
    expect(cacheRuleFor(facts('/_next/static/css/app.css', 'style'))).toBe('static')
  })

  it('keeps fonts, images and app icons, refreshed in the background', () => {
    expect(cacheRuleFor(facts('/_next/media/inter.woff2', 'font'))).toBe('media')
    expect(cacheRuleFor(facts('/icons/192', 'image'))).toBe('media')
  })

  it('never caches pages, data or the API: devices are shared', () => {
    expect(cacheRuleFor(facts('/sectors?area=lam-f1', 'document'))).toBe('none')
    expect(cacheRuleFor(facts('/sectors?_rsc=abc'))).toBe('none')
    expect(cacheRuleFor(facts('/api/sync/logs'))).toBe('none')
  })

  it('never caches the worker itself or the offline page through runtime caching', () => {
    expect(cacheRuleFor(facts('/serwist/sw.js', 'script'))).toBe('none')
    expect(cacheRuleFor(facts('/offline', 'document'))).toBe('none')
  })

  it('ignores other origins and anything but GET', () => {
    expect(cacheRuleFor(facts('/_next/static/a.js', 'script', { sameOrigin: false }))).toBe('none')
    expect(cacheRuleFor(facts('/_next/static/a.js', 'script', { method: 'POST' }))).toBe('none')
  })
})

describe('isPageRequest', () => {
  it('is true for navigations and documents only', () => {
    expect(isPageRequest('document', 'navigate')).toBe(true)
    expect(isPageRequest('', 'navigate')).toBe(true)
    expect(isPageRequest('script', 'no-cors')).toBe(false)
    expect(isPageRequest('', 'cors')).toBe(false)
  })
})

describe('needsOfflineRecache', () => {
  it('re-caches when nothing is cached yet or the language changed', () => {
    expect(needsOfflineRecache(null, 'pt')).toBe(true)
    expect(needsOfflineRecache('pt', 'en')).toBe(true)
    expect(needsOfflineRecache('en', 'en')).toBe(false)
  })
})
