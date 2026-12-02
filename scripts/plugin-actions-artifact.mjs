import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdirSync, realpathSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const execute = promisify(execFile)
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
export const artifactRunner = async (command, args) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await execute(command, args, {encoding: 'buffer', timeout: 1200000, maxBuffer: 512 * 1024 * 1024}) }
    catch (error) {
      const transient = command === 'gh' && /EOF|ETIMEDOUT|ECONNRESET|TLS handshake timeout|502 Bad Gateway|503 Service Unavailable/i.test(String(error.stderr))
      if (!transient || attempt === 2) throw new Error('Artifact command failed: ' + command)
      await delay((attempt + 1) * 1000)
    }
  }
}

export function validateArtifactLocator(artifact) {
  assert(artifact && typeof artifact === 'object' && !Array.isArray(artifact), 'Actions artifact locator required')
  assert.deepEqual(Object.keys(artifact).sort(), ['digest', 'id', 'name', 'runId'])
  for (const key of ['id', 'runId']) assert(Number.isSafeInteger(artifact[key]) && artifact[key] > 0, 'Positive artifact ' + key + ' required')
  assert.match(artifact.digest, /^sha256:[a-f0-9]{64}$/)
  assert.match(artifact.name, /^[A-Za-z0-9][A-Za-z0-9._-]*$/)
  return artifact
}

export function validateSuccessfulRun(run, {repository, commit, workflow, event}) {
  for (const [key, value] of Object.entries({head_sha: commit, head_branch: 'main', status: 'completed', conclusion: 'success', path: workflow, event})) {
    assert.equal(run[key], value, 'Source run differs: ' + key)
  }
  assert.equal(run.head_repository?.full_name, repository, 'Source repository differs')
}

/** Downloads immutable Actions ZIP bytes; callers validate plugin-specific payloads. */
export async function downloadPluginArtifact(repository, artifact, destination, expected, {runner = artifactRunner} = {}) {
  assert(['ai-specs/kestra-plugin-rbac', 'ai-specs/kestra-plugin-amis-apps'].includes(repository), 'Known plugin repository required')
  validateArtifactLocator(artifact)
  assert.match(expected.commit, /^[a-f0-9]{40}$/)
  const area = resolve(destination)
  assert.equal(realpathSync(dirname(area)), dirname(area), 'Symlink output parent forbidden')
  mkdirSync(area, {mode: 0o700})
  const api = async path => {
    const result = await runner('gh', ['api', path])
    return JSON.parse(String(result.stdout))
  }
  const run = await api(`repos/${repository}/actions/runs/${artifact.runId}`)
  assert.equal(run.id, artifact.runId)
  validateSuccessfulRun(run, {repository, ...expected})
  const metadata = await api(`repos/${repository}/actions/artifacts/${artifact.id}`)
  assert.equal(metadata.id, artifact.id)
  assert.equal(metadata.name, artifact.name)
  assert.equal(metadata.expired, false, 'Artifact expired; select a newly verified publication explicitly')
  assert.equal(metadata.digest, artifact.digest, 'Actions artifact digest differs')
  assert(Number.isSafeInteger(metadata.size_in_bytes) && metadata.size_in_bytes > 0 && metadata.size_in_bytes <= 512 * 1024 * 1024, 'Artifact compressed size limit exceeded or missing')
  assert.equal(metadata.workflow_run?.id, artifact.runId)
  assert.equal(metadata.workflow_run?.head_sha, expected.commit)
  const response = await runner('gh', ['api', '--allow-escape-sequences', `repos/${repository}/actions/artifacts/${artifact.id}/zip`])
  assert(Buffer.isBuffer(response.stdout), 'Binary artifact ZIP required')
  assert.equal(response.stdout.length, metadata.size_in_bytes, 'Downloaded artifact ZIP size differs')
  assert.equal('sha256:' + sha256(response.stdout), artifact.digest, 'Downloaded artifact ZIP digest differs')
  const archive = join(area, 'artifact.zip'), directory = join(area, 'release')
  writeFileSync(archive, response.stdout, {mode: 0o600, flag: 'wx'})
  const extractor = `import pathlib,stat,sys,unicodedata,zipfile
archive,destination=map(pathlib.Path,sys.argv[1:])
with zipfile.ZipFile(archive) as source:
 entries=source.infolist(); names=set(); size=0
 assert entries and len(entries)<=100000, 'Invalid archive entry count'
 for entry in entries:
  name=entry.filename; parts=name.rstrip('/').split('/')
  assert name and not name.startswith('/') and chr(92) not in name and ':' not in name and all(p not in ('','.','..') for p in parts), 'Unsafe artifact path'
  normalized=unicodedata.normalize('NFC','/'.join(parts)).casefold()
  assert normalized not in names, 'Duplicate artifact path'
  names.add(normalized)
  mode=entry.external_attr>>16
  assert stat.S_IFMT(mode) in (0,stat.S_IFREG,stat.S_IFDIR), 'Non-regular artifact entry'
  assert not entry.flag_bits&1, 'Encrypted artifact entry'
  size+=entry.file_size
  assert size<=2*1024**3, 'Artifact unpacked size limit exceeded'
 destination.mkdir(mode=0o700)
 source.extractall(destination)
`
  await runner('python3', ['-c', extractor, archive, directory])
  writeFileSync(join(area, 'actions-provenance.json'), JSON.stringify({repository, artifact, metadata, run}, null, 2) + '\n', {mode: 0o600, flag: 'wx'})
  return {directory, artifact, run, metadata, archiveSha256: sha256(response.stdout)}
}
