-- The API refuses updates without a WHERE clause, also inside functions.
create or replace function private.clock_done(p_secret text, p_news bigint[], p_gone text[], p_weekly boolean, p_vapid jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.clock_check(p_secret);
  update private.outbox set sent_at = now() where id = any (p_news);
  delete from private.outbox where created_at < now() - interval '60 days';
  delete from public.push_subscriptions where endpoint = any (p_gone);
  if p_weekly then update private.clock set weekly = (now() at time zone 'Europe/Berlin')::date where id; end if;
  if p_vapid is not null and not exists (select 1 from vault.secrets s where s.name = 'vapid') then
    perform vault.create_secret(p_vapid::text, 'vapid', 'Key pair for the reminders');
    update private.clock set vapid_public = p_vapid ->> 'public' where id;
  end if;
end
$$;
