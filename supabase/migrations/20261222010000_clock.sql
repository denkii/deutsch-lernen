-- The database looks every ten minutes whether something is due, and only then calls the function "clockwork".
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- Late reminders: the three hours may not run into the next day.
create or replace function private.due_reminders()
returns table (endpoint text, user_id uuid, p256dh text, auth text, name text, points integer, goal integer, today date)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.user_id, s.p256dh, s.auth, nullif(btrim(left(p.state -> 'profile' ->> 'name', 40)), ''), x.points, x.goal, l.t::date
  from public.push_subscriptions s
  cross join lateral (select now() at time zone s.zone as t) l
  left join public.progress p on p.user_id = s.user_id
  cross join lateral (select private.points(p.state, l.t::date, l.t::date + 1) as points,
    case when jsonb_typeof(p.state -> 'profile' -> 'goal') = 'number' then least(greatest((p.state -> 'profile' ->> 'goal')::numeric, 1), 500)::integer else 20 end as goal) x
  where s.last_day is distinct from l.t::date and l.t::time - s.remind_at between interval '0' and interval '3 hours' and l.t::time >= time '06:00' and x.points < x.goal
$$;

create function private.clock_tick() returns bigint
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not (exists (select 1 from private.outbox o where o.sent_at is null and o.tries < 5) or exists (select 1 from private.due_reminders())
      or private.weekly_due() or not exists (select 1 from vault.secrets s where s.name = 'vapid')) then return null; end if;
  return net.http_post(url := 'https://rmhvqhxqcbhxfwgnxhjo.supabase.co/functions/v1/clockwork', body := '{}'::jsonb, timeout_milliseconds := 30000,
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_3N-8EjeEEleeDC4RUBPFpg_W8qyCCXY',
      'x-clock', (select v.decrypted_secret from vault.decrypted_secrets v where v.name = 'clock_secret')));
end
$$;
revoke all on function private.clock_tick(), private.due_reminders() from public, anon, authenticated;
select cron.schedule('clock', '*/10 * * * *', 'select private.clock_tick()');
select cron.schedule('clock-history', '17 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
