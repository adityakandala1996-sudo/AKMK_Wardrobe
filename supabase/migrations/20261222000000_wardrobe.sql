-- Only emails listed in public.members may read or change anything.
create table public.members (email text primary key);
alter table public.members enable row level security;

create function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where lower(m.email) = lower(auth.jwt() ->> 'email'));
$$;

create policy "members see list" on public.members for select to authenticated using (public.is_member());

create table public.items (
  id uuid primary key default gen_random_uuid(),
  owner text not null check (owner in ('him', 'her')),
  cat text not null check (char_length(cat) between 1 and 40),
  name text not null check (char_length(name) between 1 and 60),
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  photo text check (char_length(photo) <= 200),
  occasions text[] not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.items enable row level security;
create policy "members manage items" on public.items for all to authenticated
  using (public.is_member()) with check (public.is_member());

alter publication supabase_realtime add table public.items;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clothes', 'clothes', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']);

create policy "members read photos" on storage.objects for select to authenticated
  using (bucket_id = 'clothes' and public.is_member());
create policy "members add photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'clothes' and public.is_member());
create policy "members delete photos" on storage.objects for delete to authenticated
  using (bucket_id = 'clothes' and public.is_member());
