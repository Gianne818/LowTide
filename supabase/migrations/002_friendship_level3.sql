-- Friendship Level 3: Moon Link (plus Scrying Watch-Along if prop owned) & Hug interaction
insert into public.friendship_catalog (id, parent_id, kind, level_num, label, description, cost_sunmotes, cost_starlight)
values
    ('friend_scry', 'friend_voice', 'level', 3, 'Level 3 · Moon Link', 'Link via the Moon so either player can lead the other.', 0, 10),
    ('emote_hug', 'friend_scry', 'interaction', null, 'Hug', 'Share a warm hug together.', 20, 0)
on conflict (id) do update set
    parent_id = excluded.parent_id,
    kind = excluded.kind,
    level_num = excluded.level_num,
    label = excluded.label,
    description = excluded.description,
    cost_sunmotes = excluded.cost_sunmotes,
    cost_starlight = excluded.cost_starlight;
