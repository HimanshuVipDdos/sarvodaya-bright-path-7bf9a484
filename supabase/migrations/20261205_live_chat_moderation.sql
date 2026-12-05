-- Real-time Live Stream Comment Moderation, Violation Logging & Ban System

ALTER TABLE public.live_chat_messages
  ADD COLUMN IF NOT EXISTS is_flagged boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_live_chat_messages_stream_flagged
  ON public.live_chat_messages(live_class_id, is_flagged, created_at);

CREATE TABLE IF NOT EXISTS public.user_violations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  stream_id uuid NOT NULL,
  flagged_text text NOT NULL,
  matched_terms text[] NOT NULL DEFAULT '{}',
  strike_count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_violations_user_time
  ON public.user_violations(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_comment_bans (
  user_id uuid PRIMARY KEY,
  user_name text,
  consecutive_strikes integer NOT NULL DEFAULT 0,
  comment_blocked_until timestamptz,
  is_permanent boolean NOT NULL DEFAULT false,
  ban_reason text,
  banned_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_comment_bans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read all violations" ON public.user_violations;
CREATE POLICY "Admins read all violations"
  ON public.user_violations FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
  ));

DROP POLICY IF EXISTS "Users read own ban status" ON public.user_comment_bans;
CREATE POLICY "Users read own ban status"
  ON public.user_comment_bans FOR SELECT
  USING (auth.uid() = user_id OR EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
  ));

-- Update live_chat_messages SELECT policy so non-admins never receive flagged rows from DB
DROP POLICY IF EXISTS "Students hide flagged live comments" ON public.live_chat_messages;
CREATE POLICY "Students hide flagged live comments"
  ON public.live_chat_messages FOR SELECT
  USING (
    is_flagged = false
    OR auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
    )
  );
