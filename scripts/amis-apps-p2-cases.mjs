/** Root production integration: the plugin owns its full component/visual matrix. */
export const amisP2PerModeCases=Object.freeze([
  'same-flow-pages-navigation-refresh-and-history',
  'two-apis-typed-output-isolation',
  'parallel-apis-refresh-resume-original-executions',
  'cancel-one-api-preserves-other-result',
  'forged-api-and-cross-api-execution-rejected',
  'cross-flow-and-namespace-execution-rejected',
  'missing-and-invalid-output-fail-closed',
  'flow-revision-change-rejects-stale-page-and-poll',
  'declaration-update-disable-delete-and-recovery',
  'schema-only-update-is-independently-observed',
  'restart-reloads-declarations-and-confirmed-executions',
  'refusal-and-revocation-have-no-delayed-effects',
])
export const amisP2Cases=Object.freeze(['A','B'].flatMap(mode=>amisP2PerModeCases.map(name=>mode+'-'+name)))
/** Fixed before production execution, not derived from observed requests. */
export const amisP2ObservationWindowMs=30_000
