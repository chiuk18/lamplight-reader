-- Leveled recall review (백지복습): the review sheet per document and language,
-- each section's level, and flashcards made from what was missed.
-- All rows are written by the server (service role) after grading; users can read their own.

create table public.recall_plans (
  document_id uuid not null references public.documents (id) on delete cascade,
  lang text not null check (lang in ('ko', 'en')),
  user_id uuid not null references auth.users (id) on delete cascade,
  model text not null,
  plan jsonb not null,
  created_at timestamptz not null default now(),
  primary key (document_id, lang)
);

create table public.recall_progress (
  document_id uuid not null references public.documents (id) on delete cascade,
  section_idx int not null check (section_idx >= 0),
  user_id uuid not null references auth.users (id) on delete cascade,
  level int not null check (level between 1 and 4),
  last_score int check (last_score between 0 and 100),
  attempts int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (document_id, section_idx)
);

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  front text not null,
  back text not null,
  page_no int not null default 1,
  quote text not null default '',
  box int not null default 1 check (box between 1 and 5),
  due_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (document_id, front)
);
create index flashcards_user_due on public.flashcards (user_id, due_at);

alter table public.recall_plans enable row level security;
alter table public.recall_progress enable row level security;
alter table public.flashcards enable row level security;

create policy recall_plans_select on public.recall_plans for select to authenticated using (user_id = (select auth.uid()));
create policy recall_progress_select on public.recall_progress for select to authenticated using (user_id = (select auth.uid()));
create policy flashcards_select on public.flashcards for select to authenticated using (user_id = (select auth.uid()));
