-- Rückmeldungen aus der App (Supabase-Projekt "nodra", Region eu-central-1).
-- Die App darf nur einsenden (Rolle anon, nur INSERT). Lesen und Pflegen geht nur im Dashboard bzw. mit dem Dienstschlüssel.
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('fehler', 'vorschlag')),
  title text not null check (char_length(title) between 3 and 200),
  body text not null check (char_length(body) between 3 and 8000),
  priority text check (priority in ('nice', 'wichtig')),
  app_version text check (char_length(app_version) <= 20),
  device text check (char_length(device) <= 2000),
  log text check (char_length(log) <= 4000),
  install_id text check (char_length(install_id) <= 64),
  status text not null default 'neu' check (status in ('neu', 'gesehen', 'geplant', 'erledigt', 'abgelehnt')),
  note text
);

alter table public.feedback enable row level security;

create policy "anon darf einsenden" on public.feedback
  for insert to anon
  with check (status = 'neu' and note is null);

grant insert on public.feedback to anon;
revoke select, update, delete on public.feedback from anon, authenticated;
