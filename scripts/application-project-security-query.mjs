// Read-only published security state. Session/token tables are deliberately excluded:
// production login changes them; group state and policy must not change on denial.
export const projectSecurityQuery = `SELECT json_build_object(
      'invalidation',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY group_id),'')) FROM rbac_application_group_invalidation t),
      'directory',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY group_id),'')) FROM rbac_application_group_state t),
      'directoryBootstrap',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY singleton_id),'')) FROM rbac_application_group_bootstrap t),
      'retiredGroups',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY group_id),'')) FROM rbac_application_group_retired t),
      'accounts',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY username),'')) FROM (SELECT username,name,email,email_verified,user_state,password_change_required,roles,directory_revision,authentication_version FROM oidc_user) t),
      'authenticationMethods',(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'|' ORDER BY id),'')) FROM (SELECT id,user_id,type,state,credential,name FROM oidc_user_auth_method) t))::text`
