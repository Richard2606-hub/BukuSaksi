-- 0007: email sign-in requests, for the limits in lib/signin-limits.ts.
-- Supabase's built-in mailer sends only a few emails an hour for the whole project, so
-- links sent are counted per network and per email across every server instance.
-- ip_key and email_key are keyed hashes (HMAC), never the address or email itself.
-- Rows are deleted after a day by the app.
create table if not exists signin_requests (
  id uuid primary key default gen_random_uuid(),
  ip_key text not null,
  email_key text not null,
  sent boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists signin_requests_ip_idx on signin_requests (ip_key, created_at);
create index if not exists signin_requests_email_idx on signin_requests (email_key, created_at);
create index if not exists signin_requests_created_idx on signin_requests (created_at);

-- Server only (service role); closed to the anon key like every other table (0006).
alter table signin_requests enable row level security;
