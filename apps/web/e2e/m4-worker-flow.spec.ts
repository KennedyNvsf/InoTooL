import { createClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'

import { renderEmail } from '@inotool/emails'

import { LOCALE_COOKIE } from '@/i18n/locale'

import { hasLocalSupabase, NO_SUPABASE_REASON, storageStateFor } from './harness/people'

/**
 * The M4 exit criterion (ticket #98, brief §26): on a phone (390), a técnico gets a task
 * assigned, opens it from the email's link, logs it online, then logs another offline and sees
 * it sync when the connection returns. Against local Supabase with the development seed.
 *
 * The assignment is written with the secret key, as TL-04 will (M5): the database trigger
 * queues N-01 (#95), which is rendered here from its real payload. The email itself reaching
 * the test inbox needs a real Resend key, so that part is checked by hand on staging
 * (docs/guides/testing.md).
 *
 * Phone Chromium only: it writes to the database, and the projects run in parallel.
 */
const JOAO = '00000000-0000-4000-8000-000000000201'
/** Laminador · Rieter: one required check, «Cilindros limpos»; plan «Limpeza e afinação». */
const PLAN = '00000000-0000-4000-8000-000000005003'
/** F1 · Lam2 and F2 · Lam1 (Laminadores, João's sector): no other test logs on them. */
const ONLINE_MACHINE = '00000000-0000-4000-8000-000000004002'
const OFFLINE_MACHINE = '00000000-0000-4000-8000-000000004004'

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('Local Supabase env is missing')
  return createClient(url, key, { auth: { persistSession: false } })
}

/** The machine's open task for the plan, assigned to João now (queues N-01). */
async function assignOpenTask(machineId: string): Promise<string> {
  const db = admin()
  const { data: task, error } = await db
    .from('tasks')
    .select('id')
    .eq('machine_id', machineId)
    .eq('plan_id', PLAN)
    .in('status', ['scheduled', 'due_soon', 'due', 'overdue'])
    .single()
  if (error) throw new Error(`No open task on ${machineId}: ${error.message}`)
  const id = String(task.id)
  // On a retry it is already João's: nothing changes and N-01 isn't queued twice (dedupe key).
  const { error: assignError } = await db.from('tasks').update({ assigned_to: JOAO }).eq('id', id)
  if (assignError) throw new Error(`Assigning failed: ${assignError.message}`)
  return id
}

async function logsFor(taskId: string): Promise<number> {
  const { count } = await admin()
    .from('maintenance_logs')
    .select('id', { count: 'exact', head: true })
    .eq('task_id', taskId)
  return count ?? 0
}

/** Ticks the check and fills the duration on the log form (TC-05). */
async function fillLog(page: Page) {
  await page.getByRole('link', { name: 'Registar manutenção' }).click()
  await page.locator('[data-field="cilindros-limpos"] button').first().click()
  await page.locator('[data-field="_duration"] input').fill('30')
}

test.describe('M4 worker flow on a phone', () => {
  test.skip(!hasLocalSupabase, NO_SUPABASE_REASON)
  test.skip(
    ({ browserName, viewport }) => browserName !== 'chromium' || viewport?.width !== 390,
    'Phone Chromium only: it writes to the database.',
  )
  test.use({ storageState: storageStateFor('tecnico') })

  test('a técnico logs a task online from the email, then one offline that syncs', async ({
    page,
    context,
    baseURL,
  }) => {
    test.slow()
    await context.addCookies([{ name: LOCALE_COOKIE, value: 'pt', url: baseURL ?? '' }])

    // Assignment → N-01 in the outbox, rendered from the payload the database wrote.
    const onlineTask = await assignOpenTask(ONLINE_MACHINE)
    const { data: queued } = await admin()
      .from('notifications')
      .select('payload, channel, status')
      .eq('event', 'task_assigned')
      .eq('recipient_id', JOAO)
      .eq('channel', 'email')
      .eq('payload->>taskId', onlineTask)
      .single()
    expect(queued, 'N-01 is queued for João').toBeTruthy()
    const email = await renderEmail('task_assigned', queued?.payload, {
      locale: 'pt',
      recipientName: 'João Ferreira',
      appUrl: baseURL ?? '',
    })
    expect(email.subject).toBe('Nova tarefa · Limpeza e afinação · F1 · Lam2')
    const link = /href="([^"]*my-tasks[^"]*)"/.exec(email.html)?.[1]?.replaceAll('&amp;', '&')
    expect(link, 'N-01 links to the task').toBeTruthy()

    // Online: open the task from the email's link, log it, see it done.
    await page.goto(new URL(link ?? '/').pathname + new URL(link ?? '/').search)
    await expect(page.getByRole('heading', { name: 'Limpeza e afinação' })).toBeVisible()
    await fillLog(page)
    const sent = page.waitForResponse((response) => response.url().endsWith('/api/sync/logs'))
    await page.getByRole('button', { name: 'Guardar registo' }).click()
    // The endpoint's own answer, so a failure says why instead of only «not found».
    const response = await sent
    const answer = await response.text()
    expect(response.status(), `POST /api/sync/logs → ${answer}`).toBe(200)
    expect(answer, 'the log is saved by the server').toContain('"status":"saved"')
    await expect(page.getByRole('heading', { name: 'Manutenção registada' })).toBeVisible()
    await expect.poll(() => logsFor(onlineTask), { message: 'the log is saved' }).toBe(1)

    // Offline: the log stays on the phone (TC-11), then syncs when the connection returns.
    const offlineTask = await assignOpenTask(OFFLINE_MACHINE)
    await page.goto(`/my-tasks?panel=task&task=${offlineTask}`)
    await expect(page.getByRole('heading', { name: 'Limpeza e afinação' })).toBeVisible()
    await fillLog(page)
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Guardar registo' }).click()
    await expect(page.getByRole('heading', { name: 'Guardado neste dispositivo' })).toBeVisible()
    await expect(page.getByText('1 registo por enviar')).toBeVisible()
    expect(await logsFor(offlineTask), 'nothing reached the server offline').toBe(0)

    await context.setOffline(false)
    await expect
      .poll(() => logsFor(offlineTask), { message: 'the queued log syncs', timeout: 45_000 })
      .toBe(1)
    await expect(page.getByText('1 registo por enviar')).toHaveCount(0, { timeout: 15_000 })
  })
})
