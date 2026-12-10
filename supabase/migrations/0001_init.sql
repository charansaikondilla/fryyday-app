-- Fryyday initial schema. Safe to run once on a fresh Supabase project.
-- Every table has row-level security (RLS) enabled.

create extension if not exists pgcrypto;

-- ───────── Tables ─────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 60),
  photo_url text,
  bio text check (char_length(bio) <= 500),
  city text, area text,
  interests text[] not null default '{}',
  discoverable boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null, area text, city text not null,
  lat double precision, lng double precision
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 100),
  activity text not null,
  about text check (char_length(about) <= 1000),
  venue_id uuid references public.venues(id),
  city text not null,
  starts_at timestamptz not null,
  duration_min int not null default 120 check (duration_min between 15 and 1440),
  capacity int not null check (capacity between 2 and 50),
  audience text not null default 'everyone',
  status text not null default 'upcoming' check (status in ('upcoming','past','cancelled')),
  cancel_reason text,
  cover_url text,
  ups int not null default 0,
  downs int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index plans_discover_idx on public.plans (city, status, starts_at);
create index plans_host_idx on public.plans (host_id);

create table public.plan_members (
  plan_id uuid references public.plans(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('host','member')),
  joined_at timestamptz not null default now(),
  checked_in_at timestamptz,
  primary key (plan_id, user_id)
);
create index plan_members_user_idx on public.plan_members (user_id);

create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text check (char_length(message) <= 300),
  status text not null default 'pending' check (status in ('pending','accepted','declined','waitlist')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (plan_id, user_id)
);

create table public.plan_votes (
  plan_id uuid references public.plans(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_plan_id uuid not null references public.plans(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'text' check (kind in ('text','system')),
  text text not null check (char_length(text) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index messages_chat_idx on public.messages (chat_plan_id, created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  plan_id uuid references public.plans(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.friendships (
  user_a uuid references public.profiles(id) on delete cascade,
  user_b uuid references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a <> user_b)
);

create table public.blocks (
  blocker_id uuid references public.profiles(id) on delete cascade,
  blocked_id uuid references public.profiles(id) on delete cascade,
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_user_id uuid references public.profiles(id) on delete set null,
  plan_id uuid references public.plans(id) on delete set null,
  reason text not null, details text,
  created_at timestamptz not null default now()
);

create table public.reviews (
  plan_id uuid references public.plans(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  went_well text[] not null default '{}',
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);

create table public.saved_plans (
  user_id uuid references public.profiles(id) on delete cascade,
  plan_id uuid references public.plans(id) on delete cascade,
  primary key (user_id, plan_id)
);

create table public.push_subscriptions (
  user_id uuid references public.profiles(id) on delete cascade,
  endpoint text not null,
  keys jsonb not null,
  primary key (user_id, endpoint)
);

-- ───────── Helper functions (security definer avoids RLS recursion) ─────────
create or replace function public.is_plan_member(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from plan_members where plan_id = p and user_id = auth.uid());
$$;

create or replace function public.is_plan_host(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from plans where id = p and host_id = auth.uid());
$$;

-- ───────── Triggers ─────────
-- new auth user -> profile row
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name) values (new.id, coalesce(new.raw_user_meta_data->>'name', ''))
  on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- new plan -> host becomes a member
create or replace function public.add_host_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into plan_members (plan_id, user_id, role) values (new.id, new.host_id, 'host')
  on conflict do nothing;
  return new;
end $$;
create trigger on_plan_created after insert on public.plans
  for each row execute function public.add_host_member();

-- keep ups/downs counters in sync with plan_votes
create or replace function public.sync_vote_counts() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid := coalesce(new.plan_id, old.plan_id);
begin
  update plans set
    ups   = (select count(*) from plan_votes where plan_id = pid and value = 1),
    downs = (select count(*) from plan_votes where plan_id = pid and value = -1)
  where id = pid;
  return null;
end $$;
create trigger on_vote_change after insert or update or delete on public.plan_votes
  for each row execute function public.sync_vote_counts();

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger plans_touch before update on public.plans
  for each row execute function public.touch_updated_at();

-- ───────── Host decides a join request (one atomic transaction) ─────────
create or replace function public.decide_join_request(req uuid, decision text)
returns void language plpgsql security definer set search_path = public as $$
declare r join_requests; p plans; member_count int;
begin
  if decision not in ('accepted','declined') then raise exception 'invalid decision'; end if;
  select * into r from join_requests where id = req for update;
  if not found then raise exception 'request not found'; end if;
  select * into p from plans where id = r.plan_id for update;
  if p.host_id <> auth.uid() then raise exception 'only the host can decide'; end if;
  if r.status not in ('pending','waitlist') then return; end if;  -- idempotent

  if decision = 'accepted' then
    select count(*) into member_count from plan_members where plan_id = p.id;
    if member_count >= p.capacity then raise exception 'plan is full'; end if;
    insert into plan_members (plan_id, user_id) values (p.id, r.user_id) on conflict do nothing;
  end if;

  update join_requests set status = decision, decided_at = now() where id = req;
  insert into notifications (user_id, type, plan_id, actor_id)
    values (r.user_id, 'request_' || decision, p.id, auth.uid());
end $$;

-- ───────── Row-level security ─────────
alter table public.profiles enable row level security;
alter table public.venues enable row level security;
alter table public.plans enable row level security;
alter table public.plan_members enable row level security;
alter table public.join_requests enable row level security;
alter table public.plan_votes enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.reviews enable row level security;
alter table public.saved_plans enable row level security;
alter table public.push_subscriptions enable row level security;

-- profiles: signed-in users can read discoverable profiles (and their own); edit only own
create policy profiles_read on public.profiles for select to authenticated
  using (discoverable or id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy venues_read on public.venues for select to authenticated using (true);

-- plans
create policy plans_read on public.plans for select to authenticated using (true);
create policy plans_insert on public.plans for insert to authenticated with check (host_id = auth.uid());
create policy plans_update on public.plans for update to authenticated
  using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy plans_delete on public.plans for delete to authenticated using (host_id = auth.uid());

-- members: visible to signed-in users; changes only via host/definer functions, or leaving yourself
create policy members_read on public.plan_members for select to authenticated using (true);
create policy members_leave on public.plan_members for delete to authenticated
  using (user_id = auth.uid() and role <> 'host');

-- join requests: requester and host can read; requester creates for self; host decides via function
create policy requests_read on public.join_requests for select to authenticated
  using (user_id = auth.uid() or public.is_plan_host(plan_id));
create policy requests_insert on public.join_requests for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and not public.is_plan_host(plan_id));
create policy requests_withdraw on public.join_requests for delete to authenticated
  using (user_id = auth.uid() and status in ('pending','waitlist'));

-- votes: one per person; hosts cannot vote on their own plan
create policy votes_read on public.plan_votes for select to authenticated using (true);
create policy votes_write on public.plan_votes for insert to authenticated
  with check (user_id = auth.uid() and not public.is_plan_host(plan_id));
create policy votes_update on public.plan_votes for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and not public.is_plan_host(plan_id));
create policy votes_delete on public.plan_votes for delete to authenticated using (user_id = auth.uid());

-- chat: only members read and post
create policy messages_read on public.messages for select to authenticated
  using (public.is_plan_member(chat_plan_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and kind = 'text' and public.is_plan_member(chat_plan_id));

-- notifications: own only (inserts happen in security-definer functions / Edge Functions)
create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- friendships / blocks
create policy friends_read on public.friendships for select to authenticated
  using (user_a = auth.uid() or user_b = auth.uid());
create policy friends_insert on public.friendships for insert to authenticated
  with check (user_a = auth.uid() and status = 'pending');
create policy friends_delete on public.friendships for delete to authenticated
  using (user_a = auth.uid() or user_b = auth.uid());
create policy blocks_all on public.blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- reports: write-only for users
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());

-- reviews: only members of that plan, for themselves
create policy reviews_read on public.reviews for select to authenticated using (true);
create policy reviews_insert on public.reviews for insert to authenticated
  with check (user_id = auth.uid() and public.is_plan_member(plan_id));

create policy saved_all on public.saved_plans for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_all on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Block direct RPC use of the decision function by anonymous visitors
revoke execute on function public.decide_join_request(uuid, text) from public, anon;
grant execute on function public.decide_join_request(uuid, text) to authenticated;

-- Realtime for chat, notifications and live vote counts
alter publication supabase_realtime add table public.messages, public.notifications, public.plans;
