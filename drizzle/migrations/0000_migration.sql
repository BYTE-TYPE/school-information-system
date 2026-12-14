CREATE TABLE public.dsams_app_state (
  user_id uuid NOT NULL,
  state_key text NOT NULL,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, state_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dsams_app_state TO authenticated;
GRANT ALL ON public.dsams_app_state TO service_role;
ALTER TABLE public.dsams_app_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners can read their app data" ON public.dsams_app_state FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Owners can save their app data" ON public.dsams_app_state FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Owners can update their app data" ON public.dsams_app_state FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Owners can delete their app data" ON public.dsams_app_state FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.beta_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX beta_chat_messages_user_idx ON public.beta_chat_messages(user_id, created_at);
GRANT SELECT, INSERT, DELETE ON public.beta_chat_messages TO authenticated;
GRANT ALL ON public.beta_chat_messages TO service_role;
ALTER TABLE public.beta_chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own select" ON public.beta_chat_messages FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "own insert" ON public.beta_chat_messages FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "own delete" ON public.beta_chat_messages FOR DELETE TO authenticated USING (user_id = (select auth.uid()));