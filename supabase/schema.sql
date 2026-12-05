-- Adaptive Map: shared walker reports.
-- Paste this whole file into Supabase > SQL Editor > New query, then Run.
-- It is safe to run again: every statement checks before creating.
--
-- Walkers have no accounts. Each browser makes a random device id, which is
-- only used so one person cannot vote on the same report twice.

create table if not exists public.reports (
  id            text primary key check (char_length(id) between 6 and 64),
  category      text not null check (char_length(category) <= 40),
  severity      smallint not null default 2 check (severity between 1 and 3),
  source        text not null default 'manual' check (char_length(source) <= 20),
  lat           double precision not null check (lat between 37.6 and 37.9),
  lng           double precision not null check (lng between -122.6 and -122.3),
  title         text not null check (char_length(title) between 1 and 120),
  description   text not null default '' check (char_length(description) <= 600),
  ai_generated  boolean not null default false,
  ai_edited     boolean not null default false,
  confidence    real,
  model         text check (char_length(model) <= 80),
  photo         text check (photo is null or char_length(photo) <= 400000),
  lifetime_min  integer not null check (lifetime_min between 5 and 10080),
  confirmations integer not null default 0,
  dismissals    integer not null default 0,
  device_id     uuid not null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null
);

create index if not exists reports_expires_idx on public.reports (expires_at);

create table if not exists public.report_votes (
  report_id  text not null references public.reports (id) on delete cascade,
  device_id  uuid not null,
  vote       text not null check (vote in ('still', 'cleared')),
  created_at timestamptz not null default now(),
  primary key (report_id, device_id)
);

-- New reports: the server sets the clock, so a client cannot backdate or
-- give a report a very long life.
create or replace function public.reports_before_insert() returns trigger
language plpgsql as $$
begin
  new.created_at := now();
  new.expires_at := now() + make_interval(mins => new.lifetime_min);
  new.confirmations := 0;
  new.dismissals := 0;
  return new;
end $$;

drop trigger if exists reports_before_insert on public.reports;
create trigger reports_before_insert before insert on public.reports
  for each row execute function public.reports_before_insert();

-- A vote updates the counts. "Still there" restarts the expiry clock.
create or replace function public.report_votes_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.vote = 'still' then
    update reports
       set confirmations = confirmations + 1,
           expires_at = greatest(expires_at, now() + make_interval(mins => lifetime_min))
     where id = new.report_id;
  else
    update reports set dismissals = dismissals + 1 where id = new.report_id;
  end if;
  return new;
end $$;

drop trigger if exists report_votes_after_insert on public.report_votes;
create trigger report_votes_after_insert after insert on public.report_votes
  for each row execute function public.report_votes_after_insert();

-- Row level security: anyone with the public key may read open reports, add
-- a report and vote once. Nobody may edit or delete through the API.
alter table public.reports enable row level security;
alter table public.report_votes enable row level security;

drop policy if exists "read open reports" on public.reports;
create policy "read open reports" on public.reports
  for select to anon, authenticated using (expires_at > now() - interval '7 days');

drop policy if exists "add a report" on public.reports;
create policy "add a report" on public.reports
  for insert to anon, authenticated with check (true);

drop policy if exists "vote once" on public.report_votes;
create policy "vote once" on public.report_votes
  for insert to anon, authenticated with check (true);

-- "Undo" right after posting: only the device that posted it, and only for
-- ten minutes. The device id is a random secret kept in that browser.
create or replace function public.undo_report(report_id text, device uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from reports
   where id = report_id and device_id = device and created_at > now() - interval '10 minutes';
  get diagnostics n = row_count;
  return n > 0;
end $$;

grant execute on function public.undo_report(text, uuid) to anon, authenticated;

-- Live updates for new reports and vote counts.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reports'
  ) then
    alter publication supabase_realtime add table public.reports;
  end if;
end $$;
