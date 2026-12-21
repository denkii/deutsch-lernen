-- More detail for admins, private notes about learners, and a daily limit for the AI tutor.
-- Still never sent to an admin: notes, texts that were not handed in, single test answers, tutor chats.

create table public.learner_notes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  text text not null check (length(text) between 1 and 4000)
);
comment on table public.learner_notes is 'What admins write down about a learner. The learner cannot see it.';
alter table public.learner_notes enable row level security;
revoke all on public.learner_notes from public, anon, authenticated;
grant select, delete, insert (user_id, text), update (user_id, text) on public.learner_notes to authenticated;
create policy "Admins read notes" on public.learner_notes for select to authenticated using ((select private.is_admin()));
create policy "Admins add notes" on public.learner_notes for insert to authenticated with check ((select private.is_admin()));
create policy "Admins change notes" on public.learner_notes for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete notes" on public.learner_notes for delete to authenticated using ((select private.is_admin()));

-- How often somebody asked the tutor. What they asked is not stored anywhere.
create table private.tutor_use (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  n integer not null default 1,
  primary key (user_id, day)
);
alter table private.tutor_use enable row level security;
revoke all on private.tutor_use from public, anon, authenticated;

-- Counts one question. False once the 60 questions of the day are used up.
create function private.tutor_take() returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); used integer;
begin
  if me is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  insert into private.tutor_use as u (user_id) values (me)
    on conflict (user_id, day) do update set n = u.n + 1 where u.n < 60
    returning n into used;
  return used is not null;
end
$$;

-- One learner in detail: how well each word sits, and the points per part of every test.
create function private.learner_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s jsonb;
begin
  if not private.is_admin() then raise exception 'Only admins may see this.' using errcode = '42501'; end if;
  select p.state into s from public.progress p where p.user_id = p_id;
  return jsonb_build_object(
    'cards', (select coalesce(jsonb_object_agg(c.key, jsonb_build_object('box', c.value -> 'box', 'ok', c.value -> 'ok', 'no', c.value -> 'no', 't', c.value -> 't')), '{}'::jsonb)
      from jsonb_each(private.obj(s -> 'cards')) c where jsonb_typeof(c.value) = 'object'),
    'tests', (select coalesce(jsonb_object_agg(t.key, jsonb_build_object('t', t.value -> 't', 'title', t.value -> 'title', 'score', t.value -> 'score', 'passed', t.value -> 'passed', 'sections', t.value -> 'sections')), '{}'::jsonb)
      from jsonb_each(private.obj(s -> 'tests')) t where jsonb_typeof(t.value) = 'object'),
    'tutor', (select coalesce(sum(u.n), 0) from private.tutor_use u where u.user_id = p_id and u.day > current_date - 7));
end
$$;

create function public.tutor_take() returns boolean
language sql volatile security invoker set search_path = '' as $$ select private.tutor_take() $$;
create function public.learner_detail(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.learner_detail(p_id) $$;

revoke all on function private.tutor_take(), private.learner_detail(uuid), public.tutor_take(), public.learner_detail(uuid) from public, anon;
grant execute on function private.tutor_take(), private.learner_detail(uuid), public.tutor_take(), public.learner_detail(uuid) to authenticated;
