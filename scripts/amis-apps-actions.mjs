import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {artifactRunner, downloadPluginArtifact, validateSuccessfulRun} from './plugin-actions-artifact.mjs'
import {validateAmisPublishedRelease} from './amis-apps-release.mjs'

export async function download(artifact, destination, expected, {runner = artifactRunner, releaseReader = validateAmisPublishedRelease} = {}) {
  assert.equal(artifact.name, 'kestra-amis-apps')
  const repository = 'ai-specs/kestra-plugin-amis-apps'
  const result = await downloadPluginArtifact(repository, artifact, destination, {
    commit: expected.amisCommit, workflow: '.github/workflows/publish.yml', event: 'workflow_run'
  }, {runner})
  const releaseDirectory = result.directory
  const provenance = JSON.parse(readFileSync(join(releaseDirectory, 'release-provenance.json'), 'utf8'))
  assert.equal(String(provenance.runId), String(artifact.runId), 'Publisher run differs')
  assert.equal(provenance.commit, expected.amisCommit)
  assert.equal(provenance.host?.image, expected.hostImage)
  assert.equal(provenance.jarSha256, expected.jarSha256)
  const jarHash = createHash('sha256').update(readFileSync(join(releaseDirectory, 'kestra-amis-apps.jar'))).digest('hex')
  assert.equal(jarHash, expected.jarSha256)
  const source = provenance.sourceCi
  assert(Number.isSafeInteger(source?.runId) && source.runId > 0, 'Source CI run ID required')
  const sourceRun = JSON.parse(String((await runner('gh', ['api', `repos/${repository}/actions/runs/${source.runId}`])).stdout))
  assert.equal(sourceRun.id, source.runId)
  validateSuccessfulRun(sourceRun, {repository, commit: expected.amisCommit, workflow: '.github/workflows/foundation.yml', event: 'push'})
  const audit = await releaseReader(releaseDirectory, structuredClone(expected))
  return {artifact, releaseDirectory, jarSha256: jarHash, audit,
    actionsProvenance: {publisherRunId: artifact.runId, sourceRunId: source.runId, archiveSha256: result.archiveSha256},
    provenanceScope: 'GitHub Actions run, artifact metadata and actual ZIP digest verified; no registry or signature proof claimed'}
}
