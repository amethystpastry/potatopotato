-- Amethyst Pastry & Cakes: store back office (Supabase / Postgres)
-- Run once in Supabase > SQL Editor > New query. Safe to run again.
--
-- Who can do what:
--   Website visitors : nothing directly. The site's server saves orders and reads products with the secret key.
--   The owner / staff: sign in at /store. The server checks the login is listed in public.admins
--                      before showing or changing anything.
--
-- After running this, add the owner's login (Authentication > Users > Add user, tick "Auto Confirm User"),
-- then run, with the owner's email in place of the example:
--   insert into public.admins (user_id) select id from auth.users where email = 'owner@example.com'
--   on conflict do nothing;

create extension if not exists pgcrypto;

-- ───────────── orders ─────────────
create sequence if not exists public.order_no_seq start 1001;

create table if not exists public.orders (
  id                  uuid primary key default gen_random_uuid(),
  order_no            integer not null unique default nextval('public.order_no_seq'),   -- shown as AM-1001
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  status              text not null default 'new'
                      check (status in ('new', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')),
  source              text not null default 'shop' check (source in ('shop', 'manual')),
  name                text not null check (char_length(name) between 1 and 120),
  phone               text not null default '' check (char_length(phone) <= 40),
  email               text not null default '' check (char_length(email) <= 200),
  fulfilment          text not null check (fulfilment in ('delivery', 'collection')),
  outlet              text check (outlet is null or char_length(outlet) <= 60),          -- which shop, for self-collection
  address             text check (address is null or char_length(address) <= 400),
  postal              text check (postal is null or char_length(postal) <= 12),
  delivery_date       date,                                    -- the day the customer wants it
  flavour             text check (flavour is null or char_length(flavour) <= 80),
  notes               text check (notes is null or char_length(notes) <= 1000),          -- from the customer
  items               jsonb not null,                          -- [{ slug, variant, name, label, message, price (cents), qty }]
  subtotal            integer not null check (subtotal >= 0),  -- cents
  delivery_fee        integer not null default 0,              -- cents
  discount            integer not null default 0,              -- cents
  total               integer not null check (total >= 0),     -- cents actually paid
  stripe_session      text unique,
  payment_intent      text,
  paid_at             timestamptz,
  preparing_at        timestamptz,
  out_for_delivery_at timestamptz,
  delivered_at        timestamptz,
  staff_notes         text check (staff_notes is null or char_length(staff_notes) <= 2000),
  emails              jsonb not null default '[]'::jsonb       -- which emails went out, and whether they were accepted
);
create index if not exists orders_status_idx   on public.orders (status);
create index if not exists orders_delivery_idx on public.orders (delivery_date);

-- ───────────── products ─────────────
-- The shop's built-in catalogue lives in the website's code. A row here either changes one of those
-- products (custom = false: only the filled-in columns replace the built-in values) or is a product
-- added in the back office (custom = true).
create table if not exists public.products (
  slug           text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  custom         boolean not null default false,
  name           text check (name is null or char_length(name) <= 160),
  name_zh        text check (name_zh is null or char_length(name_zh) <= 160),
  description    text check (description is null or char_length(description) <= 1200),
  description_zh text check (description_zh is null or char_length(description_zh) <= 1200),
  collection     text,
  group_id       text,
  image          text check (image is null or char_length(image) <= 500),
  badge          text check (badge is null or char_length(badge) <= 40),
  variants       jsonb,                                   -- [{ id, label, note, price (cents) }]
  hidden         boolean not null default false,          -- true: not shown in the shop
  featured       boolean,
  stock          integer check (stock is null or stock >= 0),   -- null: not counted. 0: sold out
  updated_at     timestamptz not null default now(),
  updated_by     text
);

-- the logins allowed into /store
create table if not exists public.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- Row-level security with no rules: nobody can reach these tables through the public API.
-- Only the site's server (secret key) reads and writes them.
alter table public.orders   enable row level security;
alter table public.products enable row level security;
alter table public.admins   enable row level security;
revoke all on public.orders   from anon, authenticated;
revoke all on public.products from anon, authenticated;
revoke all on public.admins   from anon, authenticated;
revoke all on sequence public.order_no_seq from anon, authenticated;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();
drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- Takes sold units off a product's stock in one step (never below zero). Products that are not
-- stock-counted are left alone. A negative quantity puts units back (a cancelled order).
create or replace function public.take_stock(p_slug text, p_qty integer)
returns void language sql security definer set search_path = ''
as $$
  update public.products set stock = greatest(stock - p_qty, 0)
  where slug = p_slug and stock is not null;
$$;
revoke all on function public.take_stock(text, integer) from public, anon, authenticated;

-- ───────────── product photos ─────────────
-- A public bucket: anyone can view a photo by its link; only the site's server can upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
