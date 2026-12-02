-- LowTide Multiplayer, Profiles, Cloud Saves & Friendship Tree
-- Run in Supabase SQL Editor (or via `supabase db push`).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Player Profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    display_name text not null default 'Wanderer'
        check (char_length(trim(display_name)) between 1 and 24),
    friend_code text not null unique
        default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    cloak_color text not null default 'terracotta',
    hair_style text not null default 'twoBlockCurtain',
    wear_hat boolean not null default true,
    last_seen_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Profiles are readable by authenticated players"
    on public.profiles for select
    to authenticated
    using (true);

create policy "Players can insert their own profile"
    on public.profiles for insert
    to authenticated
    with check (auth.uid() = id);

create policy "Players can update their own profile"
    on public.profiles for update
    to authenticated
    using (auth.uid() = id)
    with check (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- 2. Cloud Saves & Resource Balances
-- ---------------------------------------------------------------------------
create table if not exists public.player_saves (
    user_id uuid primary key references auth.users(id) on delete cascade,
    sunmotes integer not null default 0 check (sunmotes >= 0),
    starlight integer not null default 0 check (starlight >= 0),
    save_data jsonb not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

alter table public.player_saves enable row level security;

create policy "Players can read their own save"
    on public.player_saves for select
    to authenticated
    using (auth.uid() = user_id);

create policy "Players can insert their own save"
    on public.player_saves for insert
    to authenticated
    with check (auth.uid() = user_id);

create policy "Players can update their own save"
    on public.player_saves for update
    to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

-- Auto-create profile & save row on new Supabase user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    insert into public.profiles (id, display_name)
    values (
        new.id,
        coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), 'Wanderer')
    )
    on conflict (id) do nothing;

    insert into public.player_saves (user_id)
    values (new.id)
    on conflict (user_id) do nothing;

    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. Extensible Friendship Tree Catalog
-- ---------------------------------------------------------------------------
create table if not exists public.friendship_catalog (
    id text primary key,
    parent_id text references public.friendship_catalog(id) on delete restrict,
    kind text not null check (kind in ('level', 'interaction')),
    level integer,
    label text not null,
    description text not null default '',
    cost_sunmotes integer not null default 0 check (cost_sunmotes >= 0),
    cost_starlight integer not null default 0 check (cost_starlight >= 0),
    sort_order integer not null default 0
);

alter table public.friendship_catalog enable row level security;

create policy "Friendship catalog is readable by authenticated players"
    on public.friendship_catalog for select
    to authenticated
    using (true);

insert into public.friendship_catalog
    (id, parent_id, kind, level, label, description, cost_sunmotes, cost_starlight, sort_order)
values
    ('friend_chat', null, 'level', 1, 'Level 1 · Befriend & Chat', 'Become friends and unlock text chat together.', 0, 3, 1),
    ('emote_fistbump', 'friend_chat', 'interaction', null, 'Fistbump', 'Optional Level 1 interaction: share a friendly fistbump.', 5, 0, 2),
    ('emote_high_five', 'friend_chat', 'interaction', null, 'High Five', 'Optional Level 1 interaction: celebrate with a high five.', 5, 0, 3),
    ('friend_voice', 'friend_chat', 'level', 2, 'Level 2 · Voice Chat', 'Unlock live voice chat while wandering together.', 0, 5, 4)
on conflict (id) do update set
    parent_id = excluded.parent_id,
    kind = excluded.kind,
    level = excluded.level,
    label = excluded.label,
    description = excluded.description,
    cost_sunmotes = excluded.cost_sunmotes,
    cost_starlight = excluded.cost_starlight,
    sort_order = excluded.sort_order;

-- ---------------------------------------------------------------------------
-- 4. Symmetric Friendships & Tree Unlocks (canonical pair: user_a < user_b)
-- ---------------------------------------------------------------------------
create table if not exists public.friendships (
    user_a uuid not null references public.profiles(id) on delete cascade,
    user_b uuid not null references public.profiles(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (user_a, user_b),
    check (user_a < user_b)
);

create index if not exists friendships_user_b_idx on public.friendships (user_b);

alter table public.friendships enable row level security;

create policy "Players can view their own friendships"
    on public.friendships for select
    to authenticated
    using (auth.uid() = user_a or auth.uid() = user_b);

create table if not exists public.friendship_unlocks (
    user_a uuid not null,
    user_b uuid not null,
    node_id text not null references public.friendship_catalog(id) on delete restrict,
    unlocked_by uuid not null references public.profiles(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (user_a, user_b, node_id),
    foreign key (user_a, user_b) references public.friendships(user_a, user_b) on delete cascade,
    check (user_a < user_b)
);

create index if not exists friendship_unlocks_pair_idx
    on public.friendship_unlocks (user_a, user_b);

alter table public.friendship_unlocks enable row level security;

create policy "Players can view unlocks for their own friendships"
    on public.friendship_unlocks for select
    to authenticated
    using (auth.uid() = user_a or auth.uid() = user_b);

-- ---------------------------------------------------------------------------
-- 5. Atomic RPC: Unlock a Friendship Tree Node
-- ---------------------------------------------------------------------------
create or replace function public.unlock_friendship_node(
    p_target_user_id uuid,
    p_node_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_a uuid;
    v_b uuid;
    v_node public.friendship_catalog%rowtype;
    v_save public.player_saves%rowtype;
    v_unlocked text[];
begin
    if v_uid is null then
        raise exception 'Authentication required';
    end if;
    if p_target_user_id is null or p_target_user_id = v_uid then
        raise exception 'Invalid target player';
    end if;

    v_a := least(v_uid, p_target_user_id);
    v_b := greatest(v_uid, p_target_user_id);

    select * into v_node
    from public.friendship_catalog
    where id = p_node_id;

    if not found then
        raise exception 'Unknown friendship node: %', p_node_id;
    end if;

    if exists (
        select 1 from public.friendship_unlocks
        where user_a = v_a and user_b = v_b and node_id = p_node_id
    ) then
        raise exception 'Friendship node already unlocked';
    end if;

    if v_node.parent_id is not null and not exists (
        select 1 from public.friendship_unlocks
        where user_a = v_a and user_b = v_b and node_id = v_node.parent_id
    ) then
        raise exception 'Prerequisite % must be unlocked first', v_node.parent_id;
    end if;

    insert into public.player_saves (user_id)
    values (v_uid)
    on conflict (user_id) do nothing;

    select * into v_save
    from public.player_saves
    where user_id = v_uid
    for update;

    if v_save.sunmotes < v_node.cost_sunmotes or v_save.starlight < v_node.cost_starlight then
        raise exception 'Insufficient resources';
    end if;

    update public.player_saves
    set sunmotes = sunmotes - v_node.cost_sunmotes,
        starlight = starlight - v_node.cost_starlight,
        updated_at = now()
    where user_id = v_uid
    returning * into v_save;

    insert into public.friendships (user_a, user_b)
    values (v_a, v_b)
    on conflict (user_a, user_b) do nothing;

    insert into public.friendship_unlocks (user_a, user_b, node_id, unlocked_by)
    values (v_a, v_b, p_node_id, v_uid);

    select array_agg(node_id order by created_at)
    into v_unlocked
    from public.friendship_unlocks
    where user_a = v_a and user_b = v_b;

    return jsonb_build_object(
        'sunmotes', v_save.sunmotes,
        'starlight', v_save.starlight,
        'unlocked_nodes', coalesce(v_unlocked, array[]::text[])
    );
end;
$$;

revoke all on function public.unlock_friendship_node(uuid, text) from public;
grant execute on function public.unlock_friendship_node(uuid, text) to authenticated;

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles, public.player_saves to authenticated;
grant select on public.friendship_catalog, public.friendships, public.friendship_unlocks to authenticated;
