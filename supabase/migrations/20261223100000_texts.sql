-- Free text messages. The site only keeps a queue; the admin's iPhone fetches it with a shortcut and sends
-- the messages itself (iMessage, or SMS from the admin's plan). An email to the admin wakes the shortcut up.

create table public.learner_phones (
  user_id uuid primary key references auth.users (id) on delete cascade,
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$')
);
comment on table public.learner_phones is 'Mobile numbers of learners for text messages. Only admins can see them.';
alter table public.learner_phones enable row level security;
revoke all on public.learner_phones from public, anon, authenticated;
grant select, delete, insert (user_id, phone), update (user_id, phone) on public.learner_phones to authenticated;
create policy "Admins read phones" on public.learner_phones for select to authenticated using ((select private.is_admin()));
create policy "Admins add phones" on public.learner_phones for insert to authenticated with check ((select private.is_admin()));
create policy "Admins change phones" on public.learner_phones for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete phones" on public.learner_phones for delete to authenticated using ((select private.is_admin()));

create table private.text_queue (
  id bigint generated always as identity primary key,
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  body text not null check (length(body) between 1 and 600),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index text_queue_waiting on private.text_queue (created_at) where sent_at is null;

-- One row: the hash of the key in the iPhone link, and where the wake-up email goes
create table private.text_relay (
  id integer primary key default 1 check (id = 1),
  key_hash text check (key_hash ~ '^[0-9a-f]{64}$'),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  updated_at timestamptz not null default now()
);

create function private.set_text_relay(p_hash text, p_email text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only admins may do this.' using errcode = '42501'; end if;
  insert into private.text_relay (id, key_hash, email) values (1, p_hash, p_email)
  on conflict (id) do update set key_hash = coalesce(excluded.key_hash, private.text_relay.key_hash), email = excluded.email, updated_at = now();
end
$$;

create function private.text_relay_info() returns table (ready boolean, email text, waiting integer, last_sent timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only admins may see this.' using errcode = '42501'; end if;
  return query select coalesce(r.key_hash is not null, false), r.email,
    (select count(*)::integer from private.text_queue q where q.sent_at is null and q.created_at > now() - interval '2 days'),
    (select max(q.sent_at) from private.text_queue q)
    from (select 1) one left join private.text_relay r on r.id = 1;
end
$$;

-- To one learner (p_user) or, for a test, to a number (p_phone). Returns how many were queued.
create function private.queue_text(p_user uuid, p_phone text, p_body text) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  if not private.is_admin() then raise exception 'Only admins may do this.' using errcode = '42501'; end if;
  if length(trim(coalesce(p_body, ''))) not between 1 and 300 then raise exception 'The text is empty or too long.' using errcode = '22023'; end if;
  insert into private.text_queue (phone, body)
    select coalesce(p_phone, (select ph.phone from public.learner_phones ph where ph.user_id = p_user)), trim(p_body)
    where coalesce(p_phone, (select ph.phone from public.learner_phones ph where ph.user_id = p_user)) is not null;
  get diagnostics n = row_count;
  return n;
end
$$;

create function private.queue_task_texts(p_ids uuid[], p_remind boolean) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  if not private.is_admin() then raise exception 'Only admins may do this.' using errcode = '42501'; end if;
  insert into private.text_queue (phone, body)
    select ph.phone, 'D Learning: ' || case when p_remind then 'reminder about your German task' else 'new German task' end
      || ' "' || left(t.title, 120) || '"' || coalesce(', please finish it by ' || to_char(t.due, 'DD.MM.'), '') || '.' || chr(10)
      || 'https://denkii.github.io/deutsch-lernen/#/task/' || t.id
    from public.tasks t join public.learner_phones ph on ph.user_id = t.user_id
    where t.id = any (p_ids) and t.done_at is null limit 50;
  get diagnostics n = row_count;
  return n;
end
$$;

-- Only the texts function (service role) calls this, with the hash of the key from the iPhone link.
-- Hands out what is waiting, marks it sent, and forgets old messages.
create function public.take_texts(p_hash text) returns table (phone text, body text)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_hash is null or not exists (select 1 from private.text_relay r where r.key_hash = p_hash) then return; end if;
  delete from private.text_queue q where q.created_at < now() - interval '30 days';
  return query update private.text_queue q set sent_at = now()
    where q.sent_at is null and q.created_at > now() - interval '2 days' returning q.phone, q.body;
end
$$;

create function public.set_text_relay(p_hash text, p_email text) returns void
language sql volatile security invoker set search_path = '' as $$ select private.set_text_relay(p_hash, p_email) $$;
create function public.text_relay_info() returns table (ready boolean, email text, waiting integer, last_sent timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.text_relay_info() $$;
create function public.queue_text(p_user uuid, p_phone text, p_body text) returns integer
language sql volatile security invoker set search_path = '' as $$ select private.queue_text(p_user, p_phone, p_body) $$;
create function public.queue_task_texts(p_ids uuid[], p_remind boolean) returns integer
language sql volatile security invoker set search_path = '' as $$ select private.queue_task_texts(p_ids, p_remind) $$;

revoke all on function private.set_text_relay(text, text), private.text_relay_info(), private.queue_text(uuid, text, text), private.queue_task_texts(uuid[], boolean) from public, anon;
grant execute on function private.set_text_relay(text, text), private.text_relay_info(), private.queue_text(uuid, text, text), private.queue_task_texts(uuid[], boolean) to authenticated;
revoke all on function public.set_text_relay(text, text), public.text_relay_info(), public.queue_text(uuid, text, text), public.queue_task_texts(uuid[], boolean) from public, anon;
grant execute on function public.set_text_relay(text, text), public.text_relay_info(), public.queue_text(uuid, text, text), public.queue_task_texts(uuid[], boolean) to authenticated;
revoke all on function public.take_texts(text) from public, anon, authenticated;
grant execute on function public.take_texts(text) to service_role;
