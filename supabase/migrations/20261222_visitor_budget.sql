-- One visitor can no longer use up everyone's daily budget.
begin;

alter table faultline.ai_visitors add column if not exists usd numeric(10, 5) not null default 0;

create or replace function faultline.reserve_for(
  p_visitor text, p_usd numeric, p_total_cap numeric, p_day_cap numeric, p_visitor_cap int, p_visitor_usd numeric
) returns text language plpgsql set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
  mine faultline.ai_visitors;
begin
  perform pg_advisory_xact_lock(hashtext('faultline.reserve'));
  select * into mine from faultline.ai_visitors where day = today and visitor = p_visitor;
  if coalesce(mine.calls, 0) >= p_visitor_cap or coalesce(mine.usd, 0) + p_usd > p_visitor_usd then return 'visitor_cap'; end if;
  if (select coalesce(sum(usd), 0) from faultline.ai_spend) + p_usd > p_total_cap then return 'total_cap'; end if;
  if (select coalesce(sum(usd), 0) from faultline.ai_spend where day = today) + p_usd > p_day_cap then return 'day_cap'; end if;
  insert into faultline.ai_visitors as v (day, visitor, calls, usd) values (today, p_visitor, 1, p_usd)
    on conflict (day, visitor) do update set calls = v.calls + 1, usd = v.usd + p_usd;
  insert into faultline.ai_spend as s (day, calls, usd) values (today, 1, p_usd)
    on conflict (day) do update set calls = s.calls + 1, usd = s.usd + p_usd;
  return 'ok';
end $$;

-- Replaces the amount set aside with the real cost, for the day and for the visitor.
create or replace function faultline.settle_for(p_visitor text, p_reserved numeric, p_actual numeric)
returns void language plpgsql set search_path = '' as $$
begin
  update faultline.ai_spend set usd = greatest(0, usd - p_reserved + p_actual)
    where day = (select max(day) from faultline.ai_spend);
  update faultline.ai_visitors set usd = greatest(0, usd - p_reserved + p_actual)
    where visitor = p_visitor and day = (select max(day) from faultline.ai_visitors where visitor = p_visitor);
end $$;

revoke all on all functions in schema faultline from public;
grant execute on all functions in schema faultline to service_role;

commit;
