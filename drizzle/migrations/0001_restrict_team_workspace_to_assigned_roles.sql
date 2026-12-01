CREATE OR REPLACE FUNCTION public.is_team_member(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id
  )
$$;

REVOKE EXECUTE ON FUNCTION public.is_team_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_team_member(uuid) TO authenticated, service_role;

DROP POLICY "Team can view profiles" ON public.profiles;
CREATE POLICY "Team can view profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING ((select public.is_team_member((select auth.uid()))));

DROP POLICY "Team can view roles" ON public.user_roles;
CREATE POLICY "Team can view roles" ON public.user_roles
  FOR SELECT TO authenticated
  USING ((select public.is_team_member((select auth.uid()))));

DROP POLICY "Team can view case decisions" ON public.case_states;
CREATE POLICY "Team can view case decisions" ON public.case_states
  FOR SELECT TO authenticated
  USING ((select public.is_team_member((select auth.uid()))));

DROP POLICY "Team can record case decisions" ON public.case_states;
CREATE POLICY "Team can record case decisions" ON public.case_states
  FOR INSERT TO authenticated
  WITH CHECK ((select public.is_team_member((select auth.uid()))));

DROP POLICY "Team can update case decisions" ON public.case_states;
CREATE POLICY "Team can update case decisions" ON public.case_states
  FOR UPDATE TO authenticated
  USING ((select public.is_team_member((select auth.uid()))))
  WITH CHECK ((select public.is_team_member((select auth.uid()))));

DROP POLICY "Team can view live cases" ON public.live_cases;
CREATE POLICY "Team can view live cases" ON public.live_cases
  FOR SELECT TO authenticated
  USING ((select public.is_team_member((select auth.uid()))));

DROP POLICY "Team can read audit log" ON public.audit_log;
CREATE POLICY "Team can read audit log" ON public.audit_log
  FOR SELECT TO authenticated
  USING ((select public.is_team_member((select auth.uid()))));

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)))
  ON CONFLICT (id) DO NOTHING;

  -- Bootstrap only the first workspace Admin. Later accounts stay pending until
  -- an existing Admin grants a role through the team settings.
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;