-- TrustVault: per-user upload permission (run once in Supabase SQL editor).
-- Existing users retain upload access; admins can disable it individually.
BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS upload_enabled boolean NOT NULL DEFAULT true;

-- Atomic admin operation including upload permission. The API audits changes
-- before invoking this function; this function independently enforces admin,
-- self-change and last-admin protections for role/active changes.
CREATE OR REPLACE FUNCTION public.admin_update_user(
    p_actor_id uuid,
    p_target_id uuid,
    p_role text,
    p_active boolean,
    p_upload_enabled boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_actor_ok boolean;
    v_t_role text;
    v_t_active boolean;
    v_t_upload_enabled boolean;
BEGIN
    IF p_role IS NOT NULL AND p_role NOT IN ('admin', 'member') THEN
        RAISE EXCEPTION 'invalid role';
    END IF;
    IF p_role IS NULL AND p_active IS NULL AND p_upload_enabled IS NULL THEN
        RAISE EXCEPTION 'nothing to change';
    END IF;

    PERFORM pg_advisory_xact_lock(727274002);
    SELECT true INTO v_actor_ok
      FROM public.users WHERE id = p_actor_id AND role = 'admin' AND active;
    IF v_actor_ok IS NOT TRUE THEN RAISE EXCEPTION 'not allowed'; END IF;
    IF p_target_id = p_actor_id THEN RAISE EXCEPTION 'cannot modify yourself'; END IF;

    SELECT role, active, upload_enabled
      INTO v_t_role, v_t_active, v_t_upload_enabled
      FROM public.users WHERE id = p_target_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'no such user'; END IF;

    UPDATE public.users
       SET role = COALESCE(p_role, v_t_role),
           active = COALESCE(p_active, v_t_active),
           upload_enabled = COALESCE(p_upload_enabled, v_t_upload_enabled)
     WHERE id = p_target_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_user(uuid, uuid, text, boolean, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_user(uuid, uuid, text, boolean, boolean) TO service_role;
COMMIT;
