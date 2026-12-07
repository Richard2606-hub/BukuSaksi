-- 0008: keep photos privately, measure reading accuracy, and let an owner delete a shop
-- with everything in it.

-- Photos of 555 pages and orders go to a private bucket. Only the server (service role)
-- reads or writes it; there are no public URLs. The app removes photos after 90 days.
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

-- One book_imports row per photo read: what kind it was, what the model read (ocr_json),
-- and, once the owner saves the reviewed rows, how many fields the model had right.
alter table book_imports add column if not exists kind text not null default 'page';
alter table book_imports drop constraint if exists book_imports_kind_check;
alter table book_imports add constraint book_imports_kind_check check (kind in ('page', 'order'));
alter table book_imports add column if not exists accuracy jsonb;
create index if not exists book_imports_shop_idx on book_imports (shop_id, created_at);

-- entries stays append-only. UPDATE is always refused. DELETE is refused too, except inside
-- delete_shop_everything below, and then only for the shop being deleted.
-- This block stops mistakes; tampering is caught by the hash chain (Check record), not by it.
create or replace function forbid_entry_mutation()
returns trigger as $$
begin
  if tg_op = 'DELETE'
     and current_setting('bukusaksi.deleting_shop', true) = old.shop_id::text then
    return old;
  end if;
  raise exception 'entries is append-only: % blocked', tg_op;
end;
$$ language plpgsql;

-- The owner deletes a shop and every record in it, in one transaction: customers, their
-- entries and links, bills, photo reads, helpers and the usage log. Photos in Storage are
-- removed by the app first (lib/store.ts deleteShopEverything).
create or replace function delete_shop_everything(p_shop_id uuid)
returns text
language plpgsql
as $$
begin
  -- Lock the shop row so nothing is added to it while it is deleted.
  perform 1 from shops where id = p_shop_id for update;
  if not found then
    return 'not_found';
  end if;
  -- Transaction-local: ends with this call.
  perform set_config('bukusaksi.deleting_shop', p_shop_id::text, true);
  delete from confirm_tokens where customer_id in (select id from customers where shop_id = p_shop_id);
  delete from entry_flags where entry_id in (select id from entries where shop_id = p_shop_id);
  delete from entries where shop_id = p_shop_id;
  delete from bills where shop_id = p_shop_id;
  delete from customers where shop_id = p_shop_id;
  delete from book_imports where shop_id = p_shop_id;
  delete from usage_events where shop_id = p_shop_id;
  delete from shop_members where shop_id = p_shop_id;
  delete from shops where id = p_shop_id;
  perform set_config('bukusaksi.deleting_shop', '', true);
  return 'deleted';
end;
$$;

-- Only the server (service role) may call it, never the browser's anon key.
revoke all on function delete_shop_everything(uuid) from public, anon, authenticated;
grant execute on function delete_shop_everything(uuid) to service_role;
