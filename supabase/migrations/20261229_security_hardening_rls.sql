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

-- 3. support_tickets: Admin-only management (matches support-desk.tsx & support-promo.functions.ts);
--    students can only view/create their own rows.
DROP POLICY IF EXISTS "Staff manage support tickets" ON public.support_tickets;

CREATE POLICY "Staff manage support tickets"
  ON public.support_tickets FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 4. student_activity_logs: Admin-only read access (matches listStudentActivityLogs).
DROP POLICY IF EXISTS "Staff read student activity logs" ON public.student_activity_logs;

CREATE POLICY "Staff read student activity logs"
  ON public.student_activity_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- 5. live_chat_messages INSERT: Prevent bypassing batch enrollment, moderation,
--    is_flagged, or is_moderator via direct Supabase REST API inserts.
DROP POLICY IF EXISTS "Users send own messages" ON public.live_chat_messages;

CREATE POLICY "Users send own enrolled non-flagged messages"
  ON public.live_chat_messages FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'teacher'
    )
    OR (
      auth.uid() = user_id
      AND COALESCE(is_flagged, false) = false
      AND COALESCE(is_moderator, false) = false
      AND EXISTS (
        SELECT 1
        FROM public.live_classes lc
        JOIN public.enrollments e ON e.batch_id = lc.batch_id
        WHERE lc.id = live_chat_messages.live_class_id
          AND e.user_id = auth.uid()
          AND e.status IN ('active', 'approved')
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.user_comment_bans b
        WHERE b.user_id = auth.uid()
          AND (b.is_permanent = true OR (b.comment_blocked_until IS NOT NULL AND b.comment_blocked_until > now()))
      )
    )
  );

-- 6. Harden owner role helpers: require confirmed email so an unconfirmed
--    owner email signup/change can never grant admin privileges.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  ) OR (
    _role = 'admin' AND EXISTS (
      SELECT 1 FROM auth.users u
      WHERE u.id = _user_id
        AND u.email_confirmed_at IS NOT NULL
        AND LOWER(u.email) IN ('hr152830@gmail.com', 'info@sarvodayaadhyeta.in')
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.auto_assign_owner_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND LOWER(NEW.email) IN ('hr152830@gmail.com', 'info@sarvodayaadhyeta.in') THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
