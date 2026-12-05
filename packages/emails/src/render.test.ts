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

  it.each(
    EMAIL_EVENTS.filter(
      (event) => !['test_email', 'new_device', 'unrecognised_sign_in'].includes(event),
    ),
  )('reports %s as not having a template yet', async (event) => {
    await expect(renderEmail(event, {}, { ...context, locale: 'pt' })).rejects.toBeInstanceOf(
      EmailTemplateError,
    )
  })
})

const newDevice = {
  signedInAt: '2026-11-28T15:20:00Z',
  browser: 'Chrome',
  os: 'Windows',
  workIdLast4: '2087',
  isShared: true,
  notMeUrl: 'https://inotool.example.test/nao-fui-eu?token=abc.def',
}

describe('N-04 new device', () => {
  it('renders the Portuguese alert with the «Não fui eu» link', async () => {
    const email = await renderEmail('new_device', newDevice, { ...context, locale: 'pt' })
    expect(email.subject).toBe('Novo início de sessão na sua conta InoTooL')
    expect(email.html).toContain('Olá Ana Ribeiro, a sua conta entrou no InoTooL')
    expect(email.html).toContain('href="https://inotool.example.test/nao-fui-eu?token=abc.def"')
    expect(email.text).toContain('28/11/2026 · 15:20')
    expect(email.text).toContain('Chrome em Windows')
    expect(email.text).toContain('Dispositivo partilhado')
    expect(email.text).toContain('2087')
    expect(email.text).toContain('Este aviso não pode ser desligado.')
    expect(email.text).not.toContain('Perfil → Notificações')
  })

  it('renders the English alert for a personal device', async () => {
    const email = await renderEmail(
      'new_device',
      { ...newDevice, isShared: false },
      { ...context, locale: 'en' },
    )
    expect(email.subject).toBe('New sign-in to your InoTooL account')
    expect(email.text).toContain("It wasn't me")
    expect(email.text).toContain('Chrome on Windows')
    expect(email.text).toContain('Personal device')
  })

  it('refuses a payload without the link', async () => {
    const { notMeUrl: _omit, ...rest } = newDevice
    await expect(
      renderEmail('new_device', rest, { ...context, locale: 'pt' }),
    ).rejects.toBeInstanceOf(EmailTemplateError)
  })
})

const unrecognised = {
  personName: 'Joana Ferreira',
  workIdLast4: '2087',
  // Postgres serialises timestamptz with microseconds and an offset.
  signedInAt: '2026-11-28T15:20:00.123456+00:00',
  browser: 'Chrome',
  os: 'Windows',
  isShared: true,
  logsToReview: 0,
}

describe('N-06 unrecognised sign-in', () => {
  it('tells the Team Lead in Portuguese, with no logs to review yet', async () => {
    const email = await renderEmail('unrecognised_sign_in', unrecognised, {
      ...context,
      recipientName: 'Nuno Silva',
      locale: 'pt',
    })
    expect(email.subject).toBe('Joana Ferreira não reconhece um início de sessão')
    expect(email.html).toContain('Olá Nuno Silva, Joana Ferreira carregou em')
    expect(email.text).toContain('Nenhum para rever')
    expect(email.text).toContain('Joana Ferreira · Nº 2087')
    expect(email.text).toContain('Chrome em Windows · partilhado')
    expect(email.text).toContain('Recebe este email porque é Team Lead de Joana Ferreira.')
    expect(email.text).not.toContain('corrija-o')
  })

  it('shows the count and the correction note when there are logs (M4)', async () => {
    const email = await renderEmail(
      'unrecognised_sign_in',
      { ...unrecognised, logsToReview: 2 },
      { ...context, locale: 'en' },
    )
    expect(email.subject).toBe("Joana Ferreira doesn't recognise a sign-in")
    expect(email.text).toContain('2 to review')
    expect(email.text).toContain("If a log wasn't made by Joana Ferreira, correct it.")
  })
})
