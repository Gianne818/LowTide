-- Async Friends Mail delivered to recipient's Inbox
create table if not exists public.player_mail (
    id uuid primary key default gen_random_uuid(),
    sender_id uuid not null references public.profiles(id) on delete cascade,
    recipient_id uuid not null references public.profiles(id) on delete cascade,
    subject text not null check (char_length(trim(subject)) between 1 and 80),
    body text not null check (char_length(trim(body)) between 1 and 500),
    is_read boolean not null default false,
    created_at timestamptz not null default now(),
    check (sender_id <> recipient_id)
);

create index if not exists player_mail_recipient_idx
    on public.player_mail (recipient_id, created_at desc);

alter table public.player_mail enable row level security;

create policy "Players can read their own received mail"
    on public.player_mail for select
    to authenticated
    using (auth.uid() = recipient_id);

create policy "Friends can send mail to each other"
    on public.player_mail for insert
    to authenticated
    with check (
        auth.uid() = sender_id
        and exists (
            select 1
            from public.friendship_unlocks fu
            where fu.user_a = least(auth.uid(), recipient_id)
              and fu.user_b = greatest(auth.uid(), recipient_id)
              and fu.node_id = 'friend_chat'
        )
    );

create policy "Recipients can mark their own mail read"
    on public.player_mail for update
    to authenticated
    using (auth.uid() = recipient_id)
    with check (auth.uid() = recipient_id);

create policy "Recipients can delete their own mail"
    on public.player_mail for delete
    to authenticated
    using (auth.uid() = recipient_id);

grant select, insert, update, delete on public.player_mail to authenticated;
