-- Archly's database: one saved plan per account. Run in Supabase's SQL editor (safe to run again).
-- Row level security keeps every plan to its owner: the public key in the app can read or write nothing else.
create table if not exists public.plans (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null check (octet_length(data::text) <= 5242880), -- the same 5 MB cap as a project file
  updated_at timestamptz not null default now()
);

alter table public.plans enable row level security;
revoke all on public.plans from anon;
grant select, insert, update on public.plans to authenticated;

drop policy if exists "own plan: read" on public.plans;
drop policy if exists "own plan: add" on public.plans;
drop policy if exists "own plan: change" on public.plans;
create policy "own plan: read" on public.plans for select to authenticated using ((select auth.uid()) = user_id);
create policy "own plan: add" on public.plans for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own plan: change" on public.plans for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Reviews Archie asks for now and then. Anyone logged in can add their own; nobody can read, change or delete
-- them through the app (read them in the Supabase dashboard).
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon;
grant insert (rating, comment) on public.feedback to authenticated;
drop policy if exists "own feedback: add" on public.feedback;
create policy "own feedback: add" on public.feedback for insert to authenticated with check ((select auth.uid()) = user_id);
