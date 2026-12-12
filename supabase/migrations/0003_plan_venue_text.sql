-- The app lets a host type any venue, so plans keep the venue name and area as text.
-- (venues stays as an optional curated list.) Safe to run more than once.
alter table public.plans add column if not exists venue_name text check (char_length(venue_name) <= 120);
alter table public.plans add column if not exists area text check (char_length(area) <= 80);
