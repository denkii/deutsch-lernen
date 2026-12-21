-- How many recordings somebody had turned into text today: at most 150. The recordings are not stored.
create table private.hear_use (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  n integer not null default 1,
  primary key (user_id, day)
);
alter table private.hear_use enable row level security;
revoke all on private.hear_use from public, anon, authenticated;

create function private.hear_take() returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); used integer;
begin
  if me is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  insert into private.hear_use as u (user_id) values (me)
    on conflict (user_id, day) do update set n = u.n + 1 where u.n < 150
    returning n into used;
  return used is not null;
end
$$;
create function public.hear_take() returns boolean
language sql volatile security invoker set search_path = '' as $$ select private.hear_take() $$;
revoke all on function private.hear_take(), public.hear_take() from public, anon;
grant execute on function private.hear_take(), public.hear_take() to authenticated;
