-- Run once in your Supabase project's SQL Editor.
create table if not exists public.toolbox_documents (
  user_id uuid not null references auth.users(id) on delete cascade,
  collection text not null check (length(collection) between 1 and 200),
  id text not null check (length(id) between 1 and 200),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 65536),
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, collection, id)
);

alter table public.toolbox_documents enable row level security;
revoke all on public.toolbox_documents from public, anon;
grant select, insert, update on public.toolbox_documents to authenticated;

drop policy if exists "Read own Toolbox documents" on public.toolbox_documents;
create policy "Read own Toolbox documents" on public.toolbox_documents
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Insert own Toolbox documents" on public.toolbox_documents;
create policy "Insert own Toolbox documents" on public.toolbox_documents
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Update own Toolbox documents" on public.toolbox_documents;
create policy "Update own Toolbox documents" on public.toolbox_documents
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.toolbox_stamp_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- A stale offline update cannot restore an entry deleted on another device.
  new.deleted = old.deleted or new.deleted;
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists toolbox_document_timestamp on public.toolbox_documents;
create trigger toolbox_document_timestamp before update on public.toolbox_documents
  for each row execute function public.toolbox_stamp_update();
