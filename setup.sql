-- Видеопоздравления: настройка Supabase.
-- Вставьте всё целиком в SQL Editor проекта и нажмите Run.

-- 1. Таблица с подписями к видео
create table if not exists public.greetings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  to_name text not null default '' check (char_length(to_name) <= 80),
  from_name text not null check (char_length(from_name) between 1 and 80),
  msg text not null default '' check (char_length(msg) <= 500),
  path text not null unique check (path ~ '^[a-z0-9]+\.(webm|mp4|mov)$')
);

alter table public.greetings enable row level security;

-- Все могут смотреть и добавлять. Менять и удалять — только вы, в панели Supabase.
drop policy if exists "greetings read" on public.greetings;
create policy "greetings read" on public.greetings for select to anon, authenticated using (true);
drop policy if exists "greetings add" on public.greetings;
create policy "greetings add" on public.greetings for insert to anon, authenticated with check (true);
grant select, insert on public.greetings to anon, authenticated;

-- 2. Хранилище для видео: публичное чтение, до 50 МБ на файл, только видео
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', true, 52428800, array['video/webm', 'video/mp4', 'video/quicktime'])
on conflict (id) do update set public = true, file_size_limit = 52428800,
  allowed_mime_types = array['video/webm', 'video/mp4', 'video/quicktime'];

-- Загружать новые файлы может любой; перезаписывать и удалять — нет
drop policy if exists "videos upload" on storage.objects;
create policy "videos upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'videos');
