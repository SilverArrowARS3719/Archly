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
