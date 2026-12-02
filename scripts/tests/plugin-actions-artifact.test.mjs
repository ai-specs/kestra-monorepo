import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync, mkdirSync, readFileSync, rmSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {downloadPluginArtifact} from '../plugin-actions-artifact.mjs'
import {download} from '../amis-apps-actions.mjs'

const commit = 'a'.repeat(40), repository = 'ai-specs/kestra-plugin-amis-apps'
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const jar = Buffer.from('SYNTHETIC TEST JAR')
const sourceCi = {runId: 12, headSha: commit, status: 'completed', conclusion: 'success', event: 'push', branch: 'main'}
const expected = {amisCommit: commit, hostImage: 'ghcr.io/ai-specs/kestra-overlay@sha256:' + 'b'.repeat(64), jarSha256: hash(jar)}
function fixture(t, fault = '') {
  mkdirSync('.work', {recursive: true})
  const parent = mkdtempSync(resolve('.work/actions-artifact-test-'))
  t.after(() => rmSync(parent, {recursive: true, force: true}))
  const provenance = {commit, jarSha256: expected.jarSha256, host: {image: expected.hostImage}, runId: '11', sourceCi}
  const script = `import io,json,sys,zipfile,stat
data=io.BytesIO()
with zipfile.ZipFile(data,'w') as archive:
 archive.writestr('release-provenance.json',sys.argv[1])
 archive.writestr('kestra-amis-apps.jar','SYNTHETIC TEST JAR')
 fault=sys.argv[2]
 if fault=='traversal': archive.writestr('../escaped','bad')
 if fault=='duplicate': archive.writestr('kestra-amis-apps.jar','duplicate')
 if fault=='symlink':
  entry=zipfile.ZipInfo('link');entry.create_system=3;entry.external_attr=(stat.S_IFLNK|0o777)<<16;archive.writestr(entry,'target')
 if fault=='caseAlias': archive.writestr('REPORT.json','first');archive.writestr('report.json','second')
 if fault=='backslash': archive.writestr('nested'+chr(92)+'escaped','bad')
sys.stdout.buffer.write(data.getvalue())`
  const zip = execFileSync('python3', ['-c', script, JSON.stringify(provenance), fault])
  const artifact = {id: 21, runId: 11, name: 'kestra-amis-apps', digest: 'sha256:' + hash(zip)}
  const run = {id: 11, head_sha: commit, head_branch: 'main', event: 'workflow_run', status: 'completed', conclusion: 'success',
    path: '.github/workflows/publish.yml', head_repository: {full_name: repository}}
  const metadata = {...artifact, size_in_bytes: zip.length, expired: false, workflow_run: {id: 11, head_sha: commit}}
  if (fault === 'expired') metadata.expired = true
  if (fault === 'digest') metadata.digest = 'sha256:' + '0'.repeat(64)
  if (fault === 'head') metadata.workflow_run.head_sha = 'c'.repeat(40)
  if (fault === 'foreign') run.head_repository.full_name = 'other/repository'
  if (fault === 'incomplete') run.status = 'in_progress'
  const calls = []
  const runner = async (command, args) => {
    calls.push({command, args})
    if (command === 'python3') return {stdout: execFileSync(command, args)}
    assert.equal(command, 'gh')
    const path = args.at(-1)
    if (path.endsWith('/zip')) return {stdout: fault === 'zipHash' ? Buffer.from('wrong') : zip}
    if (path.endsWith('/artifacts/21')) return {stdout: JSON.stringify(metadata)}
    if (path.endsWith('/runs/12')) return {stdout: JSON.stringify({...run, id: 12, event: 'push', path: '.github/workflows/foundation.yml', conclusion: fault === 'sourceFailure' ? 'failure' : 'success'})}
    assert(path.endsWith('/runs/11'))
    return {stdout: JSON.stringify(run)}
  }
  return {parent, artifact, runner, calls, options: {commit, workflow: '.github/workflows/publish.yml', event: 'workflow_run'}}
}

test('Actions downloads actual ZIP bytes, checks digest and safely extracts payload without Docker', async t => {
  const data = fixture(t)
  const result = await downloadPluginArtifact(repository, data.artifact, join(data.parent, 'new'), data.options, data)
  assert.deepEqual(readFileSync(join(result.directory, 'kestra-amis-apps.jar')), jar)
  assert.equal(result.archiveSha256, data.artifact.digest.slice(7))
  assert(data.calls.every(call => ['gh', 'python3'].includes(call.command)))
})

for (const fault of ['expired', 'digest', 'head', 'foreign', 'incomplete', 'zipHash', 'traversal', 'duplicate', 'symlink', 'caseAlias', 'backslash']) {
  test('Actions rejects ' + fault, async t => {
    const data = fixture(t, fault)
    await assert.rejects(downloadPluginArtifact(repository, data.artifact, join(data.parent, 'new'), data.options, data))
  })
}

test('AMIS cross-checks completed publisher and source run before its complete release reader', async t => {
  const data = fixture(t)
  let checked = false
  const result = await download(data.artifact, join(data.parent, 'new'), expected, {...data, releaseReader: (directory, inputs) => {
    assert.deepEqual(inputs, expected)
    assert.deepEqual(readFileSync(join(directory, 'kestra-amis-apps.jar')), jar)
    checked = true
    return {passed: true}
  }})
  assert(checked)
  assert.equal(result.actionsProvenance.sourceRunId, 12)
})

test('AMIS rejects failed source CI even if the publisher and ZIP are valid', async t => {
  const data = fixture(t, 'sourceFailure')
  await assert.rejects(download(data.artifact, join(data.parent, 'new'), expected, {...data, releaseReader: () => assert.fail('Reader must not run')}))
})
