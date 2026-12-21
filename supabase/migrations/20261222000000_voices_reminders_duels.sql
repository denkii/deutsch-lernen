-- Recordings as tasks, lessons an admin writes, reminders on the phone, emails to admins, and duels.

-- ---- files: what learners say (only they and admins hear it), and what admins say for everybody ----
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('recordings', 'recordings', false, 6000000, array['audio/mp4', 'audio/webm', 'audio/ogg']),
  ('voices', 'voices', false, 6000000, array['audio/mp4', 'audio/webm', 'audio/ogg']);
create policy "Learners add their recordings" on storage.objects for insert to authenticated
  with check (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Learners hear their recordings, admins all" on storage.objects for select to authenticated
  using (bucket_id = 'recordings' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin())));
create policy "Admins delete recordings" on storage.objects for delete to authenticated
  using (bucket_id = 'recordings' and (select private.is_admin()));
create policy "Admins add voices" on storage.objects for insert to authenticated
  with check (bucket_id = 'voices' and (select private.is_admin()));
create policy "Signed-in people hear voices" on storage.objects for select to authenticated
  using (bucket_id = 'voices' and (select auth.uid()) is not null);
create policy "Admins delete voices" on storage.objects for delete to authenticated
  using (bucket_id = 'voices' and (select private.is_admin()));

-- ---- lessons written by an admin ----
create table public.own_lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 80),
  en text not null default '' check (length(en) <= 160),
  body text not null default '' check (length(body) <= 6000),
  audio text check (length(audio) <= 200),
  words jsonb not null default '[]' check (jsonb_typeof(words) = 'array' and jsonb_array_length(words) <= 60 and pg_column_size(words) < 40000),
  questions jsonb not null default '[]' check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 20 and pg_column_size(questions) < 40000),
  published boolean not null default false,
  created_at timestamptz not null default now()
);
comment on table public.own_lessons is 'Lessons an admin wrote. user_id empty: for everybody. Learners see published ones only.';
create index own_lessons_user on public.own_lessons (user_id);
alter table public.own_lessons enable row level security;
revoke all on public.own_lessons from public, anon, authenticated;
grant select, delete, insert (user_id, title, en, body, audio, words, questions, published), update (user_id, title, en, body, audio, words, questions, published) on public.own_lessons to authenticated;
create policy "Learners read lessons for them, admins all" on public.own_lessons for select to authenticated
  using ((published and (user_id is null or user_id = (select auth.uid()))) or (select private.is_admin()));
create policy "Admins add lessons" on public.own_lessons for insert to authenticated with check ((select private.is_admin()));
create policy "Admins change lessons" on public.own_lessons for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete lessons" on public.own_lessons for delete to authenticated using ((select private.is_admin()));

-- ---- two new kinds of task: a recording, and an own lesson ----
alter table public.tasks add column audio text check (length(audio) <= 200), add column own_id uuid references public.own_lessons (id) on delete cascade;
create index tasks_own on public.tasks (own_id);
alter table public.tasks drop constraint tasks_kind_check, drop constraint tasks_target;
alter table public.tasks add constraint tasks_kind_check check (kind in ('lesson', 'test', 'words', 'list', 'text', 'voice', 'own')),
  add constraint tasks_target check (case kind when 'text' then true when 'voice' then true when 'list' then list_id is not null when 'own' then own_id is not null else ref is not null end);
grant insert (own_id) on public.tasks to authenticated;

create or replace function private.finish_task(p_id uuid, p_score integer) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.tasks set done_at = now(), score = least(greatest(p_score, 0), 100)
    where id = p_id and user_id = (select auth.uid()) and kind not in ('text', 'voice') and done_at is null;
  return found;
end
$$;
create or replace function private.review_task(p_id uuid, p_corrected text, p_comment text, p_rating text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only admins may do this.' using errcode = '42501'; end if;
  update public.tasks set corrected = nullif(btrim(p_corrected), ''), comment = nullif(btrim(p_comment), ''), rating = p_rating,
      reviewed_at = now(), done_at = case when p_rating = 'again' then null else handed_at end
    where id = p_id and kind in ('text', 'voice') and coalesce(answer, audio) is not null and p_rating is not null;
  return found;
end
$$;
-- The file must be there and lie in the learner's own folder.
create function private.hand_in_voice(p_id uuid, p_path text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or p_path not like me::text || '/%' or not exists (select 1 from storage.objects o where o.bucket_id = 'recordings' and o.name = p_path) then return false; end if;
  update public.tasks set audio = p_path, handed_at = now(), corrected = null, rating = null, done_at = null
    where id = p_id and user_id = me and kind = 'voice' and (rating is null or rating = 'again');
  return found;
end
$$;
create function public.hand_in_voice(p_id uuid, p_path text) returns boolean
language sql volatile security invoker set search_path = '' as $$ select private.hand_in_voice(p_id, p_path) $$;

-- ---- duels: whose points of the week are higher ----
create table public.duels (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rival_id uuid not null references auth.users (id) on delete cascade,
  check (user_id <> rival_id)
);
comment on table public.duels is 'Who an admin lets compete with whom. Both see the name and the weekly points of the other, nothing else.';
create index duels_rival on public.duels (rival_id);
alter table public.duels enable row level security;
revoke all on public.duels from public, anon, authenticated;
grant select, delete, insert (user_id, rival_id), update (user_id, rival_id) on public.duels to authenticated;
create policy "Admins read duels" on public.duels for select to authenticated using ((select private.is_admin()));
create policy "Admins add duels" on public.duels for insert to authenticated with check ((select private.is_admin()));
create policy "Admins change duels" on public.duels for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete duels" on public.duels for delete to authenticated using ((select private.is_admin()));

-- Points from p_from up to the day before p_to. A day is {device: points}.
create function private.points(p_state jsonb, p_from date, p_to date) returns integer
language sql immutable set search_path = '' as $$
  select coalesce(sum(least(greatest(n.value::text::numeric, 0), 5000)), 0)::integer
  from jsonb_each(private.obj(p_state -> 'days')) d cross join lateral jsonb_each(private.obj(d.value)) n
  where d.key >= to_char(p_from, 'YYYY-MM-DD') and d.key < to_char(p_to, 'YYYY-MM-DD') and jsonb_typeof(n.value) = 'number'
$$;
create function private.monday() returns date
language sql stable set search_path = '' as $$ select date_trunc('week', now() at time zone 'Europe/Berlin')::date $$;
create function private.name_of(p_state jsonb, p_email text) returns text
language sql immutable set search_path = '' as $$ select coalesce(nullif(btrim(left(p_state -> 'profile' ->> 'name', 40)), ''), split_part(p_email, '@', 1)) $$;

create function private.my_duels() returns table (rival text, mine integer, theirs integer, mine_before integer, theirs_before integer)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); w date := private.monday(); s jsonb;
begin
  if me is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  select p.state into s from public.progress p where p.user_id = me;
  return query select private.name_of(p.state, u.email::text), private.points(s, w, w + 7), private.points(p.state, w, w + 7), private.points(s, w - 7, w), private.points(p.state, w - 7, w)
    from public.duels d join auth.users u on u.id = case when d.user_id = me then d.rival_id else d.user_id end left join public.progress p on p.user_id = u.id
    where me in (d.user_id, d.rival_id) order by 1;
end
$$;
create function public.my_duels() returns table (rival text, mine integer, theirs integer, mine_before integer, theirs_before integer)
language sql stable security invoker set search_path = '' as $$ select * from private.my_duels() $$;

-- ---- reminders on the phone ----
create table public.push_subscriptions (
  endpoint text primary key check (length(endpoint) < 1000 and endpoint ~ '^https://(web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 16 and 40),
  remind_at time not null,
  zone text not null,
  last_day date,
  created_at timestamptz not null default now()
);
comment on table public.push_subscriptions is 'Devices that want a daily reminder, and when. Only addresses of the known push services are allowed.';
create index push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
create policy "People read their devices" on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "People delete their devices" on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));

-- A device belongs to whoever signed in last, so this may replace somebody else's row.
create function private.remind_me(p_endpoint text, p_p256dh text, p_auth text, p_at time, p_zone text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_zone) then return false; end if;
  if (select count(*) from public.push_subscriptions s where s.user_id = me and s.endpoint <> p_endpoint) >= 8 then return false; end if;
  insert into public.push_subscriptions as s (endpoint, user_id, p256dh, auth, remind_at, zone) values (p_endpoint, me, p_p256dh, p_auth, p_at, p_zone)
    on conflict (endpoint) do update set user_id = me, p256dh = p_p256dh, auth = p_auth, remind_at = p_at, zone = p_zone,
      last_day = case when s.remind_at = p_at and s.user_id = me then s.last_day end;
  return true;
end
$$;
create function public.remind_me(p_endpoint text, p_p256dh text, p_auth text, p_at time, p_zone text) returns boolean
language sql volatile security invoker set search_path = '' as $$ select private.remind_me(p_endpoint, p_p256dh, p_auth, p_at, p_zone) $$;

-- ---- emails to admins ----
create table public.admin_mail (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  news boolean not null default true,
  weekly boolean not null default true
);
comment on table public.admin_mail is 'Which emails an admin wants. No row: all of them.';
alter table public.admin_mail enable row level security;
revoke all on public.admin_mail from public, anon, authenticated;
grant select, insert (user_id, news, weekly), update (user_id, news, weekly) on public.admin_mail to authenticated;
create policy "Admins read their choice" on public.admin_mail for select to authenticated using (user_id = (select auth.uid()) and (select private.is_admin()));
create policy "Admins make their choice" on public.admin_mail for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_admin()));
create policy "Admins change their choice" on public.admin_mail for update to authenticated using (user_id = (select auth.uid()) and (select private.is_admin())) with check (user_id = (select auth.uid()) and (select private.is_admin()));

-- What happened and still has to be told.
create table private.outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('handed', 'done', 'passed')),
  ref text,
  title text not null,
  score integer,
  created_at timestamptz not null default now(),
  tried_at timestamptz,
  tries smallint not null default 0,
  sent_at timestamptz
);
create index outbox_open on private.outbox (id) where sent_at is null;
create index outbox_user on private.outbox (user_id);
create table private.clock (id boolean primary key default true check (id), weekly date, vapid_public text);
insert into private.clock default values;
alter table private.outbox enable row level security;
alter table private.clock enable row level security;
revoke all on private.outbox, private.clock from public, anon, authenticated;

-- Neither trigger may ever stop somebody from saving, so problems are only logged.
create function private.task_news() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
begin
  if exists (select 1 from private.admins a where a.user_id = new.user_id) then return null; end if;
  if new.handed_at is distinct from old.handed_at and new.handed_at is not null then
    insert into private.outbox (user_id, kind, ref, title) values (new.user_id, 'handed', new.id::text, new.title);
  elsif new.kind not in ('text', 'voice') and old.done_at is null and new.done_at is not null then
    insert into private.outbox (user_id, kind, ref, title, score) values (new.user_id, 'done', new.id::text, new.title, new.score);
  end if;
  return null;
exception when others then raise warning 'task_news: %', sqlerrm; return null;
end
$$;
create trigger task_news after update of handed_at, done_at on public.tasks for each row execute function private.task_news();

create function private.test_news() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare old_tests jsonb := '{}';
begin
  if exists (select 1 from private.admins a where a.user_id = new.user_id) then return null; end if;
  if tg_op = 'UPDATE' then old_tests := private.obj(old.state -> 'tests'); end if;
  insert into private.outbox (user_id, kind, ref, title, score)
    select new.user_id, 'passed', left(t.key, 60), left(coalesce(t.value ->> 'title', 'Test'), 120), least(greatest((t.value ->> 'score')::numeric, 0), 100)::integer
    from jsonb_each(private.obj(new.state -> 'tests')) t
    where jsonb_typeof(t.value) = 'object' and not old_tests ? t.key and t.value -> 'passed' = 'true'::jsonb
      and (t.value ->> 't')::numeric > (extract(epoch from now()) - 172800) * 1000
    limit 10;
  return null;
exception when others then raise warning 'test_news: %', sqlerrm; return null;
end
$$;
create trigger test_news_insert after insert on public.progress for each row execute function private.test_news();
create trigger test_news_update after update of state on public.progress for each row
  when ((old.state -> 'tests') is distinct from (new.state -> 'tests')) execute function private.test_news();

-- ---- the clock: every ten minutes the database looks whether something is due ----
-- Its password is made here and stays in the vault; nobody has to see or type it.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'clock_secret', 'Lets the database call the function clockwork');

create function private.due_reminders()
returns table (endpoint text, user_id uuid, p256dh text, auth text, name text, points integer, goal integer, today date)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.user_id, s.p256dh, s.auth, nullif(btrim(left(p.state -> 'profile' ->> 'name', 40)), ''), x.points, x.goal, l.t::date
  from public.push_subscriptions s
  cross join lateral (select now() at time zone s.zone as t) l
  left join public.progress p on p.user_id = s.user_id
  cross join lateral (select private.points(p.state, l.t::date, l.t::date + 1) as points,
    case when jsonb_typeof(p.state -> 'profile' -> 'goal') = 'number' then least(greatest((p.state -> 'profile' ->> 'goal')::numeric, 1), 500)::integer else 20 end as goal) x
  where s.last_day is distinct from l.t::date and l.t::time >= s.remind_at and l.t::time < s.remind_at + interval '3 hours' and l.t::time >= time '06:00' and x.points < x.goal
$$;
create function private.weekly_due() returns boolean
language sql stable security definer set search_path = '' as $$
  select extract(isodow from b.t) = 7 and b.t::time between time '18:00' and time '21:00' and c.weekly is distinct from b.t::date
  from (select now() at time zone 'Europe/Berlin' as t) b, private.clock c
$$;

create function private.clock_check(p_secret text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_secret is null or p_secret is distinct from (select v.decrypted_secret from vault.decrypted_secrets v where v.name = 'clock_secret') then
    raise exception 'Wrong secret.' using errcode = '42501';
  end if;
end
$$;

-- Hands out what is to be sent. News are tried again if they are not reported as sent; reminders go out once a day at most.
create function private.clock_jobs(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare news jsonb; push jsonb; week jsonb; w date := private.monday();
begin
  perform private.clock_check(p_secret);
  with open as (
    update private.outbox o set tried_at = now(), tries = o.tries + 1
      where o.id in (select x.id from private.outbox x where x.sent_at is null and x.tries < 5 and (x.tried_at is null or x.tried_at < now() - interval '8 minutes') order by x.id limit 50 for update skip locked)
      returning o.id, o.user_id, o.kind, o.ref, o.title, o.score)
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'who', private.name_of(p.state, u.email::text), 'kind', o.kind, 'ref', o.ref, 'title', o.title, 'score', o.score) order by o.id), '[]')
    into news from open o join auth.users u on u.id = o.user_id left join public.progress p on p.user_id = o.user_id;

  select coalesce(jsonb_agg(to_jsonb(d) - 'user_id'), '[]') into push from private.due_reminders() d;
  update public.push_subscriptions s set last_day = (now() at time zone s.zone)::date where s.endpoint in (select x ->> 'endpoint' from jsonb_array_elements(push) x);

  if private.weekly_due() then
    select coalesce(jsonb_agg(jsonb_build_object('who', private.name_of(p.state, u.email::text), 'points', private.points(p.state, w, w + 7), 'before', private.points(p.state, w - 7, w),
        'days', (select count(*) from generate_series(0, 6) i where private.points(p.state, w + i, w + i + 1) > 0),
        'words', (select count(*) from jsonb_object_keys(private.obj(p.state -> 'cards'))),
        'tests', (select coalesce(jsonb_agg(jsonb_build_object('title', left(t.value ->> 'title', 120), 'score', t.value -> 'score', 'passed', t.value -> 'passed')), '[]')
          from jsonb_each(private.obj(p.state -> 'tests')) t where jsonb_typeof(t.value) = 'object' and jsonb_typeof(t.value -> 't') = 'number'
            and (t.value ->> 't')::numeric >= extract(epoch from (w::timestamp at time zone 'Europe/Berlin')) * 1000),
        'done', (select count(*) from public.tasks t where t.user_id = u.id and t.done_at >= w::timestamp at time zone 'Europe/Berlin'),
        'open', (select count(*) from public.tasks t where t.user_id = u.id and t.done_at is null and t.handed_at is null),
        'waiting', (select count(*) from public.tasks t where t.user_id = u.id and t.handed_at is not null and t.rating is null)) order by u.created_at), '[]')
      into week from auth.users u left join public.progress p on p.user_id = u.id where not exists (select 1 from private.admins a where a.user_id = u.id);
  end if;

  return jsonb_build_object('news', news, 'push', push, 'week', week,
    'admins', (select coalesce(jsonb_agg(jsonb_build_object('email', u.email, 'news', coalesce(m.news, true), 'weekly', coalesce(m.weekly, true))), '[]')
      from private.admins a join auth.users u on u.id = a.user_id left join public.admin_mail m on m.user_id = a.user_id where u.email_confirmed_at is not null),
    'vapid', (select v.decrypted_secret::jsonb from vault.decrypted_secrets v where v.name = 'vapid'));
end
$$;

-- Reports back: news that were sent, devices that no longer exist, the weekly report, and once the key pair for reminders.
create function private.clock_done(p_secret text, p_news bigint[], p_gone text[], p_weekly boolean, p_vapid jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.clock_check(p_secret);
  update private.outbox set sent_at = now() where id = any (p_news);
  delete from private.outbox where created_at < now() - interval '60 days';
  delete from public.push_subscriptions where endpoint = any (p_gone);
  if p_weekly then update private.clock set weekly = (now() at time zone 'Europe/Berlin')::date; end if;
  if p_vapid is not null and not exists (select 1 from vault.secrets s where s.name = 'vapid') then
    perform vault.create_secret(p_vapid::text, 'vapid', 'Key pair for the reminders');
    update private.clock set vapid_public = p_vapid ->> 'public';
  end if;
end
$$;
create function private.push_key() returns text
language sql stable security definer set search_path = '' as $$ select c.vapid_public from private.clock c $$;

create function public.clock_jobs(p_secret text) returns jsonb
language sql volatile security invoker set search_path = '' as $$ select private.clock_jobs(p_secret) $$;
create function public.clock_done(p_secret text, p_news bigint[], p_gone text[], p_weekly boolean, p_vapid jsonb) returns void
language sql volatile security invoker set search_path = '' as $$ select private.clock_done(p_secret, p_news, p_gone, p_weekly, p_vapid) $$;
create function public.push_key() returns text
language sql stable security invoker set search_path = '' as $$ select private.push_key() $$;

revoke all on all functions in schema private from public, anon;
revoke all on function public.hand_in_voice(uuid, text), public.my_duels(), public.remind_me(text, text, text, time, text), public.push_key(),
  public.clock_jobs(text), public.clock_done(text, bigint[], text[], boolean, jsonb) from public, anon, authenticated;
grant execute on function private.hand_in_voice(uuid, text), private.my_duels(), private.remind_me(text, text, text, time, text), private.push_key(),
  public.hand_in_voice(uuid, text), public.my_duels(), public.remind_me(text, text, text, time, text), public.push_key() to authenticated;
grant usage on schema private to service_role;
grant execute on function private.clock_jobs(text), private.clock_done(text, bigint[], text[], boolean, jsonb),
  public.clock_jobs(text), public.clock_done(text, bigint[], text[], boolean, jsonb) to service_role;
