-- Prevent duplicate teacher payout ledger rows for the same enrollment + teacher
CREATE UNIQUE INDEX IF NOT EXISTS uniq_teacher_earnings_enrollment_teacher
  ON public.teacher_earnings (enrollment_id, teacher_user_id)
  WHERE enrollment_id IS NOT NULL;
