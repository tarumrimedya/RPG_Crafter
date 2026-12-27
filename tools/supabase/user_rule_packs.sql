-- Private & Campaign-Shared Cloud Rule Packs (authorized allowlist + gzipped Storage bucket)
--
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste this file -> Run.
-- Safe to run again: every statement uses IF NOT EXISTS / OR REPLACE / DROP POLICY IF EXISTS /
-- duplicate_object guards and never drops existing cloud_pack_allowlist or user_rule_packs rows.
--
-- Architecture:
--   1. public.cloud_pack_allowlist : Only allowlisted user_ids may upload cloud packs to Supabase Storage.
--      All other signed-in users store custom rule packs locally in browser IndexedDB (0 MB server cost)
--      and rely on character `srd-snapshot`s for cross-device character portability.
--   2. public.user_rule_packs      : Owner-scoped pack metadata + sharing settings:
--        - share_mode = 'private'   : visible only to owner across all their devices.
--        - share_mode = 'campaigns' : visible to owner + DM/members of listed `shared_campaign_ids`
--          (provided owner is also in each listed campaign).
--   3. storage bucket `rule-packs` : Private bucket storing `<owner_user_id>/<pack_id>.json.gz` (max 50 MB).

alter table if exists public.campaigns
  add column if not exists ruleset text not null default 'dnd35';

create table if not exists public.cloud_pack_allowlist (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  max_bytes  bigint not null default 52428800 check (max_bytes > 0 and max_bytes <= 52428800),
  note       text not null default '',
  created_at timestamptz not null default now()
);

alter table public.cloud_pack_allowlist enable row level security;

drop policy if exists cloud_pack_allowlist_select_own on public.cloud_pack_allowlist;
create policy cloud_pack_allowlist_select_own on public.cloud_pack_allowlist
  for select to authenticated
  using (user_id = auth.uid());

grant select on public.cloud_pack_allowlist to authenticated;

create table if not exists public.user_rule_packs (
  id                  uuid primary key default gen_random_uuid(),
  owner_user_id       uuid not null references auth.users(id) on delete cascade default auth.uid(),
  pack_id             text not null,
  name                text not null default '',
  version             integer not null default 1 check (version >= 1),
  ruleset             text not null default 'dnd35' check (ruleset in ('dnd35', 'pf1', 'pf2')),
  license             text not null default 'Private',
  entry_count         integer not null default 0 check (entry_count >= 0),
  book_counts         jsonb not null default '{}'::jsonb,
  content_hash        text not null default '',
  storage_path        text not null,
  byte_size           bigint not null default 0 check (byte_size >= 0 and byte_size <= 52428800),
  share_mode          text not null default 'private' check (share_mode in ('private', 'campaigns')),
  shared_campaign_ids uuid[] not null default '{}'::uuid[],
  updated_at          timestamptz not null default now(),
  unique (owner_user_id, pack_id)
);

-- Idempotent hardening constraints for both fresh installs and re-runs
do $$
begin
  alter table public.user_rule_packs
    add constraint user_rule_packs_pack_id_fmt check (pack_id ~ '^[a-z0-9][a-z0-9-]{0,127}$');
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.user_rule_packs
    add constraint user_rule_packs_name_len check (char_length(name) <= 200);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.user_rule_packs
    add constraint user_rule_packs_ruleset_len check (char_length(ruleset) <= 32);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.user_rule_packs
    add constraint user_rule_packs_license_len check (char_length(license) <= 64);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.user_rule_packs
    add constraint user_rule_packs_hash_len check (char_length(content_hash) <= 128);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.user_rule_packs
    add constraint user_rule_packs_book_counts_size check (pg_column_size(book_counts) < 65536);
exception when duplicate_object then null;
end $$;

create index if not exists user_rule_packs_owner_idx on public.user_rule_packs (owner_user_id);
create index if not exists user_rule_packs_storage_path_idx on public.user_rule_packs (storage_path);
create index if not exists user_rule_packs_campaigns_gin_idx on public.user_rule_packs using gin (shared_campaign_ids);

create or replace function public.urp_is_cloud_pack_allowed(u_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.cloud_pack_allowlist a where a.user_id = u_id
  );
$$;

create or replace function public.urp_user_in_campaign(u_id uuid, c_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (select 1 from public.campaigns c where c.id = c_id and c.dm_user_id = u_id)
    or exists (select 1 from public.campaign_members m where m.campaign_id = c_id and m.user_id = u_id);
$$;

create or replace function public.urp_can_read_pack(owner_uid uuid, mode text, cids uuid[], pack_ruleset text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    owner_uid = auth.uid()
    or (
      mode = 'campaigns'
      and coalesce(array_length(cids, 1), 0) > 0
      and exists (
        select 1
        from unnest(cids) as cid
        join public.campaigns c on c.id = cid
        where c.ruleset = coalesce(nullif(lower(trim(pack_ruleset)), ''), 'dnd35')
          and public.urp_user_in_campaign(owner_uid, cid)
          and public.urp_user_in_campaign(auth.uid(), cid)
      )
    );
$$;

revoke all on function public.urp_is_cloud_pack_allowed(uuid) from public;
revoke all on function public.urp_user_in_campaign(uuid, uuid) from public;
revoke all on function public.urp_can_read_pack(uuid, text, uuid[], text) from public;
grant execute on function public.urp_is_cloud_pack_allowed(uuid) to authenticated;
grant execute on function public.urp_user_in_campaign(uuid, uuid) to authenticated;
grant execute on function public.urp_can_read_pack(uuid, text, uuid[], text) to authenticated;

alter table public.user_rule_packs enable row level security;

drop policy if exists user_rule_packs_select on public.user_rule_packs;
create policy user_rule_packs_select on public.user_rule_packs
  for select to authenticated
  using (public.urp_can_read_pack(owner_user_id, share_mode, shared_campaign_ids, ruleset));

drop policy if exists user_rule_packs_insert on public.user_rule_packs;
create policy user_rule_packs_insert on public.user_rule_packs
  for insert to authenticated
  with check (
    owner_user_id = auth.uid()
    and public.urp_is_cloud_pack_allowed(auth.uid())
    and pack_id ~ '^[a-z0-9][a-z0-9-]{0,127}$'
    and storage_path = (auth.uid()::text || '/' || pack_id || '.json.gz')
  );

drop policy if exists user_rule_packs_update on public.user_rule_packs;
create policy user_rule_packs_update on public.user_rule_packs
  for update to authenticated
  using (owner_user_id = auth.uid() and public.urp_is_cloud_pack_allowed(auth.uid()))
  with check (
    owner_user_id = auth.uid()
    and public.urp_is_cloud_pack_allowed(auth.uid())
    and pack_id ~ '^[a-z0-9][a-z0-9-]{0,127}$'
    and storage_path = (auth.uid()::text || '/' || pack_id || '.json.gz')
  );

drop policy if exists user_rule_packs_delete on public.user_rule_packs;
create policy user_rule_packs_delete on public.user_rule_packs
  for delete to authenticated
  using (owner_user_id = auth.uid());

grant select, insert, update, delete on public.user_rule_packs to authenticated;

create or replace function public.urp_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_rule_packs_touch on public.user_rule_packs;
create trigger user_rule_packs_touch
  before insert or update on public.user_rule_packs
  for each row execute function public.urp_touch_updated_at();

create or replace function public.urp_enforce_pack_quota()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  allowed_max bigint;
  other_total bigint;
begin
  select a.max_bytes into allowed_max
  from public.cloud_pack_allowlist a
  where a.user_id = new.owner_user_id;

  if allowed_max is null then
    raise exception 'Cloud pack upload is restricted to allowlisted accounts.';
  end if;

  if new.byte_size > allowed_max then
    raise exception 'Pack size (% bytes) exceeds allowlist limit (% bytes).', new.byte_size, allowed_max;
  end if;

  select coalesce(sum(p.byte_size), 0) into other_total
  from public.user_rule_packs p
  where p.owner_user_id = new.owner_user_id
    and p.pack_id <> new.pack_id;

  if (other_total + new.byte_size) > allowed_max then
    raise exception 'Total cloud rule pack storage (% bytes) exceeds allowlist quota (% bytes).', (other_total + new.byte_size), allowed_max;
  end if;

  return new;
end;
$$;

drop trigger if exists user_rule_packs_quota on public.user_rule_packs;
create trigger user_rule_packs_quota
  before insert or update on public.user_rule_packs
  for each row execute function public.urp_enforce_pack_quota();

create or replace function public.rs_user_rule_packs_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  bad_cid uuid;
begin
  if tg_op = 'INSERT' then
    new.ruleset := coalesce(nullif(lower(trim(coalesce(new.ruleset, ''))), ''), 'dnd35');
  elsif old.ruleset is distinct from new.ruleset then
    raise exception 'Rule pack ruleset is immutable (% -> %).', old.ruleset, new.ruleset;
  end if;

  if new.share_mode = 'campaigns' and coalesce(array_length(new.shared_campaign_ids, 1), 0) > 0 then
    select cid into bad_cid
    from unnest(new.shared_campaign_ids) as cid
    where not exists (
      select 1 from public.campaigns c where c.id = cid and c.ruleset = new.ruleset
    )
    limit 1;

    if bad_cid is not null then
      raise exception 'Rule pack (%) cannot be shared with mismatched-ruleset or unknown campaign (%).', new.ruleset, bad_cid;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists user_rule_packs_ruleset_guard on public.user_rule_packs;
create trigger user_rule_packs_ruleset_guard
  before insert or update on public.user_rule_packs
  for each row execute function public.rs_user_rule_packs_guard();

-- Private Storage bucket (`rule-packs`) + RLS policies
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rule-packs', 'rule-packs', false, 52428800, array['application/gzip', 'application/octet-stream', 'application/json'])
on conflict (id) do update
  set public = false,
      file_size_limit = 52428800,
      allowed_mime_types = array['application/gzip', 'application/octet-stream', 'application/json'];

drop policy if exists urp_storage_select on storage.objects;
create policy urp_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'rule-packs'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1
        from public.user_rule_packs p
        where p.storage_path = name
          and public.urp_can_read_pack(p.owner_user_id, p.share_mode, p.shared_campaign_ids, p.ruleset)
      )
    )
  );

drop policy if exists urp_storage_insert on storage.objects;
create policy urp_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'rule-packs'
    and array_length(storage.foldername(name), 1) = 1
    and name ~ ('^' || auth.uid()::text || '/[a-z0-9][a-z0-9-]{0,127}\.json\.gz$')
    and public.urp_is_cloud_pack_allowed(auth.uid())
    and coalesce((metadata->>'size')::bigint, 0) <= coalesce((select max_bytes from public.cloud_pack_allowlist where user_id = auth.uid()), 0)
  );

drop policy if exists urp_storage_update on storage.objects;
create policy urp_storage_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'rule-packs'
    and array_length(storage.foldername(name), 1) = 1
    and name ~ ('^' || auth.uid()::text || '/[a-z0-9][a-z0-9-]{0,127}\.json\.gz$')
    and public.urp_is_cloud_pack_allowed(auth.uid())
  )
  with check (
    bucket_id = 'rule-packs'
    and array_length(storage.foldername(name), 1) = 1
    and name ~ ('^' || auth.uid()::text || '/[a-z0-9][a-z0-9-]{0,127}\.json\.gz$')
    and public.urp_is_cloud_pack_allowed(auth.uid())
    and coalesce((metadata->>'size')::bigint, 0) <= coalesce((select max_bytes from public.cloud_pack_allowlist where user_id = auth.uid()), 0)
  );

drop policy if exists urp_storage_delete on storage.objects;
create policy urp_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'rule-packs'
    and array_length(storage.foldername(name), 1) = 1
    and name ~ ('^' || auth.uid()::text || '/[a-z0-9][a-z0-9-]{0,127}\.json\.gz$')
  );

-- Drop legacy 3-arg SECURITY DEFINER overload after policies above moved to the 4-arg function
drop function if exists public.urp_can_read_pack(uuid, text, uuid[]);

-- Allowlist your account (replace email and run once):
-- insert into public.cloud_pack_allowlist (user_id, note)
-- select id, 'Owner' from auth.users where email = 'YOUR_EMAIL@example.com'
-- on conflict (user_id) do nothing;
