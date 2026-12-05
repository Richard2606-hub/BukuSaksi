-- 0006: close every table to the public anon key.
-- The server reads and writes only with the service role, which bypasses RLS; the anon
-- key is used for sign-in alone. Without RLS, anyone holding the anon key could read
-- customers' phone numbers and unused confirm tokens through the REST API.
-- RLS with no policies = no access for anon/authenticated (same as shop_members, 0003).
alter table shops enable row level security;
alter table customers enable row level security;
alter table bills enable row level security;
alter table entries enable row level security;
alter table book_imports enable row level security;
alter table usage_events enable row level security;
alter table confirm_tokens enable row level security;
alter table entry_flags enable row level security;
