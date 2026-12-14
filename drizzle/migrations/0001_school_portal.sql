CREATE TABLE public.schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  county text NOT NULL DEFAULT '',
  join_code text NOT NULL UNIQUE DEFAULT upper(substr(md5(random()::text), 1, 6)),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.school_members (
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('teacher','student','admin')),
  email text NOT NULL DEFAULT '',
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (school_id, user_id)
);
CREATE INDEX school_members_user_idx ON public.school_members (user_id, school_id);
CREATE TABLE public.school_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  actor_email text NOT NULL DEFAULT '',
  kind text NOT NULL,
  detail text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX school_activity_school_idx ON public.school_activity (school_id, created_at DESC);

CREATE FUNCTION public.user_admin_school_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT school_id FROM public.school_members WHERE user_id = auth.uid() AND role = 'admin'
$$;
CREATE FUNCTION public.user_school_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT school_id FROM public.school_members WHERE user_id = auth.uid()
$$;
REVOKE EXECUTE ON FUNCTION public.user_admin_school_ids() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.user_school_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_admin_school_ids() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.user_school_ids() TO authenticated, service_role;

CREATE FUNCTION public.create_school(_name text, _county text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid; uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF length(trim(_name)) < 2 THEN RAISE EXCEPTION 'School name is required'; END IF;
  INSERT INTO public.schools (name, county, created_by) VALUES (trim(_name), trim(coalesce(_county,'')), uid) RETURNING id INTO sid;
  INSERT INTO public.school_members (school_id, user_id, role, email)
    VALUES (sid, uid, 'admin', coalesce(auth.jwt()->>'email',''));
  RETURN sid;
END $$;
CREATE FUNCTION public.join_school(_code text, _role text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid; uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _role NOT IN ('teacher','student') THEN RAISE EXCEPTION 'Invalid role'; END IF;
  SELECT id INTO sid FROM public.schools WHERE join_code = upper(trim(_code));
  IF sid IS NULL THEN RAISE EXCEPTION 'School code not found'; END IF;
  INSERT INTO public.school_members (school_id, user_id, role, email)
    VALUES (sid, uid, _role, coalesce(auth.jwt()->>'email',''))
    ON CONFLICT (school_id, user_id) DO NOTHING;
  RETURN sid;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_school(text,text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.join_school(text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_school(text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_school(text,text) TO authenticated;

ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_activity ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read school" ON public.schools FOR SELECT TO authenticated
  USING (id IN (SELECT public.user_school_ids()));
CREATE POLICY "read own or admin school members" ON public.school_members FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR school_id IN (SELECT public.user_admin_school_ids()));
CREATE POLICY "admins remove members" ON public.school_members FOR DELETE TO authenticated
  USING (school_id IN (SELECT public.user_admin_school_ids()) AND role <> 'admin');
CREATE POLICY "members log own activity" ON public.school_activity FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND school_id IN (SELECT public.user_school_ids()));
CREATE POLICY "admins read activity" ON public.school_activity FOR SELECT TO authenticated
  USING (school_id IN (SELECT public.user_admin_school_ids()));

GRANT SELECT, DELETE ON public.school_members TO authenticated;
GRANT SELECT ON public.schools TO authenticated;
GRANT SELECT, INSERT ON public.school_activity TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.school_activity;
ALTER PUBLICATION supabase_realtime ADD TABLE public.school_members;