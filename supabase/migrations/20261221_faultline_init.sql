-- Faultline keeps almost nothing on a server: saved AI answers, and a running total of what the
-- live AI has cost, so the cap holds across every visitor and every server instance.
begin;

create schema if not exists faultline;
grant usage on schema faultline to service_role;

create table faultline.ai_answers (
  key text primary key,
  step text not null,
  output jsonb not null,
  created_at timestamptz not null default now()
);

create table faultline.ai_spend (
  day date primary key,
  calls int not null default 0,
  usd numeric(10, 5) not null default 0
);

create table faultline.ai_visitors (
  day date not null,
  visitor text not null, -- a salted one-way hash, never an address
  calls int not null default 0,
  primary key (day, visitor)
);

alter table faultline.ai_answers enable row level security;
alter table faultline.ai_spend enable row level security;
alter table faultline.ai_visitors enable row level security;
-- No policies: only the server's key can read or write. The browser never talks to this schema.

-- Sets the worst-case cost aside before a call is made, so many calls at once cannot pass the cap.
create function faultline.reserve(p_visitor text, p_usd numeric, p_total_cap numeric, p_day_cap numeric, p_visitor_cap int)
returns text language plpgsql set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
  mine int;
begin
  perform pg_advisory_xact_lock(hashtext('faultline.reserve'));
  if (select coalesce(sum(usd), 0) from faultline.ai_spend) + p_usd > p_total_cap then return 'total_cap'; end if;
  if (select coalesce(sum(usd), 0) from faultline.ai_spend where day = today) + p_usd > p_day_cap then return 'day_cap'; end if;
  insert into faultline.ai_visitors (day, visitor, calls) values (today, p_visitor, 1)
    on conflict (day, visitor) do update set calls = faultline.ai_visitors.calls + 1
    returning calls into mine;
  if mine > p_visitor_cap then return 'visitor_cap'; end if;
  insert into faultline.ai_spend (day, calls, usd) values (today, 1, p_usd)
    on conflict (day) do update set calls = faultline.ai_spend.calls + 1, usd = faultline.ai_spend.usd + p_usd;
  return 'ok';
end $$;

-- Replaces the amount set aside with what the call really cost.
create function faultline.settle(p_reserved numeric, p_actual numeric)
returns void language sql set search_path = '' as $$
  update faultline.ai_spend set usd = greatest(0, usd - p_reserved + p_actual)
  where day = (select max(day) from faultline.ai_spend);
$$;

revoke all on all functions in schema faultline from public;
grant execute on all functions in schema faultline to service_role;
grant all on all tables in schema faultline to service_role;

commit;
