-- Notifications outbox (ticket #24, brief §11–12, ADR-007).
-- A domain event writes one row per recipient and channel; the dispatcher Route Handler claims
-- due rows, sends them through a provider (Resend now, web push in M4) and records the result.
-- The server triggers it right after enqueueing; pg_cron is the backstop every 5 minutes.
-- Guide: docs/guides/notifications.md

create type public.notification_channel as enum ('email', 'push');
create type public.notification_status as enum ('queued', 'sending', 'sent', 'failed');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  event text not null check (event in (
    'test_email', 'task_assigned', 'task_due_soon', 'task_overdue',
    'new_device', 'unrecognised_sign_in', 'log_voided'
  )),
  -- Identifies the domain event (e.g. 'new_device:<session id>'): the same event never sends twice
  -- to the same person on the same channel.
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  channel public.notification_channel not null default 'email',
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  status public.notification_status not null default 'queued',
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  provider_message_id text,
  last_error text check (char_length(last_error) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notifications_dedupe_key unique (dedupe_key, recipient_id, channel)
);
comment on table public.notifications is
  'Outbox: one row per event, recipient and channel. Written only by server functions.';

-- The dispatcher's claim: due queued rows, and rows whose claim lease ran out.
create index notifications_due_idx on public.notifications (next_attempt_at)
  where status in ('queued', 'sending');
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);

create trigger notifications_set_updated_at
before update on public.notifications
for each row execute function private.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- Privileges and RLS: signed-in people only read (their own; Team Leads all, for «Aviso não
-- entregue»). Every write goes through the functions below, callable with the secret key only.
-- ─────────────────────────────────────────────────────────────────────────────

revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;

alter table public.notifications enable row level security;

create policy notifications_select_own on public.notifications
for select to authenticated
using (recipient_id = (select auth.uid()) and (select private.is_active_user()));

create policy notifications_select_team_lead on public.notifications
for select to authenticated
using ((select private.is_team_lead()));

-- ─────────────────────────────────────────────────────────────────────────────
-- enqueue_notification: idempotent on (dedupe key, recipient, channel). Returns the row's id,
-- the existing one when the event was already enqueued.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.enqueue_notification(
  p_event text,
  p_dedupe_key text,
  p_recipient_id uuid,
  p_channel public.notification_channel default 'email',
  p_payload jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  notification_id uuid;
begin
  insert into public.notifications (event, dedupe_key, recipient_id, channel, payload)
  values (p_event, p_dedupe_key, p_recipient_id, p_channel, coalesce(p_payload, '{}'::jsonb))
  on conflict on constraint notifications_dedupe_key do nothing
  returning id into notification_id;

  if notification_id is null then
    select n.id into notification_id
    from public.notifications n
    where n.dedupe_key = p_dedupe_key and n.recipient_id = p_recipient_id and n.channel = p_channel;
  end if;

  return notification_id;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- claim_notifications: hands each due row to exactly one dispatcher. `for update skip locked`
-- means concurrent calls never claim the same row; a claim that isn't completed within the
-- lease (crashed function) is picked up again. Rows interrupted p_max_attempts times give up.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.claim_notifications(
  p_limit integer default 20,
  p_lease interval default interval '5 minutes',
  p_max_attempts integer default 6
)
returns table (
  id uuid,
  event text,
  channel public.notification_channel,
  payload jsonb,
  attempts integer,
  recipient_id uuid,
  recipient_email text,
  recipient_name text,
  recipient_locale public.app_locale,
  recipient_active boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  update public.notifications n
  set status = 'failed', last_error = 'Gave up after repeated interrupted sends'
  where n.status = 'sending'
    and n.claimed_at < now() - p_lease
    and n.attempts >= p_max_attempts;

  return query
  with due as (
    select n.id
    from public.notifications n
    where (n.status = 'queued' and n.next_attempt_at <= now())
       or (n.status = 'sending' and n.claimed_at < now() - p_lease)
    order by n.next_attempt_at, n.created_at
    limit greatest(p_limit, 0)
    for update skip locked
  ),
  claimed as (
    update public.notifications n
    set status = 'sending', claimed_at = now(), attempts = n.attempts + 1
    from due
    where n.id = due.id
    returning n.id, n.event, n.channel, n.payload, n.attempts, n.recipient_id
  )
  select c.id, c.event, c.channel, c.payload, c.attempts, c.recipient_id,
         p.email, p.full_name, p.locale, p.is_active
  from claimed c
  join public.profiles p on p.id = c.recipient_id;
end;
$$;

-- complete_notification: the provider accepted it. Only a row still claimed can be completed.
create function public.complete_notification(p_id uuid, p_provider_message_id text)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  with done as (
    update public.notifications
    set status = 'sent', sent_at = now(), provider_message_id = left(p_provider_message_id, 200),
        last_error = null
    where id = p_id and status = 'sending'
    returning 1
  )
  select exists (select 1 from done);
$$;

-- fail_notification: with p_retry_at, back to the queue at that time; without, failed for good
-- (shown as «Aviso não entregue»). The dispatcher decides which (retry policy in TypeScript).
create function public.fail_notification(p_id uuid, p_error text, p_retry_at timestamptz default null)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  with done as (
    update public.notifications
    set status = case when p_retry_at is null then 'failed' else 'queued' end::public.notification_status,
        next_attempt_at = coalesce(p_retry_at, next_attempt_at),
        last_error = left(coalesce(p_error, 'Unknown error'), 500)
    where id = p_id and status = 'sending'
    returning 1
  )
  select exists (select 1 from done);
$$;

revoke all on function public.enqueue_notification(text, text, uuid, public.notification_channel, jsonb)
  from public, anon, authenticated;
revoke all on function public.claim_notifications(integer, interval, integer) from public, anon, authenticated;
revoke all on function public.complete_notification(uuid, text) from public, anon, authenticated;
revoke all on function public.fail_notification(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.enqueue_notification(text, text, uuid, public.notification_channel, jsonb)
  to service_role;
grant execute on function public.claim_notifications(integer, interval, integer) to service_role;
grant execute on function public.complete_notification(uuid, text) to service_role;
grant execute on function public.fail_notification(uuid, text, timestamptz) to service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- Backstop: every 5 minutes, if anything is due, pg_net calls the dispatcher. The URL, the
-- dispatcher secret and (for protected previews) the Vercel bypass secret live in Supabase
-- Vault, set per environment by the lead; until they are set, the job does nothing.
-- ─────────────────────────────────────────────────────────────────────────────

create extension if not exists pg_net;

create function private.trigger_dispatcher()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  dispatcher_url text;
  dispatcher_secret text;
  bypass text;
  headers jsonb;
begin
  if not exists (
    select 1 from public.notifications n
    where (n.status = 'queued' and n.next_attempt_at <= now())
       or (n.status = 'sending' and n.claimed_at < now() - interval '5 minutes')
  ) then
    return;
  end if;

  select s.decrypted_secret into dispatcher_url from vault.decrypted_secrets s where s.name = 'dispatcher_url';
  select s.decrypted_secret into dispatcher_secret from vault.decrypted_secrets s where s.name = 'dispatcher_secret';
  if dispatcher_url is null or dispatcher_secret is null then
    return;
  end if;
  select s.decrypted_secret into bypass from vault.decrypted_secrets s where s.name = 'vercel_protection_bypass';

  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer ' || dispatcher_secret
  );
  if bypass is not null then
    headers := headers || jsonb_build_object('x-vercel-protection-bypass', bypass);
  end if;

  perform net.http_post(
    url := dispatcher_url,
    body := '{}'::jsonb,
    headers := headers,
    timeout_milliseconds := 10000
  );
end;
$$;

revoke all on function private.trigger_dispatcher() from public, anon, authenticated;

select cron.schedule('dispatch-notifications', '*/5 * * * *', $$select private.trigger_dispatcher()$$);
