\i stub4.sql
create function public.prayer_week(ts timestamptz default now()) returns date language sql stable as $$
  select (ts at time zone 'Asia/Seoul')::date - ((extract(isodow from (ts at time zone 'Asia/Seoul')::date)::int + 1) % 7); $$;
create table public.practice_votes (meeting_date date primary key check (extract(isodow from meeting_date) = 6), state text);
create function public.decide_practice(p_date date, p_decision text) returns json language plpgsql as $$
begin
  if extract(isodow from p_date) <> 6 then raise exception '토요일을 골라 주세요.'; end if;
  return json_build_object('ok', true);
end $$;
alter table public.services add constraint services_sunday check (ministry_id is not null or extract(isodow from service_date) = 7);
alter table public.team_meetings add constraint team_meetings_saturday check (extract(isodow from meeting_date) = 6) not valid;
