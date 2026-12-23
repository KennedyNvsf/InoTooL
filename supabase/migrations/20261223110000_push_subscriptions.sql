-- Web push (ticket #96, brief §11, ADR-007, design request R1).
-- One row per browser that turned push on: the endpoint and keys from PushManager.subscribe().
-- A device belongs to the person who subscribed it last: subscribing on a device someone else
-- used takes the endpoint over, so a shared tablet never shows another person's alerts (the push
-- card is hidden on shared devices anyway). The dispatcher (secret key) reads the rows to send,
-- and removes the ones the push service says are gone (404/410).
-- Task events now also enqueue a `push` row when the person has push on and a subscribed device.
-- Guide: docs/guides/notifications.md

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 100),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
comment on table public.push_subscriptions is
  'Browsers subscribed to web push, one row per endpoint. Written through the functions below.';

create index push_subscriptions_profile_idx on public.push_subscriptions (profile_id);

revoke all on public.push_subscriptions from anon, authenticated;
grant select on public.push_subscriptions to authenticated;

alter table public.push_subscriptions enable row level security;

create policy push_subscriptions_select_own on public.push_subscriptions
for select to authenticated
using (profile_id = (select auth.uid()) and (select private.is_active_user()));

-- ─────────────────────────────────────────────────────────────────────────────
-- Subscribe and unsubscribe this device; both set the person's push preference.
-- ─────────────────────────────────────────────────────────────────────────────

create function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null or not private.is_active_user() then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth, user_agent)
  values (me, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
  set profile_id = excluded.profile_id,
      p256dh = excluded.p256dh,
      auth = excluded.auth,
      user_agent = excluded.user_agent,
      created_at = now();

  insert into public.notification_prefs (profile_id, push_enabled)
  values (me, true)
  on conflict (profile_id) do update set push_enabled = true;
end;
$$;

-- Removes this device's subscription. Push stays on for the person while another device of
-- theirs is subscribed.
create function public.remove_push_subscription(p_endpoint text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  delete from public.push_subscriptions s where s.endpoint = p_endpoint and s.profile_id = me;

  if not exists (select 1 from public.push_subscriptions s where s.profile_id = me) then
    insert into public.notification_prefs (profile_id, push_enabled)
    values (me, false)
    on conflict (profile_id) do update set push_enabled = false;
  end if;
end;
$$;

revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
revoke all on function public.remove_push_subscription(text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.remove_push_subscription(text) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Task events: email as before, plus push when it is on and a device is subscribed.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function private.notify_task(
  p_task_id uuid,
  p_event text,
  p_recipient_id uuid,
  p_dedupe_key text,
  p_assigned_by uuid default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email boolean;
  v_push boolean;
  v_payload jsonb;
begin
  select coalesce(np.email_enabled, true),
         coalesce(np.push_enabled, false)
           and exists (select 1 from public.push_subscriptions s where s.profile_id = pr.id)
  into v_email, v_push
  from public.profiles pr
  left join public.notification_prefs np on np.profile_id = pr.id
  where pr.id = p_recipient_id and pr.is_active;

  if not found or not (v_email or v_push) then
    return;
  end if;

  v_payload := private.task_email_payload(p_task_id, p_assigned_by);
  if v_email then
    perform public.enqueue_notification(p_event, p_dedupe_key, p_recipient_id, 'email', v_payload);
  end if;
  if v_push then
    perform public.enqueue_notification(p_event, p_dedupe_key, p_recipient_id, 'push', v_payload);
  end if;
end;
$$;
