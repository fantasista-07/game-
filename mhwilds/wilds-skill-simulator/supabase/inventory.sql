create table public.wilds_inventory (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_key text not null,
  quantity smallint not null,
  primary key (owner_id, entry_key),
  check (
    (entry_key ~ '^jewel:[1-9][0-9]{0,5}$' and quantity between 0 and 99)
    or (entry_key ~ '^page:[1-9][0-9]{0,2}/[1-9][0-9]{0,2}$' and quantity = 1)
  )
);

alter table public.wilds_inventory enable row level security;
revoke all on public.wilds_inventory from anon, authenticated;
grant select, insert, update on public.wilds_inventory to authenticated;

create policy "Read own inventory" on public.wilds_inventory
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "Insert own inventory" on public.wilds_inventory
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Update own inventory" on public.wilds_inventory
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
