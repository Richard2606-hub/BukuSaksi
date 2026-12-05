-- Option B: every owner gets their own shop; helpers join an owner's shop.
-- One row per person (email is the key), so each person belongs to exactly one shop.
-- user_id is filled in on that person's first sign-in (a helper can be added
-- by email before they have ever signed in).

create table if not exists shop_members (
  email text primary key check (email = lower(email)),
  shop_id uuid not null references shops(id),
  role text not null check (role in ('owner', 'helper')),
  user_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists shop_members_shop_id_idx on shop_members (shop_id);

-- The app reads and writes this table only with the service role on the server.
-- RLS with no policies keeps it closed to the public anon key.
alter table shop_members enable row level security;
