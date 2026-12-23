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
      (event) =>
        ![
          'test_email',
          'new_device',
          'unrecognised_sign_in',
          'task_assigned',
          'task_due_soon',
          'task_overdue',
          'log_voided',
        ].includes(event),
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

/** As `private.task_email_payload` writes it (Postgres timestamp with microseconds). */
const task = {
  taskId: '00000000-0000-4000-8000-000000005001',
  title: 'Lubrificação dos fusos',
  machineLabel: 'F2 · Cont4',
  intervalDays: 90,
  intervalHours: 1500,
  dueAt: '2026-10-21T05:00:00.123456+00:00',
  dueHours: 38492,
  assignedBy: 'N. Silva',
}

describe('task emails', () => {
  it('renders N-01 Nova tarefa in Portuguese as drawn', async () => {
    const email = await renderEmail('task_assigned', task, { ...context, locale: 'pt' })
    expect(email.subject).toBe('Nova tarefa · Lubrificação dos fusos · F2 · Cont4')
    expect(email.html).toContain('Prazo 21/10/2026 ou 38')
    expect(email.html).toContain('Atribuída por N. Silva.')
    expect(email.text).toContain(
      'Olá Ana Ribeiro, N. Silva atribuiu-lhe uma tarefa de manutenção na máquina F2 · Cont4.',
    )
    expect(email.text).toMatch(/A cada 90 dias ou 1\s500 h/)
    expect(email.html).toContain(
      'href="https://inotool.example.test/my-tasks?panel=task&amp;task=00000000-0000-4000-8000-000000005001"',
    )
    expect(email.text).toContain('Os guias da máquina (PDF e vídeo) estão na tarefa.')
  })

  it('renders N-01 in English, without an assigner when there is none', async () => {
    const email = await renderEmail(
      'task_assigned',
      { ...task, assignedBy: null },
      { ...context, locale: 'en' },
    )
    expect(email.subject).toBe('New task · Lubrificação dos fusos · F2 · Cont4')
    expect(email.text).toContain("you've been assigned a maintenance task on machine F2 · Cont4")
    expect(email.text).toContain('Every 90 days or 1,500 h')
    expect(email.html).not.toContain('Assigned by')
  })

  it('renders «a vencer» with N-02 subject and preview', async () => {
    const pt = await renderEmail('task_due_soon', task, { ...context, locale: 'pt' })
    expect(pt.subject).toMatch(
      /^Vence 21\/10\/2026 ou 38\s492 h · Lubrificação dos fusos · F2 · Cont4$/,
    )
    expect(pt.html).toContain('Abra a tarefa para ver o guia e registar.')
    const en = await renderEmail('task_due_soon', task, { ...context, locale: 'en' })
    expect(en.subject).toBe('Due 21/10/2026 or 38,492 h · Lubrificação dos fusos · F2 · Cont4')
  })

  it('renders «em atraso» with N-02 subject and preview', async () => {
    const pt = await renderEmail(
      'task_overdue',
      { ...task, dueHours: null, intervalHours: null },
      { ...context, locale: 'pt' },
    )
    expect(pt.subject).toBe('Em atraso · Lubrificação dos fusos · F2 · Cont4')
    expect(pt.html).toContain('Desde 21/10/2026. Se já foi feita, registe-a.')
    expect(pt.text).toContain('A cada 90 dias')
    const en = await renderEmail('task_overdue', task, { ...context, locale: 'en' })
    expect(en.subject).toBe('Overdue · Lubrificação dos fusos · F2 · Cont4')
  })

  it("shows the Team Lead's note as the «Nota» row when there is one", async () => {
    const note = 'Verificar também o fuso 112 (ruído reportado por A. Martins).'
    const withNote = await renderEmail(
      'task_assigned',
      { ...task, note },
      { ...context, locale: 'pt' },
    )
    expect(withNote.text).toContain('Nota')
    expect(withNote.text).toContain(note)
    const without = await renderEmail('task_assigned', task, { ...context, locale: 'en' })
    expect(without.text).not.toContain('Note')
  })

  it('refuses a task payload without a task id', async () => {
    await expect(
      renderEmail('task_overdue', { ...task, taskId: 'x' }, { ...context, locale: 'pt' }),
    ).rejects.toBeInstanceOf(EmailTemplateError)
  })
})

describe('push', () => {
  it('renders N-03 «Tarefa atribuída» as push in Portuguese', async () => {
    const { renderPush } = await import('./index')
    const rendered = renderPush('task_assigned', task, { ...context, locale: 'pt' })
    // pt-PT groups thousands with a no-break space.
    const push = { ...rendered, body: rendered.body.replaceAll(String.fromCharCode(0xa0), ' ') }
    expect(push).toEqual({
      title: 'Tarefa atribuída',
      body: 'Olá Ana Ribeiro, tem uma nova tarefa de manutenção: Lubrificação dos fusos na máquina F2 · Cont4. Prazo: 21/10/2026 ou 38 492 h. Atribuída por N. Silva. Abra a tarefa para ver os guias.',
      url: 'https://inotool.example.test/my-tasks?panel=task&task=00000000-0000-4000-8000-000000005001',
      tag: 'task_assigned:00000000-0000-4000-8000-000000005001',
    })
  })

  it('renders «Em atraso» in English', async () => {
    const { renderPush } = await import('./index')
    const push = renderPush(
      'task_overdue',
      { ...task, dueHours: null },
      { ...context, locale: 'en' },
    )
    expect(push.title).toBe('Overdue')
    expect(push.body).toBe(
      'Overdue: the task Lubrificação dos fusos on machine F2 · Cont4 has been overdue since 21/10/2026. If it is already done, log it in InoTooL.',
    )
  })

  it('has no push for account emails', async () => {
    const { renderPush } = await import('./index')
    expect(() => renderPush('new_device', {}, { ...context, locale: 'pt' })).toThrow(
      EmailTemplateError,
    )
  })
})

const voided = {
  logId: '00000000-0000-4000-8000-00000000a001',
  taskId: '00000000-0000-4000-8000-000000005001',
  title: 'Lubrificação dos fusos',
  machineLabel: 'F2 · Cont4',
  recordedAt: '2026-12-21T09:12:00.5+00:00',
  reason: 'Registado na máquina errada.',
  voidedBy: 'Ana Ribeiro',
}

describe('log voided', () => {
  it('tells the author in Portuguese, with the reason and the task link', async () => {
    const email = await renderEmail('log_voided', voided, { ...context, locale: 'pt' })
    expect(email.subject).toBe('Registo anulado · Lubrificação dos fusos · F2 · Cont4')
    expect(email.text).toContain(
      'Ana Ribeiro anulou o seu registo desta tarefa na máquina F2 · Cont4.',
    )
    expect(email.text).toContain('Registado na máquina errada.')
    expect(email.text).toContain('21/12/2026 · 09:12')
    expect(email.html).toContain('task=00000000-0000-4000-8000-000000005001')
  })

  it('renders in English, and as push', async () => {
    const email = await renderEmail('log_voided', voided, { ...context, locale: 'en' })
    expect(email.subject).toBe('Log voided · Lubrificação dos fusos · F2 · Cont4')
    const { renderPush } = await import('./index')
    expect(renderPush('log_voided', voided, { ...context, locale: 'pt' })).toMatchObject({
      title: 'Registo anulado',
      body: 'Ana Ribeiro anulou o seu registo de Lubrificação dos fusos na máquina F2 · Cont4. Motivo: Registado na máquina errada.',
      tag: 'log_voided:00000000-0000-4000-8000-00000000a001',
    })
  })
})
