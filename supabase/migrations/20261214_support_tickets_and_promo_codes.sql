-- Support / Complaint Tickets with real-time tracking
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_code text not null unique,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text not null,
  user_name text,
  category text not null default 'General',
  subject text not null,
  description text not null,
  status text not null default 'open' check (status in ('open', 'in_review', 'resolved')),
  admin_reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.support_tickets enable row level security;

create policy "Users can view their own tickets"
  on public.support_tickets for select
  using (auth.uid() = user_id);

create policy "Users can create their own tickets"
  on public.support_tickets for insert
  with check (auth.uid() = user_id);

-- Promo Codes for creator/teacher/admin batch discounts
create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null default 'percent' check (discount_type in ('percent', 'flat')),
  discount_value integer not null check (discount_value > 0),
  max_uses integer,
  used_count integer not null default 0,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_by_email text,
  batch_ids text[],
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.promo_codes enable row level security;

create policy "Anyone can read active promo codes"
  on public.promo_codes for select
  using (is_active = true);
