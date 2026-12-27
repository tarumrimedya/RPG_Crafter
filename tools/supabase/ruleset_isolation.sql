-- Multi-Ruleset Isolation & Immutability Migration (Sprint M2)
--
-- Run once in Supabase SQL Editor -> New query -> Paste -> Run.
-- Safe and idempotent to run repeatedly: uses IF NOT EXISTS / duplicate_object guards /
-- OR REPLACE triggers, and never deletes or overwrites existing rows.
--
-- Enforces:
--   1. Canonical `ruleset` column ('dnd35' | 'pf1' | 'pf2') on campaigns, characters,
--      campaign_packs, and user_rule_packs.
--   2. Immutability of `ruleset` after creation on campaigns, characters, user_rule_packs.
--   3. Cross-ruleset isolation:
--        - characters.campaign_id MUST point to a campaign with the same ruleset.
--        - characters.full_data->>'ruleset' (or legacy 'rulesetId', when present) MUST match characters.ruleset.
--        - campaign_packs.ruleset MUST match the parent campaign's ruleset.
--        - user_rule_packs shared_campaign_ids MUST all match the pack's ruleset.
--        - urp_can_read_pack checks campaign.ruleset = pack.ruleset when sharing by campaign.

-- 1. Add `ruleset` column to core tables (safe default 'dnd35' for existing rows)
alter table if exists public.campaigns
  add column if not exists ruleset text not null default 'dnd35';

alter table if exists public.characters
  add column if not exists ruleset text not null default 'dnd35';

alter table if exists public.campaign_packs
  add column if not exists ruleset text not null default 'dnd35';

alter table if exists public.user_rule_packs
  add column if not exists ruleset text not null default 'dnd35';

-- 2. Normalize any pre-existing empty/mixed-case ruleset values before CHECK constraints, then add CHECK constraints
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'campaigns') then
    update public.campaigns
      set ruleset = coalesce(nullif(lower(trim(ruleset)), ''), 'dnd35')
      where ruleset is null or ruleset <> coalesce(nullif(lower(trim(ruleset)), ''), 'dnd35');
    alter table public.campaigns
      add constraint campaigns_ruleset_check check (ruleset in ('dnd35', 'pf1', 'pf2'));
  end if;
exception when duplicate_object then null;
end $$;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'characters') then
    update public.characters
      set ruleset = coalesce(nullif(lower(trim(ruleset)), ''), 'dnd35')
      where ruleset is null or ruleset <> coalesce(nullif(lower(trim(ruleset)), ''), 'dnd35');
    alter table public.characters
      add constraint characters_ruleset_check check (ruleset in ('dnd35', 'pf1', 'pf2'));
  end if;
exception when duplicate_object then null;
end $$;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'campaign_packs') then
    update public.campaign_packs
      set ruleset = coalesce(nullif(lower(trim(ruleset)), ''), 'dnd35')
      where ruleset is null or ruleset <> coalesce(nullif(lower(trim(ruleset)), ''), 'dnd35');
    alter table public.campaign_packs
      add constraint campaign_packs_ruleset_check check (ruleset in ('dnd35', 'pf1', 'pf2'));
  end if;
exception when duplicate_object then null;
end $$;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'user_rule_packs') then
    update public.user_rule_packs
      set ruleset = coalesce(nullif(lower(trim(ruleset)), ''), 'dnd35')
      where ruleset is null or ruleset <> coalesce(nullif(lower(trim(ruleset)), ''), 'dnd35');
    alter table public.user_rule_packs
      add constraint user_rule_packs_ruleset_check check (ruleset in ('dnd35', 'pf1', 'pf2'));
  end if;
exception when duplicate_object then null;
end $$;

-- 3. Helpful lookup indexes
create index if not exists campaigns_ruleset_idx on public.campaigns (ruleset);
create index if not exists characters_ruleset_idx on public.characters (ruleset);

-- 4. Immutability & Cross-Ruleset Triggers
create or replace function public.rs_campaigns_immutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.ruleset := coalesce(nullif(lower(trim(coalesce(new.ruleset, ''))), ''), 'dnd35');
  elsif old.ruleset is distinct from new.ruleset then
    raise exception 'Campaign ruleset is immutable after creation (% -> %).', old.ruleset, new.ruleset;
  end if;
  return new;
end;
$$;

drop trigger if exists campaigns_ruleset_immutable on public.campaigns;
create trigger campaigns_ruleset_immutable
  before insert or update on public.campaigns
  for each row execute function public.rs_campaigns_immutable();

create or replace function public.rs_characters_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  fd_ruleset text;
  camp_ruleset text;
begin
  if tg_op = 'INSERT' then
    new.ruleset := coalesce(nullif(lower(trim(coalesce(new.ruleset, ''))), ''), 'dnd35');
  elsif old.ruleset is distinct from new.ruleset then
    raise exception 'Character ruleset is immutable after creation (% -> %).', old.ruleset, new.ruleset;
  end if;

  if new.full_data is not null and jsonb_typeof(new.full_data) = 'object' then
    fd_ruleset := coalesce(
      nullif(lower(trim(coalesce(new.full_data->>'ruleset', ''))), ''),
      nullif(lower(trim(coalesce(new.full_data->>'rulesetId', ''))), '')
    );
    if fd_ruleset is not null and fd_ruleset <> new.ruleset then
      raise exception 'Character full_data.ruleset (%) does not match characters.ruleset (%).', fd_ruleset, new.ruleset;
    end if;
  end if;

  if new.campaign_id is not null then
    select c.ruleset into camp_ruleset
    from public.campaigns c
    where c.id = new.campaign_id;

    if camp_ruleset is null then
      raise exception 'Target campaign (%) not found for character.', new.campaign_id;
    end if;
    if camp_ruleset <> new.ruleset then
      raise exception 'Character ruleset (%) does not match target campaign ruleset (%).', new.ruleset, camp_ruleset;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists characters_ruleset_guard on public.characters;
create trigger characters_ruleset_guard
  before insert or update on public.characters
  for each row execute function public.rs_characters_guard();

-- Campaign DB packs guard (only installed if table exists)
create or replace function public.rs_campaign_packs_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  camp_ruleset text;
begin
  new.ruleset := coalesce(nullif(lower(trim(coalesce(new.ruleset, ''))), ''), 'dnd35');
  select c.ruleset into camp_ruleset
  from public.campaigns c
  where c.id = new.campaign_id;

  if camp_ruleset is null then
    raise exception 'Target campaign (%) not found for campaign pack.', new.campaign_id;
  end if;
  if camp_ruleset <> new.ruleset then
    raise exception 'Campaign pack ruleset (%) does not match campaign ruleset (%).', new.ruleset, camp_ruleset;
  end if;
  return new;
end;
$$;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'campaign_packs') then
    execute 'drop trigger if exists campaign_packs_ruleset_guard on public.campaign_packs';
    execute 'create trigger campaign_packs_ruleset_guard before insert or update on public.campaign_packs for each row execute function public.rs_campaign_packs_guard()';
  end if;
end;
$$;

-- User rule packs guard + 4-arg RLS helper (all guarded inside user_rule_packs table check so script never crashes if user_rule_packs.sql wasn't run first)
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

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'user_rule_packs') then
    execute $fn$
      create or replace function public.urp_user_in_campaign(u_id uuid, c_id uuid)
      returns boolean
      language sql
      stable
      security definer
      set search_path = public
      as $body$
        select
          exists (select 1 from public.campaigns c where c.id = c_id and c.dm_user_id = u_id)
          or exists (select 1 from public.campaign_members m where m.campaign_id = c_id and m.user_id = u_id);
      $body$;
    $fn$;

    execute $fn2$
      create or replace function public.urp_can_read_pack(owner_uid uuid, mode text, cids uuid[], pack_ruleset text)
      returns boolean
      language sql
      stable
      security definer
      set search_path = public
      as $body2$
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
      $body2$;
    $fn2$;

    execute 'revoke all on function public.urp_user_in_campaign(uuid, uuid) from public';
    execute 'grant execute on function public.urp_user_in_campaign(uuid, uuid) to authenticated';
    execute 'revoke all on function public.urp_can_read_pack(uuid, text, uuid[], text) from public';
    execute 'grant execute on function public.urp_can_read_pack(uuid, text, uuid[], text) to authenticated';

    execute 'drop trigger if exists user_rule_packs_ruleset_guard on public.user_rule_packs';
    execute 'create trigger user_rule_packs_ruleset_guard before insert or update on public.user_rule_packs for each row execute function public.rs_user_rule_packs_guard()';

    execute 'drop policy if exists user_rule_packs_select on public.user_rule_packs';
    execute 'create policy user_rule_packs_select on public.user_rule_packs for select to authenticated using (public.urp_can_read_pack(owner_user_id, share_mode, shared_campaign_ids, ruleset))';

    execute 'drop policy if exists urp_storage_select on storage.objects';
    execute 'create policy urp_storage_select on storage.objects for select to authenticated using (bucket_id = ''rule-packs'' and ((storage.foldername(name))[1] = auth.uid()::text or exists (select 1 from public.user_rule_packs p where p.storage_path = name and public.urp_can_read_pack(p.owner_user_id, p.share_mode, p.shared_campaign_ids, p.ruleset))))';

    execute 'drop function if exists public.urp_can_read_pack(uuid, text, uuid[])';
  end if;
end;
$$;
