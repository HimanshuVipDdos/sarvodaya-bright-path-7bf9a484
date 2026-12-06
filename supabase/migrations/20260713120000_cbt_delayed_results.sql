-- Delayed / Admin-Published Results for Scholarship & Mock Tests
ALTER TABLE public.cbt_tests
  ADD COLUMN IF NOT EXISTS results_published BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS result_declaration_note TEXT,
  ADD COLUMN IF NOT EXISTS results_published_at TIMESTAMPTZ;
