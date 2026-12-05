-- RBAC (admin vs teacher) + Multi-Teacher Revenue Split & Payout Ledger

-- Allow 'teacher' role alongside 'admin' in user_roles if check constraint exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_roles_role_check'
  ) THEN
    ALTER TABLE public.user_roles DROP CONSTRAINT user_roles_role_check;
    ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_role_check CHECK (role IN ('admin', 'teacher', 'student'));
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

ALTER TABLE public.cbt_attempts
  DROP CONSTRAINT IF EXISTS cbt_attempts_test_id_user_id_key;

CREATE TABLE IF NOT EXISTS public.batch_teacher_splits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  teacher_user_id uuid NOT NULL,
  teacher_name text NOT NULL DEFAULT 'Teacher',
  share_percent numeric(5,2) NOT NULL CHECK (share_percent >= 0 AND share_percent <= 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (batch_id, teacher_user_id)
);

CREATE TABLE IF NOT EXISTS public.teacher_earnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_user_id uuid NOT NULL,
  teacher_name text NOT NULL DEFAULT 'Teacher',
  batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL,
  batch_title text NOT NULL DEFAULT 'Batch',
  enrollment_id uuid REFERENCES public.enrollments(id) ON DELETE SET NULL,
  gross_amount_inr numeric(10,2) NOT NULL DEFAULT 0,
  share_percent numeric(5,2) NOT NULL DEFAULT 0,
  earned_amount_inr numeric(10,2) NOT NULL DEFAULT 0,
  payout_status text NOT NULL DEFAULT 'pending' CHECK (payout_status IN ('pending', 'paid')),
  utr_reference text,
  paid_at timestamptz,
  paid_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_batch_teacher_splits_batch ON public.batch_teacher_splits(batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_teacher_splits_teacher ON public.batch_teacher_splits(teacher_user_id);
CREATE INDEX IF NOT EXISTS idx_teacher_earnings_teacher ON public.teacher_earnings(teacher_user_id, payout_status);

ALTER TABLE public.batch_teacher_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_earnings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Teachers read own splits" ON public.batch_teacher_splits;
CREATE POLICY "Teachers read own splits"
  ON public.batch_teacher_splits FOR SELECT
  USING (auth.uid() = teacher_user_id OR EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
  ));

DROP POLICY IF EXISTS "Teachers read own earnings" ON public.teacher_earnings;
CREATE POLICY "Teachers read own earnings"
  ON public.teacher_earnings FOR SELECT
  USING (auth.uid() = teacher_user_id OR EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
  ));
