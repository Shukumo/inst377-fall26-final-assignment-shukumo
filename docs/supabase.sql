-- Run this once in the Supabase SQL Editor.
create table if not exists public.favorites (
  id bigint generated always as identity primary key,
  ol_key text not null unique,          -- Open Library work key, e.g. /works/OL82563W
  title text not null,
  author text,
  first_publish_year integer,
  cover_id integer,                     -- Open Library cover id
  created_at timestamptz not null default now()
);

-- The server connects with the anon key, so allow it to use this table.
alter table public.favorites enable row level security;

create policy "anon can read favorites" on public.favorites
  for select to anon using (true);
create policy "anon can add favorites" on public.favorites
  for insert to anon with check (true);
create policy "anon can remove favorites" on public.favorites
  for delete to anon using (true);
