-- The tutor now also speaks in calls, where every answer is one question: 150 a day instead of 60.
create or replace function private.tutor_take() returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); used integer;
begin
  if me is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  insert into private.tutor_use as u (user_id) values (me)
    on conflict (user_id, day) do update set n = u.n + 1 where u.n < 150
    returning n into used;
  return used is not null;
end
$$;
