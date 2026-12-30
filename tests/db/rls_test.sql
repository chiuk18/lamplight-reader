-- Run after stubs.sql and the migration. Raises an exception on any failure.
\set ON_ERROR_STOP on
insert into auth.users values ('11111111-1111-1111-1111-111111111111', 'a@x.com'), ('22222222-2222-2222-2222-222222222222', 'b@x.com');

-- the trigger made profiles
do $$ begin
  if (select count(*) from public.profiles) <> 2 then raise exception 'profiles not created'; end if;
end $$;

-- server (service role) creates a document for user A
set role service_role;
insert into public.documents (id, user_id, title, file_hash, page_count)
values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Doc A', repeat('a', 64), 2);
reset role;

-- act as user A
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

do $$ begin
  if (select count(*) from public.documents) <> 1 then raise exception 'A should see own document'; end if;
end $$;

insert into public.pages (document_id, page_no, user_id, text, width, height, image_path)
values ('aaaaaaaa-0000-0000-0000-000000000001', 1, '11111111-1111-1111-1111-111111111111', 'hello', 612, 792, '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001/1.jpg');

-- A cannot add a page beyond page_count
do $$ begin
  begin
    insert into public.pages (document_id, page_no, user_id, width, height, image_path)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 3, '11111111-1111-1111-1111-111111111111', 1, 1, 'x');
    raise exception 'page beyond page_count was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A cannot create documents directly (limits are checked on the server)
do $$ begin
  begin
    insert into public.documents (user_id, title, file_hash, page_count) values ('11111111-1111-1111-1111-111111111111', 'x', repeat('b', 64), 1);
    raise exception 'direct document insert was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A can change language but not the plan
update public.profiles set lang = 'en' where id = '11111111-1111-1111-1111-111111111111';
do $$ begin
  begin
    update public.profiles set plan = 'pro' where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'plan update was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A cannot write explanations (they cost money; server only)
do $$ begin
  begin
    insert into public.explanations (document_id, page_no, lang, user_id, model, content)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 1, 'ko', '11111111-1111-1111-1111-111111111111', 'm', '{}');
    raise exception 'explanation insert was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A cannot read usage events
do $$ begin
  if (select count(*) from public.usage_events) <> 0 then raise exception 'usage visible'; end if;
end $$;

-- storage: A can upload into own folder only
insert into storage.objects (bucket_id, name) values ('pages', '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001/1.jpg');
do $$ begin
  begin
    insert into storage.objects (bucket_id, name) values ('pages', '22222222-2222-2222-2222-222222222222/x/1.jpg');
    raise exception 'upload into another user folder was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

-- act as user B: sees nothing of A
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  if (select count(*) from public.documents) <> 0 then raise exception 'B sees A document'; end if;
  if (select count(*) from public.pages) <> 0 then raise exception 'B sees A pages'; end if;
  if (select count(*) from storage.objects) <> 0 then raise exception 'B sees A files'; end if;
  if (select count(*) from public.profiles) <> 1 then raise exception 'B sees other profiles'; end if;
end $$;
-- B cannot add pages to A's document
do $$ begin
  begin
    insert into public.pages (document_id, page_no, user_id, width, height, image_path)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 2, '22222222-2222-2222-2222-222222222222', 1, 1, 'x');
    raise exception 'B added a page to A document';
  exception when insufficient_privilege then null;
  end;
end $$;
-- B deleting A's document does nothing
delete from public.documents where id = 'aaaaaaaa-0000-0000-0000-000000000001';
reset role;
do $$ begin
  if (select count(*) from public.documents) <> 1 then raise exception 'B deleted A document'; end if;
end $$;

-- recall review rows: written by the server, readable only by their owner
set role service_role;
insert into public.recall_progress (document_id, section_idx, user_id, level, last_score, attempts)
values ('aaaaaaaa-0000-0000-0000-000000000001', 0, '11111111-1111-1111-1111-111111111111', 2, 85, 1);
insert into public.flashcards (document_id, user_id, front, back)
values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'What is the spacing effect?', 'Spread-out review lasts longer.');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if (select count(*) from public.flashcards) <> 1 then raise exception 'A should see own flashcard'; end if;
  if (select count(*) from public.recall_progress) <> 1 then raise exception 'A should see own progress'; end if;
  begin
    update public.recall_progress set level = 4;
    if (select level from public.recall_progress limit 1) = 4 then raise exception 'A changed own level directly'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  if (select count(*) from public.flashcards) <> 0 then raise exception 'B sees A flashcards'; end if;
  begin
    insert into public.flashcards (document_id, user_id, front, back)
    values ('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'x', 'y');
    raise exception 'B added a flashcard to A document';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- A deletes own document: pages go with it
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
delete from public.documents where id = 'aaaaaaaa-0000-0000-0000-000000000001';
reset role;
do $$ begin
  if (select count(*) from public.pages) <> 0 then raise exception 'pages not deleted with document'; end if;
  if (select count(*) from public.flashcards) <> 0 then raise exception 'flashcards not deleted with document'; end if;
end $$;

-- deleting the user removes their profile
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
do $$ begin
  if exists (select 1 from public.profiles where id = '11111111-1111-1111-1111-111111111111') then raise exception 'profile left after user delete'; end if;
end $$;
select 'RLS TESTS PASSED' as result;
