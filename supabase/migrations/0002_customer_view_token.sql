-- BUG 4: permanent, unguessable per-customer view link, separate from the
-- one-time confirm tokens. The view token never expires and identifies the
-- customer for balance/history/Semak; confirm tokens remain the only way
-- to confirm or dispute an entry.

alter table customers add column if not exists view_token text;

-- Backfill existing rows with an unguessable token.
update customers
set view_token = encode(extensions.gen_random_bytes(24), 'hex')
where view_token is null;

-- Every customer must have exactly one view token.
alter table customers
  alter column view_token set not null,
  add constraint customers_view_token_key unique (view_token);

-- New rows get one automatically.
create or replace function set_customer_view_token()
returns trigger as $$
begin
  if new.view_token is null or new.view_token = '' then
    new.view_token := encode(extensions.gen_random_bytes(24), 'hex');
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists customers_set_view_token on customers;
create trigger customers_set_view_token
  before insert on customers
  for each row execute function set_customer_view_token();
