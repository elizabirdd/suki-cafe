-- Semester Café. Every table starts with cafe_, so it can share a Supabase project with another app.
-- One café has one owner: the first account to claim it. Row rules then limit every row to that owner.

create table public.cafe_owner (
  only_one boolean primary key default true check (only_one),
  user_id uuid not null references auth.users (id) on delete cascade
);
alter table public.cafe_owner enable row level security;
revoke all on public.cafe_owner from anon, authenticated;

create function public.cafe_claim() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  insert into public.cafe_owner (user_id) values (auth.uid()) on conflict do nothing;
  return exists (select 1 from public.cafe_owner where user_id = auth.uid());
end $$;
revoke execute on function public.cafe_claim() from public, anon;
grant execute on function public.cafe_claim() to authenticated;

create function public.cafe_is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cafe_owner where user_id = (select auth.uid()))
$$;
revoke execute on function public.cafe_is_owner() from public, anon;
grant execute on function public.cafe_is_owner() to authenticated;

create table public.cafe_profile (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  theme_id text not null default 'kissaten',
  custom_theme jsonb check (pg_column_size(custom_theme) < 1500000),
  term_name text not null default '',
  term_start date not null,
  term_weeks integer not null default 14 check (term_weeks between 1 and 30),
  recess_week integer,
  pet_name text not null default '',
  pet_photo text not null default '' check (length(pet_photo) < 400000),
  pet_coat text not null default 'red',
  care_days integer not null default 21 check (care_days between 1 and 365),
  calendar_url text not null default '',
  learn_url text not null default '',
  clubs jsonb not null default '[]',
  skip_outside boolean not null default false,
  onboarded boolean not null default false
);

create table public.cafe_modules (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code text not null, name text not null default '', section text not null default '',
  day smallint check (day between 0 and 6), start text not null default '', "end" text not null default '',
  venue text not null default '', elearn_url text not null default '',
  has_exam boolean not null default false, exam_at timestamptz, exam_venue text not null default '',
  has_presentation boolean not null default false, presentation_at timestamptz,
  weights jsonb not null default '[]', contacts jsonb not null default '[]', links jsonb not null default '[]',
  topics jsonb not null default '{}', position integer not null default 0
);

create table public.cafe_tasks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  module_id uuid not null references public.cafe_modules (id) on delete cascade,
  week integer not null, title text not null, due_at timestamptz,
  place text not null default '', url text not null default '', graded boolean not null default false,
  weight numeric, category text not null default '', notes text not null default '',
  done boolean not null default false, routine boolean not null default false
);
create index on public.cafe_tasks (module_id);

create table public.cafe_events (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null, at timestamptz not null, all_day boolean not null default false,
  kind text not null check (kind in ('deadline', 'event')), place text not null default '', done boolean not null default false
);

create table public.cafe_care (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('groom', 'bath')), on_date date not null
);

create table public.cafe_jots (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  club_id text not null, text text not null, due_at timestamptz, done boolean not null default false,
  source text not null default '', created_at timestamptz not null default now()
);

create table public.cafe_links (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null, url text not null, grp text not null default '', position integer not null default 0
);

do $$
declare t text;
begin
  foreach t in array array['profile', 'modules', 'tasks', 'events', 'care', 'jots', 'links'] loop
    execute format('alter table public.cafe_%I enable row level security', t);
    execute format('revoke all on public.cafe_%I from anon', t);
    execute format('grant select, insert, update, delete on public.cafe_%I to authenticated', t);
    execute format('create policy owner_only on public.cafe_%I for all to authenticated
      using (user_id = (select auth.uid()) and (select public.cafe_is_owner()))
      with check (user_id = (select auth.uid()) and (select public.cafe_is_owner()))', t);
    if t <> 'profile' then execute format('create index on public.cafe_%I (user_id)', t); end if;
  end loop;
end $$;
