-- Per-entry owner flags (important / finished) kept outside the immutable entries hash-chain.
create table if not exists entry_flags (
  entry_id uuid primary key references entries(id) on delete cascade,
  important boolean not null default false,
  finished boolean not null default false,
  updated_at timestamptz not null default now()
);
