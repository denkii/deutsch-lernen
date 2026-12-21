-- Already applied to the project "deutsch-lernen".
-- Admins may read a summary of every learner. They cannot change anything, and notes,
-- written texts and single answers never leave the database.
-- To make someone an admin, run in the SQL editor:
--   insert into private.admins (user_id) select id from auth.users where email = '...';
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
comment on table private.admins is 'Who may see the overview of all learners. Not reachable through the API.';
alter table private.admins enable row level security;
revoke all on private.admins from public, anon, authenticated;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins a where a.user_id = (select auth.uid()))
$$;

-- An object, or {} when a learner's document holds something else.
create function private.obj(j jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j) = 'object' then j else '{}'::jsonb end
$$;

create function private.learner_overview()
returns table (email text, name text, level text, saved_at timestamptz, words integer, steps jsonb, days jsonb, tests jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins may see this.' using errcode = '42501';
  end if;
  return query
    select u.email::text,
      left(p.state -> 'profile' ->> 'name', 40),
      left(p.state -> 'profile' ->> 'level', 2),
      p.updated_at,
      (select count(*)::integer from jsonb_object_keys(private.obj(p.state -> 'cards'))),
      private.obj(p.state -> 'steps'),
      private.obj(p.state -> 'days'),
      (select coalesce(jsonb_object_agg(t.key, jsonb_build_object(
          't', t.value -> 't', 'kind', t.value -> 'kind', 'ref', t.value -> 'ref', 'title', t.value -> 'title',
          'score', t.value -> 'score', 'passed', t.value -> 'passed')), '{}'::jsonb)
        from jsonb_each(private.obj(p.state -> 'tests')) t where jsonb_typeof(t.value) = 'object')
    from auth.users u left join public.progress p on p.user_id = u.id
    order by p.updated_at desc nulls last, u.created_at;
end
$$;

revoke all on all functions in schema private from public, anon;
grant execute on function private.is_admin(), private.learner_overview() to authenticated;

-- The API only sees these two thin wrappers.
create function public.is_admin() returns boolean
language sql stable security invoker set search_path = '' as $$ select private.is_admin() $$;
create function public.learner_overview()
returns table (email text, name text, level text, saved_at timestamptz, words integer, steps jsonb, days jsonb, tests jsonb)
language sql stable security invoker set search_path = '' as $$ select * from private.learner_overview() $$;
revoke all on function public.is_admin(), public.learner_overview() from public, anon;
grant execute on function public.is_admin(), public.learner_overview() to authenticated;
