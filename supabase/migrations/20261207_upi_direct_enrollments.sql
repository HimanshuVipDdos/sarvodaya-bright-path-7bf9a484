-- Direct UPI QR + UTR Verification Enrollment Support
ALTER TABLE public.enrollments
  ADD COLUMN IF NOT EXISTS utr_number TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_enrollments_utr_number
  ON public.enrollments (utr_number)
  WHERE utr_number IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'enrollments_status_check'
  ) THEN
    ALTER TABLE public.enrollments DROP CONSTRAINT enrollments_status_check;
  END IF;
  ALTER TABLE public.enrollments
    ADD CONSTRAINT enrollments_status_check CHECK (status IN ('pending', 'active', 'rejected'));
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
