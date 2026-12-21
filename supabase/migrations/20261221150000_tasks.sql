-- Tasks, word lists and weekly goals. An admin sets them; a learner sees only their own
-- and can do just two things with a task: hand in a text, or report an exercise as done.

create table public.word_lists (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 80),
  words jsonb not null check (jsonb_typeof(words) = 'array' and jsonb_array_length(words) between 1 and 200 and pg_column_size(words) < 60000),
  created_at timestamptz not null default now()
);
comment on table public.word_lists is 'Vocabulary an admin typed in: [{de, en, example}]. Every signed-in learner may read it.';

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('lesson', 'test', 'words', 'list', 'text')),
  ref text check (length(ref) <= 20),
  list_id uuid references public.word_lists (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 160),
  note text not null default '' check (length(note) <= 2000),
  due date,
  created_at timestamptz not null default now(),
  mailed_at timestamptz,
  done_at timestamptz,
  score smallint check (score between 0 and 100),
  answer text check (length(answer) <= 6000),
  handed_at timestamptz,
  corrected text check (length(corrected) <= 8000),
  comment text check (length(comment) <= 2000),
  rating text check (rating in ('great', 'good', 'again')),
  reviewed_at timestamptz,
  constraint tasks_target check (case kind when 'text' then true when 'list' then list_id is not null else ref is not null end)
);
comment on table public.tasks is 'One row per learner and task. answer is the text the learner handed in.';
create index tasks_user on public.tasks (user_id, created_at desc);
create index tasks_list on public.tasks (list_id);

create table public.goals (
  user_id uuid primary key references auth.users (id) on delete cascade,
  week_points integer not null check (week_points between 1 and 2000)
);
comment on table public.goals is 'Points per week an admin set for a learner. No row: no goal.';

alter table public.word_lists enable row level security;
alter table public.tasks enable row level security;
alter table public.goals enable row level security;
revoke all on public.word_lists, public.tasks, public.goals from public, anon, authenticated;

grant select, delete on public.word_lists, public.tasks, public.goals to authenticated;
grant insert (title, words), update (title, words) on public.word_lists to authenticated;
grant insert (user_id, kind, ref, list_id, title, note, due), update (title, note, due) on public.tasks to authenticated;
grant insert (user_id, week_points), update (user_id, week_points) on public.goals to authenticated;

create policy "Signed-in people read word lists" on public.word_lists for select to authenticated using ((select auth.uid()) is not null);
create policy "Admins add word lists" on public.word_lists for insert to authenticated with check ((select private.is_admin()));
create policy "Admins change word lists" on public.word_lists for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete word lists" on public.word_lists for delete to authenticated using ((select private.is_admin()));

create policy "Learners read their tasks, admins all" on public.tasks for select to authenticated using ((select auth.uid()) = user_id or (select private.is_admin()));
create policy "Admins add tasks" on public.tasks for insert to authenticated with check ((select private.is_admin()));
create policy "Admins change tasks" on public.tasks for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete tasks" on public.tasks for delete to authenticated using ((select private.is_admin()));

create policy "Learners read their goal, admins all" on public.goals for select to authenticated using ((select auth.uid()) = user_id or (select private.is_admin()));
create policy "Admins add goals" on public.goals for insert to authenticated with check ((select private.is_admin()));
create policy "Admins change goals" on public.goals for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete goals" on public.goals for delete to authenticated using ((select private.is_admin()));

-- What a learner may do. False: not their task, or not possible any more.
create function private.hand_in_task(p_id uuid, p_answer text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.tasks set answer = btrim(p_answer), handed_at = now(), corrected = null, rating = null, done_at = null
    where id = p_id and user_id = (select auth.uid()) and kind = 'text'
      and (rating is null or rating = 'again') and length(btrim(p_answer)) between 1 and 6000;
  return found;
end
$$;
create function private.finish_task(p_id uuid, p_score integer) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.tasks set done_at = now(), score = least(greatest(p_score, 0), 100)
    where id = p_id and user_id = (select auth.uid()) and kind <> 'text' and done_at is null;
  return found;
end
$$;

-- What an admin may do beyond the table rights.
create function private.review_task(p_id uuid, p_corrected text, p_comment text, p_rating text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only admins may do this.' using errcode = '42501'; end if;
  update public.tasks set corrected = nullif(btrim(p_corrected), ''), comment = nullif(btrim(p_comment), ''), rating = p_rating,
      reviewed_at = now(), done_at = case when p_rating = 'again' then null else handed_at end
    where id = p_id and kind = 'text' and answer is not null and p_rating is not null;
  return found;
end
$$;
-- For the function that sends the emails; it runs with the admin's own sign-in.
create function private.task_mail(p_ids uuid[])
returns table (id uuid, email text, name text, kind text, title text, note text, due date)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only admins may do this.' using errcode = '42501'; end if;
  return query select t.id, u.email::text, left(p.state -> 'profile' ->> 'name', 40), t.kind, t.title, t.note, t.due
    from public.tasks t join auth.users u on u.id = t.user_id left join public.progress p on p.user_id = t.user_id
    where t.id = any (p_ids) and u.email_confirmed_at is not null limit 50;
end
$$;
create function private.task_mailed(p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only admins may do this.' using errcode = '42501'; end if;
  update public.tasks set mailed_at = now() where id = p_id;
end
$$;

-- The overview now also tells whose row it is and which goal is set.
drop function public.learner_overview();
drop function private.learner_overview();
create function private.learner_overview()
returns table (id uuid, email text, name text, level text, saved_at timestamptz, words integer, week_points integer, steps jsonb, days jsonb, tests jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins may see this.' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text,
      left(p.state -> 'profile' ->> 'name', 40),
      left(p.state -> 'profile' ->> 'level', 2),
      p.updated_at,
      (select count(*)::integer from jsonb_object_keys(private.obj(p.state -> 'cards'))),
      g.week_points,
      private.obj(p.state -> 'steps'),
      private.obj(p.state -> 'days'),
      (select coalesce(jsonb_object_agg(t.key, jsonb_build_object(
          't', t.value -> 't', 'kind', t.value -> 'kind', 'ref', t.value -> 'ref', 'title', t.value -> 'title',
          'score', t.value -> 'score', 'passed', t.value -> 'passed')), '{}'::jsonb)
        from jsonb_each(private.obj(p.state -> 'tests')) t where jsonb_typeof(t.value) = 'object')
    from auth.users u left join public.progress p on p.user_id = u.id left join public.goals g on g.user_id = u.id
    order by p.updated_at desc nulls last, u.created_at;
end
$$;

create function public.learner_overview()
returns table (id uuid, email text, name text, level text, saved_at timestamptz, words integer, week_points integer, steps jsonb, days jsonb, tests jsonb)
language sql stable security invoker set search_path = '' as $$ select * from private.learner_overview() $$;
create function public.hand_in_task(p_id uuid, p_answer text) returns boolean
language sql volatile security invoker set search_path = '' as $$ select private.hand_in_task(p_id, p_answer) $$;
create function public.finish_task(p_id uuid, p_score integer) returns boolean
language sql volatile security invoker set search_path = '' as $$ select private.finish_task(p_id, p_score) $$;
create function public.review_task(p_id uuid, p_corrected text, p_comment text, p_rating text) returns boolean
language sql volatile security invoker set search_path = '' as $$ select private.review_task(p_id, p_corrected, p_comment, p_rating) $$;
create function public.task_mail(p_ids uuid[])
returns table (id uuid, email text, name text, kind text, title text, note text, due date)
language sql stable security invoker set search_path = '' as $$ select * from private.task_mail(p_ids) $$;
create function public.task_mailed(p_id uuid) returns void
language sql volatile security invoker set search_path = '' as $$ select private.task_mailed(p_id) $$;

revoke all on all functions in schema private from public, anon;
grant execute on function private.learner_overview(), private.hand_in_task(uuid, text), private.finish_task(uuid, integer),
  private.review_task(uuid, text, text, text), private.task_mail(uuid[]), private.task_mailed(uuid) to authenticated;
revoke all on function public.learner_overview(), public.hand_in_task(uuid, text), public.finish_task(uuid, integer),
  public.review_task(uuid, text, text, text), public.task_mail(uuid[]), public.task_mailed(uuid) from public, anon;
grant execute on function public.learner_overview(), public.hand_in_task(uuid, text), public.finish_task(uuid, integer),
  public.review_task(uuid, text, text, text), public.task_mail(uuid[]), public.task_mailed(uuid) to authenticated;
