-- Pocket Console Minigame High Scores & Friends Leaderboards
-- Run in Supabase SQL Editor (or via `supabase db push`).

create table if not exists public.minigame_scores (
    user_id uuid not null references public.profiles(id) on delete cascade,
    game_id text not null check (char_length(trim(game_id)) between 1 and 40),
    high_score integer not null default 0 check (high_score >= 0 and high_score <= 10000000),
    best_distance integer not null default 0 check (best_distance >= 0 and best_distance <= 1000000),
    best_sunmotes integer not null default 0 check (best_sunmotes >= 0 and best_sunmotes <= 1000000),
    updated_at timestamptz not null default now(),
    primary key (user_id, game_id)
);

create index if not exists minigame_scores_game_score_idx
    on public.minigame_scores (game_id, high_score desc);

alter table public.minigame_scores enable row level security;

create policy "Players can read own and friends minigame scores"
    on public.minigame_scores for select
    to authenticated
    using (
        auth.uid() = user_id
        or exists (
            select 1
            from public.friendships f
            where (f.user_a = auth.uid() and f.user_b = minigame_scores.user_id)
               or (f.user_b = auth.uid() and f.user_a = minigame_scores.user_id)
        )
    );

create policy "Players can insert their own minigame scores"
    on public.minigame_scores for insert
    to authenticated
    with check (auth.uid() = user_id);

create policy "Players can update their own minigame scores"
    on public.minigame_scores for update
    to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

grant select, insert, update on public.minigame_scores to authenticated;

-- Atomic best-score upsert: never lowers an existing personal record.
create or replace function public.submit_minigame_score(
    p_game_id text,
    p_score integer,
    p_distance integer default 0,
    p_sunmotes integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_clean_game text := trim(coalesce(p_game_id, ''));
    v_score integer := greatest(0, least(10000000, coalesce(p_score, 0)));
    v_dist integer := greatest(0, least(1000000, coalesce(p_distance, 0)));
    v_motes integer := greatest(0, least(1000000, coalesce(p_sunmotes, 0)));
    v_prev_score integer;
    v_new_score integer;
    v_new_dist integer;
    v_new_motes integer;
    v_is_new_best boolean := false;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if char_length(v_clean_game) < 1 or char_length(v_clean_game) > 40 then
        raise exception 'Invalid game_id';
    end if;

    select high_score into v_prev_score
    from public.minigame_scores
    where user_id = v_uid and game_id = v_clean_game
    for update;

    if v_prev_score is null or v_score > v_prev_score then
        v_is_new_best := v_score > 0;
    end if;

    insert into public.minigame_scores (
        user_id, game_id, high_score, best_distance, best_sunmotes, updated_at
    )
    values (
        v_uid, v_clean_game, v_score, v_dist, v_motes, now()
    )
    on conflict (user_id, game_id) do update
        set high_score = greatest(public.minigame_scores.high_score, excluded.high_score),
            best_distance = case
                when excluded.high_score >= public.minigame_scores.high_score
                    then greatest(public.minigame_scores.best_distance, excluded.best_distance)
                else public.minigame_scores.best_distance
            end,
            best_sunmotes = case
                when excluded.high_score >= public.minigame_scores.high_score
                    then greatest(public.minigame_scores.best_sunmotes, excluded.best_sunmotes)
                else public.minigame_scores.best_sunmotes
            end,
            updated_at = case
                when excluded.high_score > public.minigame_scores.high_score
                    then now()
                else public.minigame_scores.updated_at
            end
    returning high_score, best_distance, best_sunmotes
    into v_new_score, v_new_dist, v_new_motes;

    return jsonb_build_object(
        'high_score', v_new_score,
        'best_distance', v_new_dist,
        'best_sunmotes', v_new_motes,
        'is_new_best', v_is_new_best
    );
end;
$$;

grant execute on function public.submit_minigame_score(text, integer, integer, integer) to authenticated;
