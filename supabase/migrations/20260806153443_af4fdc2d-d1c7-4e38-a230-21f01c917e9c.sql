
-- Revoke default execute from public (which includes anon and authenticated)
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;

-- Re-grant EXECUTE to authenticated for specific functions used by the app or RLS
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO service_role;

GRANT EXECUTE ON FUNCTION public.get_family_member_ids(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_family_member_ids(uuid) TO service_role;

GRANT EXECUTE ON FUNCTION public.delete_all_user_data(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_all_user_data(uuid) TO service_role;

-- handle_new_user and update_updated_at_column should NOT be executable by users
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC;

-- Ensure service_role can still execute everything
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;
