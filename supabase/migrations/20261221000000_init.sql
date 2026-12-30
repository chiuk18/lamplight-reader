-- Reader app: first schema. Every table has Row Level Security on.
-- Users can read their own rows. Anything that costs money (explanations,
-- chats, usage) is written only by the server (service role).

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  lang text not null default 'ko' check (lang in ('ko', 'en')),
  plan text not null default 'free' check (plan in ('free', 'pro')),
  plan_expires_at timestamptz,
  ai_consent_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  file_hash text not null check (file_hash ~ '^[a-f0-9]{64}$'),
  page_count int not null check (page_count between 1 and 500),
  status text not null default 'uploading' check (status in ('uploading', 'processing', 'ready', 'error')),
  doc_map jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, file_hash)
);

-- One row per document ever started; kept after the document is deleted so the
-- free allowance cannot be reset by deleting and uploading again.
create table public.document_uploads (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  document_id uuid,
  created_at timestamptz not null default now()
);

create table public.pages (
  document_id uuid not null references public.documents (id) on delete cascade,
  page_no int not null check (page_no >= 1),
  user_id uuid not null references auth.users (id) on delete cascade,
  text text not null default '',
  items jsonb not null default '[]',
  width real not null,
  height real not null,
  image_path text not null,
  primary key (document_id, page_no)
);

create table public.explanations (
  document_id uuid not null references public.documents (id) on delete cascade,
  page_no int not null,
  lang text not null check (lang in ('ko', 'en')),
  user_id uuid not null references auth.users (id) on delete cascade,
  model text not null,
  content jsonb not null,
  created_at timestamptz not null default now(),
  primary key (document_id, page_no, lang)
);

create table public.chat_messages (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  page_no int not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index chat_messages_doc_idx on public.chat_messages (document_id, created_at);
create index chat_messages_user_idx on public.chat_messages (user_id, created_at);

-- Real token counts per call, so the margin plan can use measured numbers.
create table public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  document_id uuid,
  kind text not null,
  model text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cache_write_tokens int not null default 0,
  cache_read_tokens int not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  created_at timestamptz not null default now()
);
create index usage_events_user_idx on public.usage_events (user_id, created_at);

alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_uploads enable row level security;
alter table public.pages enable row level security;
alter table public.explanations enable row level security;
alter table public.chat_messages enable row level security;
alter table public.usage_events enable row level security;

-- profiles: read own; change only language and consent (never the plan)
create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from authenticated;
grant update (lang, ai_consent_at) on public.profiles to authenticated;

-- documents: read and delete own; created by the server after the limit check
create policy documents_select on public.documents for select to authenticated using (user_id = (select auth.uid()));
create policy documents_delete on public.documents for delete to authenticated using (user_id = (select auth.uid()));

-- pages: read own; add pages only to your own document while it is uploading
create policy pages_select on public.pages for select to authenticated using (user_id = (select auth.uid()));
create policy pages_insert on public.pages for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.documents d
    where d.id = document_id and d.user_id = (select auth.uid()) and d.status = 'uploading' and page_no <= d.page_count
  )
);

create policy explanations_select on public.explanations for select to authenticated using (user_id = (select auth.uid()));
create policy chat_select on public.chat_messages for select to authenticated using (user_id = (select auth.uid()));
-- document_uploads and usage_events: no user access at all

-- new user -> profile row
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- page images: private bucket, files under <user id>/<document id>/<page>.jpg
insert into storage.buckets (id, name, public) values ('pages', 'pages', false) on conflict (id) do nothing;

create policy pages_files_select on storage.objects for select to authenticated
  using (bucket_id = 'pages' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy pages_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'pages' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy pages_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'pages' and (storage.foldername(name))[1] = (select auth.uid())::text);
