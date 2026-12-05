-- 0005: an owner can delete a shop they own, but only while it is empty.
-- Entries are append-only (hash chain), so a shop with any record can never be erased.
-- One function so the emptiness check and the delete happen in a single transaction.
create or replace function delete_empty_shop(p_shop_id uuid)
returns text
language plpgsql
as $$
begin
  -- Lock the shop row so nothing can be added to it while we check and delete.
  perform 1 from shops where id = p_shop_id for update;
  if not found then
    return 'not_found';
  end if;
  if exists (select 1 from customers where shop_id = p_shop_id)
     or exists (select 1 from bills where shop_id = p_shop_id)
     or exists (select 1 from entries where shop_id = p_shop_id)
     or exists (select 1 from book_imports where shop_id = p_shop_id) then
    return 'not_empty';
  end if;
  delete from usage_events where shop_id = p_shop_id;
  delete from shop_members where shop_id = p_shop_id;
  delete from shops where id = p_shop_id;
  return 'deleted';
end;
$$;

-- Only the server (service role) may call it, never the browser's anon key.
revoke all on function delete_empty_shop(uuid) from public, anon, authenticated;
grant execute on function delete_empty_shop(uuid) to service_role;
