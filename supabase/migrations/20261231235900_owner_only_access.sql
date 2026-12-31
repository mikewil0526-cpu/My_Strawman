/*
  Private, single-owner data isolation for Orbit AI.
  Configure the permitted email in the Supabase SQL editor before first login:
    INSERT INTO orbit_private.owner_config (singleton, owner_email)
    VALUES (true, lower('OWNER_EMAIL_HERE'));
  Keep the owner email out of this repository. The first verified login for
  that exact email atomically claims all existing unowned rows.
*/
CREATE SCHEMA IF NOT EXISTS orbit_private;
REVOKE ALL ON SCHEMA orbit_private FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS orbit_private.owner_config (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  owner_email text NOT NULL,
  owner_id uuid REFERENCES auth.users(id),
  claimed_at timestamptz
);
REVOKE ALL ON orbit_private.owner_config FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION orbit_private.is_orbit_owner()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM orbit_private.owner_config c
    WHERE c.singleton = true AND c.owner_id = auth.uid());
$$;
REVOKE ALL ON FUNCTION orbit_private.is_orbit_owner() FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA orbit_private TO authenticated;
GRANT EXECUTE ON FUNCTION orbit_private.is_orbit_owner() TO authenticated;

DO $$
DECLARE
  v_table_name text;
  v_policy_name text;
  tables text[] := ARRAY['conversations','messages','memory_items','automations','automation_runs','research_topics','research_sources','research_notes','creative_projects','business_items','saved_messages'];
BEGIN
  FOREACH v_table_name IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id)', v_table_name);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN owner_id SET DEFAULT auth.uid()', v_table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon', v_table_name);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated', v_table_name);
    FOR v_policy_name IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename=v_table_name LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_policy_name, v_table_name);
    END LOOP;
    EXECUTE format(
      'CREATE POLICY orbit_owner_only ON public.%I FOR ALL TO authenticated USING (owner_id = auth.uid() AND orbit_private.is_orbit_owner()) WITH CHECK (owner_id = auth.uid() AND orbit_private.is_orbit_owner())',
      v_table_name
    );
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.claim_orbit_data()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  caller_id uuid := auth.uid();
  caller_email text;
  configured_email text;
  current_owner uuid;
  table_name text;
  tables text[] := ARRAY['conversations','messages','memory_items','automations','automation_runs','research_topics','research_sources','research_notes','creative_projects','business_items','saved_messages'];
BEGIN
  IF caller_id IS NULL THEN RAISE EXCEPTION 'AUTHENTICATION_REQUIRED'; END IF;
  SELECT lower(u.email) INTO caller_email FROM auth.users u
    WHERE u.id=caller_id AND u.email_confirmed_at IS NOT NULL;
  IF caller_email IS NULL THEN RAISE EXCEPTION 'VERIFIED_EMAIL_REQUIRED'; END IF;
  SELECT lower(c.owner_email), c.owner_id INTO configured_email, current_owner
    FROM orbit_private.owner_config c WHERE c.singleton=true FOR UPDATE;
  IF configured_email IS NULL THEN RAISE EXCEPTION 'OWNER_EMAIL_NOT_CONFIGURED'; END IF;
  IF caller_email <> configured_email THEN RAISE EXCEPTION 'NOT_AUTHORIZED_OWNER'; END IF;
  IF current_owner IS NOT NULL AND current_owner <> caller_id THEN RAISE EXCEPTION 'OWNER_ALREADY_CLAIMED'; END IF;
  UPDATE orbit_private.owner_config SET owner_id=caller_id, claimed_at=COALESCE(claimed_at, now()) WHERE singleton=true;
  FOREACH table_name IN ARRAY tables LOOP
    EXECUTE format('UPDATE public.%I SET owner_id=$1 WHERE owner_id IS NULL', table_name) USING caller_id;
  END LOOP;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_orbit_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_orbit_data() TO authenticated;
