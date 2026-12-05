import { describe, expect, it } from 'vitest'

import { EMAIL_EVENTS, EmailTemplateError, renderEmail } from './index'

const context = { recipientName: 'Ana Ribeiro', appUrl: 'https://inotool.example.test' }
const payload = { environment: 'staging', sentAt: '2026-12-05T14:30:00Z' }

describe('renderEmail', () => {
  it('renders the test email in Portuguese', async () => {
    const email = await renderEmail('test_email', payload, { ...context, locale: 'pt' })
    expect(email.subject).toBe('Email de teste do InoTooL')
    expect(email.html).toContain('lang="pt-PT"')
    expect(email.html).toContain('O envio de emails está a funcionar')
    expect(email.html).toContain('Olá Ana Ribeiro')
    expect(email.html).toContain('href="https://inotool.example.test"')
    expect(email.html).toContain('Perfil → Notificações')
    expect(email.html).toContain('InoTooL · INOVAFIL')
    // 14:30 UTC on 5 December is 14:30 in Lisbon (winter time).
    expect(email.text).toContain('05/12/26, 14:30')
  })

  it('renders the test email in English', async () => {
    const email = await renderEmail('test_email', payload, { ...context, locale: 'en' })
    expect(email.subject).toBe('InoTooL test email')
    expect(email.html).toContain('lang="en-GB"')
    expect(email.html).toContain('Email delivery is working')
    expect(email.html).toContain('Profile → Notifications')
    expect(email.text).toContain('Open InoTooL')
    expect(email.text).not.toContain('Abrir')
  })

  it('has a plain-text version without markup', async () => {
    const email = await renderEmail('test_email', payload, { ...context, locale: 'pt' })
    expect(email.text).not.toMatch(/<[a-z]/i)
    expect(email.text).toContain('Ambiente')
  })

  it('refuses a payload that does not match the template', async () => {
    await expect(
      renderEmail('test_email', { environment: '' }, { ...context, locale: 'pt' }),
    ).rejects.toBeInstanceOf(EmailTemplateError)
  })

  it.each(EMAIL_EVENTS.filter((event) => event !== 'test_email'))(
    'reports %s as not having a template yet',
    async (event) => {
      await expect(renderEmail(event, {}, { ...context, locale: 'pt' })).rejects.toBeInstanceOf(
        EmailTemplateError,
      )
    },
  )
})
