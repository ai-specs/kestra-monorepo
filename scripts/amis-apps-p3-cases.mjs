/** Production workflows only; the plugin owns editor component/visual matrices. */
export const amisP3PerModeCases = Object.freeze([
  'production-login-direct-editor-and-refresh',
  'visual-save-native-readback-and-runtime-render',
  'json-save-preserves-api-behavior-and-reloads',
  'parent-file-is-readable-and-write-denied',
  'target-substitution-and-csrf-denied-without-effects',
  'two-sessions-conflict-preserves-losing-draft',
  'external-native-change-rejects-stale-editor',
  'invalid-schema-save-has-no-delayed-effects',
])

/** Mode A has no RBAC plugin; these cases require the real published RBAC jar. */
export const amisP3RbacCases = Object.freeze([
  'B-complete-list-filters-exact-file-read-scope',
  'B-readonly-account-opens-but-cannot-save',
  'B-runtime-only-account-cannot-use-editor',
  'B-exact-file-update-does-not-authorize-other-file',
  'B-revocation-refresh-logout-and-account-switch',
])

export const amisP3Cases = Object.freeze([
  ...['A', 'B'].flatMap(mode => amisP3PerModeCases.map(name => `${mode}-${name}`)),
  ...amisP3RbacCases,
])

/** Observe denied writes against storage, metadata, execution and queue sources. */
export const amisP3ObservationWindowMs = 30_000
