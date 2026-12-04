-- Buku Saksi schema. entries is append-only: UPDATE and DELETE are blocked at the database level.

create table if not exists shops (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id),
  name text not null,
  duitnow_qr_path text,
  created_at timestamptz not null default now()
);

create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops(id) not null,
  nickname text not null,
  phone_e164 text not null,
  created_at timestamptz not null default now()
);

create table if not exists bills (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops(id) not null,
  customer_id uuid references customers(id) not null,
  items_json jsonb not null,
  total_sen int not null check (total_sen >= 0),
  photo_path text,
  status text not null check (status in ('sent','paid','on_credit')),
  created_at timestamptz not null default now()
);

create table if not exists entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops(id) not null,
  customer_id uuid references customers(id) not null,
  seq int not null,
  type text not null check (type in ('opening','debt','payment','receipt','confirm','dispute','correction')),
  amount_sen int not null,
  items jsonb not null default '[]',
  ref_entry_id uuid,
  bill_id uuid,
  note text,
  prev_hash char(64) not null,
  hash char(64) not null,
  created_at timestamptz not null default now(),
  unique (customer_id, seq)
);

create table if not exists book_imports (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops(id) not null,
  photo_path text,
  ocr_json jsonb,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists usage_events (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references shops(id) not null,
  kind text not null,
  detail text,
  created_at timestamptz not null default now()
);


create table if not exists confirm_tokens (
  token text primary key,
  customer_id uuid references customers(id) not null,
  entry_id uuid references entries(id) not null,
  used boolean not null default false,
  created_at timestamptz not null default now()
);

-- Append-only enforcement: reject any UPDATE or DELETE on entries.
create or replace function forbid_entry_mutation()
returns trigger as $$
begin
  raise exception 'entries is append-only: % blocked', tg_op;
end;
$$ language plpgsql;

drop trigger if exists entries_no_update on entries;
create trigger entries_no_update
  before update on entries
  for each row execute function forbid_entry_mutation();

drop trigger if exists entries_no_delete on entries;
create trigger entries_no_delete
  before delete on entries
  for each row execute function forbid_entry_mutation();
