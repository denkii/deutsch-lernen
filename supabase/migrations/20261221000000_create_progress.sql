-- Already applied to the project "deutsch-lernen".
create table public.progress (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  rev bigint not null default 1,
  updated_at timestamptz not null default now(),
  constraint progress_state_is_object check (jsonb_typeof(state) = 'object'),
  constraint progress_state_size check (pg_column_size(state) < 1000000)
);
comment on table public.progress is 'One learning-progress document per learner. rev guards against two devices overwriting each other.';
alter table public.progress enable row level security;
revoke all on public.progress from anon, authenticated;
grant select, insert, update on public.progress to authenticated;
create policy "Learners read their own progress" on public.progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Learners create their own progress" on public.progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Learners update their own progress" on public.progress
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
