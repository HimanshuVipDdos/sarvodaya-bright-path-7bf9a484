-- Security Hardening Migration (2026-12-29)
-- Tightens overly permissive RLS policies discovered during security audit.
-- IMPORTANT: Run this migration in the live Supabase SQL Editor / `supabase db push`
-- for database-layer enforcement to take effect.

-- 1. live_chat_messages: Remove legacy permissive USING (true) policy
--    so flagged messages and other batches' chats are never exposed.
DROP POLICY IF EXISTS "Authenticated can read chat" ON public.live_chat_messages;
DROP POLICY IF EXISTS "Students hide flagged live comments" ON public.live_chat_messages;

CREATE POLICY "Enrolled students read non-flagged batch chat"
  ON public.live_chat_messages FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'teacher'
    )
    OR (
      is_flagged = false
      AND (
        auth.uid() = user_id
        OR EXISTS (
          SELECT 1
          FROM public.live_classes lc
          JOIN public.enrollments e ON e.batch_id = lc.batch_id
          WHERE lc.id = live_chat_messages.live_class_id
            AND e.user_id = auth.uid()
            AND e.status IN ('active', 'approved')
        )
      )
    )
  );

-- 2. promo_codes: Stop anonymous enumeration of all active promo codes.
--    Promo validation now runs solely through server-side `validatePromoCode`.
DROP POLICY IF EXISTS "Anyone can read active promo codes" ON public.promo_codes;
DROP POLICY IF EXISTS "Admins manage promo codes" ON public.promo_codes;

CREATE POLICY "Admins manage promo codes"
  ON public.promo_codes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 3. support_tickets: Allow admins & teachers to manage tickets directly while
--    students can only view/create their own rows.
DROP POLICY IF EXISTS "Staff manage support tickets" ON public.support_tickets;

CREATE POLICY "Staff manage support tickets"
  ON public.support_tickets FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'teacher'
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'teacher'
    )
  );

-- 4. student_activity_logs: Only admins/teachers can read activity logs.
DROP POLICY IF EXISTS "Staff read student activity logs" ON public.student_activity_logs;

CREATE POLICY "Staff read student activity logs"
  ON public.student_activity_logs FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'teacher'
    )
  );
