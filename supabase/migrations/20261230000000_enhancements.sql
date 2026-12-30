-- Enhancements: document renaming, chat clearing, and card text editing by owner.

-- Allow users to rename their own documents (only title column; never status/doc_map/page_count)
create policy documents_update on public.documents for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
revoke update on public.documents from authenticated;
grant update (title) on public.documents to authenticated;

-- Allow users to clear their own chat history per document
create policy chat_delete on public.chat_messages for delete to authenticated
  using (user_id = (select auth.uid()));
