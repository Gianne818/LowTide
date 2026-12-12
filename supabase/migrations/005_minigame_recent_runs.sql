-- Revamp Pocket Console Minigame Scores to store both Best Score & Most Recent Run per game_id
-- Run in Supabase SQL Editor (or via `supabase db push`).

alter table public.minigame_scores
    add column if not exists recent_score integer not null default 0
        check (recent_score >= 0 and recent_score <= 10000000),
    add column if not exists recent_distance integer not null default 0
        check (recent_distance >= 0 and recent_distance <= 1000000),
    add column if not exists recent_sunmotes integer not null default 0
        check (recent_sunmotes >= 0 and recent_sunmotes <= 1000000),
    add column if not exists recent_played_at timestamptz;

-- Backfill existing rows so prior records also appear as recent runs
update public.minigame_scores
set recent_score = high_score,
    recent_distance = best_distance,
    recent_sunmotes = best_sunmotes,
    recent_played_at = updated_at
where recent_played_at is null and high_score > 0;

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
    v_recent_score integer;
    v_recent_dist integer;
    v_recent_motes integer;
    v_recent_at timestamptz;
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
        user_id,
        game_id,
        high_score,
        best_distance,
        best_sunmotes,
        recent_score,
        recent_distance,
        recent_sunmotes,
        recent_played_at,
        updated_at
    )
    values (
        v_uid,
        v_clean_game,
        v_score,
        v_dist,
        v_motes,
        v_score,
        v_dist,
        v_motes,
        now(),
        now()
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
            recent_score = excluded.recent_score,
            recent_distance = excluded.recent_distance,
            recent_sunmotes = excluded.recent_sunmotes,
            recent_played_at = now(),
            updated_at = case
                when excluded.high_score > public.minigame_scores.high_score
                    then now()
                else public.minigame_scores.updated_at
            end
    returning high_score, best_distance, best_sunmotes, recent_score, recent_distance, recent_sunmotes, recent_played_at
    into v_new_score, v_new_dist, v_new_motes, v_recent_score, v_recent_dist, v_recent_motes, v_recent_at;

    return jsonb_build_object(
        'high_score', v_new_score,
        'best_distance', v_new_dist,
        'best_sunmotes', v_new_motes,
        'recent_score', v_recent_score,
        'recent_distance', v_recent_dist,
        'recent_sunmotes', v_recent_motes,
        'recent_played_at', v_recent_at,
        'is_new_best', v_is_new_best
    );
end;
$$;

grant execute on function public.submit_minigame_score(text, integer, integer, integer) to authenticated;
