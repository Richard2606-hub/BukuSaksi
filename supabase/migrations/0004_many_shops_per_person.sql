-- 0004: one person can own several shops and help in others.
-- shop_members was keyed by email (one shop per person); now one row per (email, shop).
alter table shop_members drop constraint if exists shop_members_pkey;
alter table shop_members add primary key (email, shop_id);
-- The (email, shop_id) key already serves lookups by email; this one serves "members of a shop".
create index if not exists shop_members_shop_id_idx on shop_members (shop_id);
-- A shop has exactly one owner.
create unique index if not exists shop_members_one_owner_idx on shop_members (shop_id) where role = 'owner';
