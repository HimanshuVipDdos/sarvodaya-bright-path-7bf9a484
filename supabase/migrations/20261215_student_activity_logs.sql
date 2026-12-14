create table if not exists public.student_activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  user_name text,
  user_email text,
  user_phone text,
  activity_type text not null default 'batch_view',
  target_id text,
  target_title text not null,
  created_at timestamptz not null default now()
);

alter table public.student_activity_logs enable row level security;

create policy "Users can insert their own activity"
  on public.student_activity_logs for insert
  with check (auth.uid() = user_id);
