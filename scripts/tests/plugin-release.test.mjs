import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync, spawnSync} from 'node:child_process'
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {downloadPluginRelease, validateReleaseLocator} from '../plugin-release.mjs'

const commit = 'a'.repeat(40), executable = 'b'.repeat(64)
const image = 'ghcr.io/ai-specs/kestra-overlay@sha256:' + 'c'.repeat(64)
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const jar = Buffer.from('SYNTHETIC RELEASE JAR')
const zipScript = `import io,json,stat,struct,sys,zipfile
config=json.loads(sys.argv[1]); data=io.BytesIO()
with zipfile.ZipFile(data,'w',zipfile.ZIP_DEFLATED) as archive:
 for name,content in config['files'].items(): archive.writestr(name,content)
 fault=config['fault']
 if fault=='traversal': archive.writestr('../escape','bad')
 if fault=='absolute': archive.writestr('/escape','bad')
 if fault=='backslash': archive.writestr('bad'+chr(92)+'path','bad')
 if fault=='colon': archive.writestr('file:stream','bad')
 if fault=='reserved': archive.writestr('CON.txt','bad')
 if fault=='trailing-dot': archive.writestr('file.','bad')
 if fault=='duplicate': archive.writestr(config['jarEntry'],'duplicate')
 if fault=='case-alias':
  archive.writestr('REPORT.json','one');archive.writestr('report.json','two')
 if fault=='unicode-alias':
  archive.writestr('caf'+chr(233)+'.txt','one');archive.writestr('cafe'+chr(769)+'.txt','two')
 if fault=='implicit-directory-alias':
  archive.writestr('Reports/first.txt','one');archive.writestr('reports/second.txt','two')
 if fault=='file-as-directory':
  archive.writestr('parent','one');archive.writestr('parent/child','two')
 if fault in ('symlink','device'):
  entry=zipfile.ZipInfo('unsafe');entry.create_system=3
  entry.external_attr=((stat.S_IFLNK if fault=='symlink' else stat.S_IFCHR)|0o777)<<16
  archive.writestr(entry,'target')
raw=bytearray(data.getvalue()); central=raw.index(b'PK'+bytes([1,2]))
if config['fault']=='oversize': struct.pack_into('<I',raw,central+24,512*1024**2+1)
if config['fault']=='encrypted':
 struct.pack_into('<H',raw,central+8,struct.unpack_from('<H',raw,central+8)[0]|1)
if config['fault']=='crc': struct.pack_into('<I',raw,central+16,0)
sys.stdout.buffer.write(raw)
`

function fixture(context, options = {}) {
  const parent = mkdtempSync(join(realpathSync(tmpdir()), 'plugin-release-test-'))
  context.after(() => rmSync(parent, {recursive: true, force: true}))
  const repository = options.repository ?? 'ai-specs/kestra-plugin-amis-apps'
  const amis = repository.endsWith('amis-apps')
  const jarName = amis ? 'kestra-amis-apps.jar' : 'kestra-rbac-authorizer.jar'
  const jarEntry = amis ? jarName : 'build/libs/' + jarName
  const hostEntry = amis ? 'host-provenance.json' : '.integration/host-provenance.json'
  const expected = {commit, jarSha256: sha256(jar), hostImage: image, hostExecutableSha256: executable}
  const sourceCi = {
    runId: 10, headSha: commit, repository,
    workflowPath: '.github/workflows/' + (amis ? 'foundation.yml' : 'build.yml'),
    event: 'push', branch: 'main', status: 'completed', conclusion: 'success'
  }
  const sourceSnapshot = Object.fromEntries(Object.entries(sourceCi).filter(([field]) => !['repository', 'workflowPath'].includes(field)))
  const provenance = {
    schemaVersion: 1, repository, commit, runId: '20', sourceCi: sourceSnapshot,
    host: {image}, jarSha256: sha256(jar)
  }
  const host = {image, sha256: executable}
  options.mutatePayload?.({provenance, host})
  const files = {[jarEntry]: options.bundleJar ?? jar.toString(), [hostEntry]: JSON.stringify(host)}
  if (amis) files['release-provenance.json'] = JSON.stringify(provenance)
  files['reports/retained.json'] = '{"synthetic":true}'
  const zip = execFileSync('python3', ['-c', zipScript, JSON.stringify({files, jarEntry, fault: options.zipFault ?? ''})], {stdio: ['pipe', 'pipe', 'pipe']})
  const manifest = {
    schemaVersion: 1, repository, commit, tagName: 'commit-' + commit, sourceCi,
    sourceCiEvidence: {headSha: commit, status: 'completed', conclusion: 'success',
      url: `https://github.com/${repository}/actions/runs/10`, jobs: [{
        databaseId: 101, name: amis ? 'AMIS independent checks' : 'build', status: 'completed', conclusion: 'success',
        url: `https://github.com/${repository}/actions/runs/10/job/101`, steps: [{
          number: 1, name: 'Verify policy storage against PostgreSQL', status: 'completed', conclusion: 'success'
        }]
      }]},
    publisher: {runId: 20, headSha: commit, repository, workflowPath: '.github/workflows/publish.yml', event: 'workflow_run'},
    host: {image, executableSha256: executable}, jar: {name: jarName, sha256: sha256(jar)},
    bundle: {name: 'plugin-bundle.zip', sha256: sha256(zip), sourceArtifact: {
      id: 30, name: amis ? 'kestra-amis-apps' : 'kestra-rbac-authorizer', runId: amis ? 20 : 10, digest: 'sha256:' + sha256(zip)
    }}
  }
  options.mutateManifest?.(manifest)
  const content = {jar, bundle: zip, manifest: Buffer.from(JSON.stringify(manifest))}
  let sums = ['jar', 'bundle', 'manifest'].map(role => sha256(content[role]) + '  ' + ({jar: jarName, bundle: 'plugin-bundle.zip', manifest: 'plugin-release.json'}[role])).join('\n') + '\n'
  if (options.mutateChecksums) sums = options.mutateChecksums(sums)
  content.checksums = Buffer.from(sums)
  const names = {jar: jarName, bundle: 'plugin-bundle.zip', manifest: 'plugin-release.json', checksums: 'SHA256SUMS'}
  const locator = {id: 40, tagName: 'commit-' + commit, sourceRunId: 10, publisherRunId: options.verifierRunId ?? 20, assets: {}}
  const assets = {}
  for (const [index, role] of Object.keys(names).entries()) {
    locator.assets[role] = {id: 50 + index, name: names[role], digest: 'sha256:' + sha256(content[role])}
    assets[role] = {...locator.assets[role], size: content[role].length, state: 'uploaded'}
  }
  const release = {id: 40, tag_name: locator.tagName, draft: false, prerelease: false,
    published_at: '2026-12-01T00:00:00Z', immutable: options.immutable ?? false,
    body: 'token=UNTRUSTED_RELEASE_BODY', html_url: 'https://example.invalid/?sig=UNTRUSTED_URL'}
  const ref = {ref: 'refs/tags/' + locator.tagName, object: {type: options.annotated ? 'tag' : 'commit', sha: options.annotated ? 'd'.repeat(40) : commit}}
  const prefix = `repos/${repository}/`
  const calls = [], counts = new Map()
  const runner = async (command, args) => {
    calls.push({command, args})
    if (command === 'python3') return {stdout: execFileSync(command, args, {stdio: ['pipe', 'pipe', 'pipe']})}
    assert.equal(command, 'gh')
    assert.equal(args[0], 'api')
    assert.equal(args[args.indexOf('--hostname') + 1], 'github.com')
    const endpoint = args.at(-1)
    assert(endpoint.startsWith(prefix))
    assert(!endpoint.includes('/actions/'), 'Pinned downloads must not query Actions')
    assert(!args.includes('-X') && !args.includes('-f') && !args.includes('-F'), 'Provider must only read')
    const path = endpoint.slice(prefix.length)
    counts.set(path, (counts.get(path) ?? 0) + 1)
    if (args.includes('Accept: application/octet-stream')) {
      assert(args.includes('--allow-escape-sequences'))
      const role = Object.keys(assets).find(role => path === 'releases/assets/' + assets[role].id)
      assert(role)
      return {stdout: options.mutateBytes ? options.mutateBytes(role, content[role]) : content[role]}
    }
    let response
    if (path === 'releases/40') response = release
    else if (path === 'git/ref/tags/' + locator.tagName) response = ref
    else if (path === 'git/tags/' + 'd'.repeat(40)) response = {sha: 'd'.repeat(40), object: {type: 'commit', sha: commit}}
    else if (path === 'releases/40/assets?per_page=100&page=1') response = Object.values(assets)
    else {
      const role = Object.keys(assets).find(role => path === 'releases/assets/' + assets[role].id)
      assert(role, 'Unexpected API path')
      response = assets[role]
    }
    response = structuredClone(response)
    options.mutateResponse?.(path, response, counts.get(path))
    return {stdout: Buffer.from(JSON.stringify(response))}
  }
  return {parent, destination: join(parent, 'download'), repository, locator, expected, manifest, content, calls, runner, assets, release, ref}
}

async function select(data) {
  return downloadPluginRelease(data.repository, data.locator, data.destination, data.expected, data)
}

for (const repository of ['ai-specs/kestra-plugin-rbac', 'ai-specs/kestra-plugin-amis-apps']) {
  for (const annotated of [false, true]) {
    test('downloads and verifies retained ' + repository + ' Release with ' + (annotated ? 'annotated' : 'lightweight') + ' tag', async context => {
      const data = fixture(context, {repository, annotated})
      const result = await select(data)
      assert.equal(result.releaseDirectory, join(data.destination, 'release'))
      assert.deepEqual(readFileSync(result.jarPath), jar)
      assert.equal(statSync(result.jarPath).mode & 0o777, 0o644)
      assert.equal(statSync(result.jarAssetPath).mode & 0o777, 0o644)
      assert.deepEqual(readFileSync(result.jarAssetPath), jar)
      assert.equal(readFileSync(join(result.releaseDirectory, 'reports/retained.json'), 'utf8'), '{"synthetic":true}')
      assert.equal(result.bundleSha256, sha256(data.content.bundle))
      assert.deepEqual(result.manifest, data.manifest)
      assert.deepEqual(result.release, data.locator)
      assert.equal(result.tagCommit, commit)
      assert.equal(result.releaseMetadata.immutable, false)
      assert.equal(result.releaseMetadata.assets.bundle.size, data.content.bundle.length)
      assert(!JSON.stringify(result).includes('UNTRUSTED'))
      assert.deepEqual(JSON.parse(readFileSync(join(data.destination, 'release-download.json'))), result)
      const ghCalls = data.calls.filter(call => call.command === 'gh')
      assert.equal(ghCalls.filter(call => call.args.includes('Accept: application/octet-stream')).length, 4)
      assert(ghCalls.every(call => /\/(?:releases|git)\//.test(call.args.at(-1))))
    })
  }
}

test('idempotent later verifier retains creator manifest and performs no mutation', async context => {
  const data = fixture(context, {verifierRunId: 99, immutable: true})
  const result = await select(data)
  assert.equal(result.manifest.publisher.runId, 20)
  assert.equal(result.release.publisherRunId, 99)
  assert.equal(result.releaseMetadata.immutable, true)
  assert.deepEqual(readFileSync(result.manifestPath), data.content.manifest)
  await assert.rejects(select(data), /Plugin Release failed: inputs/)
  assert.deepEqual(readFileSync(result.manifestPath), data.content.manifest)
})

test('optional expected executable hash still requires manifest and bundle agreement', async context => {
  const data = fixture(context)
  delete data.expected.hostExecutableSha256
  assert.equal((await select(data)).manifest.host.executableSha256, executable)
})

for (const [label, mutate] of [
  ['unknown repository', data => { data.repository = 'other/plugin' }],
  ['wrong profile', data => { data.repository = 'ai-specs/kestra-plugin-rbac' }],
  ['wrong commit', data => { data.expected.commit = 'e'.repeat(40) }],
  ['wrong tag', data => { data.locator.tagName = 'commit-' + 'e'.repeat(40) }],
  ['invalid run ID', data => { data.locator.sourceRunId = '10' }],
  ['invalid verification publisher', data => { data.locator.publisherRunId = 0 }],
  ['duplicate asset ID', data => { data.locator.assets.jar.id = data.locator.assets.bundle.id }],
  ['unexpected locator field', data => { data.locator.url = 'https://example.invalid' }],
  ['invalid digest', data => { data.locator.assets.jar.digest = 'sha256:' + 'A'.repeat(64) }]
]) {
  test('rejects locator ' + label + ' before network access', async context => {
    const data = fixture(context)
    mutate(data)
    await assert.rejects(select(data))
    assert.equal(data.calls.length, 0)
  })
}

test('locator validator returns exact descriptor and rejects additional asset roles', context => {
  const data = fixture(context)
  assert.equal(validateReleaseLocator(data.locator), data.locator)
  data.locator.assets.extra = structuredClone(data.locator.assets.jar)
  assert.throws(() => validateReleaseLocator(data.locator))
})

for (const [label, mutateResponse] of [
  ['draft', (path, value) => { if (path === 'releases/40') value.draft = true }],
  ['prerelease', (path, value) => { if (path === 'releases/40') value.prerelease = true }],
  ['unpublished', (path, value) => { if (path === 'releases/40') value.published_at = null }],
  ['unknown immutability', (path, value) => { if (path === 'releases/40') delete value.immutable }],
  ['wrong Release ID', (path, value) => { if (path === 'releases/40') value.id = 41 }],
  ['wrong Release tag', (path, value) => { if (path === 'releases/40') value.tag_name = 'other' }],
  ['wrong tag target', (path, value) => { if (path.startsWith('git/ref/')) value.object.sha = 'e'.repeat(40) }],
  ['noncommit tag target', (path, value) => { if (path.startsWith('git/ref/')) value.object.type = 'tree' }],
  ['tag changed during download', (path, value, count) => { if (path.startsWith('git/ref/') && count === 2) value.object.sha = 'e'.repeat(40) }],
  ['asset API digest', (path, value) => { if (path === 'releases/assets/50') value.digest = 'sha256:' + 'e'.repeat(64) }],
  ['asset list digest', (path, value) => { if (path.includes('/assets?')) value[0].digest = 'sha256:' + 'e'.repeat(64) }],
  ['asset API ID', (path, value) => { if (path === 'releases/assets/50') value.id = 99 }],
  ['asset API name', (path, value) => { if (path === 'releases/assets/50') value.name = 'other.jar' }],
  ['asset API state', (path, value) => { if (path === 'releases/assets/50') value.state = 'new' }],
  ['asset API size', (path, value) => { if (path === 'releases/assets/50') value.size += 1 }],
  ['asset oversized', (path, value) => { if (path === 'releases/assets/50') value.size = 2 ** 30 }],
  ['asset missing', (path, value) => { if (path.includes('/assets?')) value.pop() }],
  ['asset extra', (path, value) => { if (path.includes('/assets?')) value.push({...value[0], id: 999, name: 'unexpected'}) }],
  ['asset duplicate name', (path, value) => { if (path.includes('/assets?')) value[1].name = value[0].name }]
]) {
  test('rejects live metadata ' + label, async context => {
    const data = fixture(context, {mutateResponse})
    await assert.rejects(select(data))
  })
}

test('rejects annotated tag cycle', async context => {
  const data = fixture(context, {annotated: true, mutateResponse(path, value) {
    if (path.startsWith('git/tags/')) value.object = {type: 'tag', sha: 'd'.repeat(40)}
  }})
  await assert.rejects(select(data), /tag resolution/)
})

for (const [label, mutateManifest] of [
  ['schema', manifest => { manifest.schemaVersion = 2 }],
  ['repository', manifest => { manifest.repository = 'other/plugin' }],
  ['commit', manifest => { manifest.commit = 'e'.repeat(40) }],
  ['tag', manifest => { manifest.tagName = 'other' }],
  ['source run', manifest => { manifest.sourceCi.runId = 11 }],
  ['source repository', manifest => { manifest.sourceCi.repository = 'other/plugin' }],
  ['source workflow', manifest => { manifest.sourceCi.workflowPath = '.github/workflows/other.yml' }],
  ['source commit', manifest => { manifest.sourceCi.headSha = 'e'.repeat(40) }],
  ['source event', manifest => { manifest.sourceCi.event = 'pull_request' }],
  ['source branch', manifest => { manifest.sourceCi.branch = 'other' }],
  ['source status', manifest => { manifest.sourceCi.status = 'in_progress' }],
  ['source conclusion', manifest => { manifest.sourceCi.conclusion = 'failure' }],
  ['missing source evidence', manifest => { delete manifest.sourceCiEvidence }],
  ['source evidence commit', manifest => { manifest.sourceCiEvidence.headSha = 'e'.repeat(40) }],
  ['source evidence status', manifest => { manifest.sourceCiEvidence.status = 'in_progress' }],
  ['source evidence conclusion', manifest => { manifest.sourceCiEvidence.conclusion = 'failure' }],
  ['source evidence URL', manifest => { manifest.sourceCiEvidence.url = 'https://github.com/other/plugin/actions/runs/10' }],
  ['source evidence jobs', manifest => { manifest.sourceCiEvidence.jobs = [] }],
  ['source evidence job ID', manifest => { manifest.sourceCiEvidence.jobs[0].databaseId = 0 }],
  ['source evidence duplicate jobs', manifest => { manifest.sourceCiEvidence.jobs.push(structuredClone(manifest.sourceCiEvidence.jobs[0])) }],
  ['publisher ID', manifest => { manifest.publisher.runId = 0 }],
  ['publisher repository', manifest => { manifest.publisher.repository = 'other/plugin' }],
  ['publisher commit', manifest => { manifest.publisher.headSha = 'e'.repeat(40) }],
  ['publisher workflow', manifest => { manifest.publisher.workflowPath = '.github/workflows/other.yml' }],
  ['publisher event', manifest => { manifest.publisher.event = 'push' }],
  ['publisher success claim', manifest => { manifest.publisher.conclusion = 'success' }],
  ['host image', manifest => { manifest.host.image = 'wrong' }],
  ['host executable', manifest => { manifest.host.executableSha256 = 'e'.repeat(64) }],
  ['jar hash', manifest => { manifest.jar.sha256 = 'e'.repeat(64) }],
  ['jar name', manifest => { manifest.jar.name = 'other.jar' }],
  ['bundle digest', manifest => { manifest.bundle.sha256 = 'e'.repeat(64) }],
  ['source artifact run', manifest => { manifest.bundle.sourceArtifact.runId = 99 }],
  ['source artifact digest', manifest => { manifest.bundle.sourceArtifact.digest = 'sha256:' + 'e'.repeat(64) }]
]) {
  test('rejects independently hashed manifest ' + label, async context => {
    const data = fixture(context, {mutateManifest})
    await assert.rejects(select(data), /manifest/)
  })
}

for (const [label, mutatePayload] of [
  ['host image', ({host}) => { host.image = 'wrong' }],
  ['host executable', ({host}) => { host.sha256 = 'e'.repeat(64) }],
  ['source CI snapshot', ({provenance}) => { provenance.sourceCi.runId = 99 }],
  ['creator publisher', ({provenance}) => { provenance.runId = '99' }],
  ['source commit', ({provenance}) => { provenance.commit = 'e'.repeat(40) }],
  ['source repository', ({provenance}) => { provenance.repository = 'other/plugin' }],
  ['jar hash', ({provenance}) => { provenance.jarSha256 = 'e'.repeat(64) }]
]) {
  test('rejects bundle ' + label, async context => {
    const data = fixture(context, {mutatePayload})
    await assert.rejects(select(data), /bundle identity/)
  })
}

test('rejects a different ZIP jar even when its bundle digest is pinned', async context => {
  const data = fixture(context, {bundleJar: 'DIFFERENT JAR'})
  await assert.rejects(select(data), /bundle identity/)
})

for (const role of ['jar', 'bundle', 'manifest', 'checksums']) {
  test('rejects actual downloaded ' + role + ' digest with unchanged size', async context => {
    const data = fixture(context, {mutateBytes(selected, bytes) {
      if (selected !== role) return bytes
      const altered = Buffer.from(bytes)
      altered[0] ^= 1
      return altered
    }})
    await assert.rejects(select(data), /asset download/)
  })
}

test('rejects actual downloaded asset length', async context => {
  const data = fixture(context, {mutateBytes(role, bytes) { return role === 'bundle' ? bytes.subarray(1) : bytes }})
  await assert.rejects(select(data), /asset download/)
})

for (const [label, mutateChecksums] of [
  ['wrong digest', sums => sums.replace(/^[a-f0-9]{64}/, 'e'.repeat(64))],
  ['missing entry', sums => sums.split('\n').slice(1).join('\n')],
  ['duplicate entry', sums => sums.split('\n')[0] + '\n' + sums.split('\n')[0] + '\n' + sums.split('\n')[2] + '\n'],
  ['unsafe name', sums => sums.replace('plugin-bundle.zip', '../plugin-bundle.zip')]
]) {
  test('rejects pinned SHA256SUMS with ' + label, async context => {
    const data = fixture(context, {mutateChecksums})
    await assert.rejects(select(data), /checksums/)
  })
}

for (const zipFault of ['traversal', 'absolute', 'backslash', 'colon', 'reserved', 'trailing-dot', 'duplicate', 'case-alias', 'unicode-alias', 'implicit-directory-alias', 'file-as-directory', 'symlink', 'device', 'oversize', 'encrypted', 'crc']) {
  test('rejects verified ZIP containing ' + zipFault, async context => {
    const data = fixture(context, {zipFault})
    await assert.rejects(select(data), /bundle extraction/)
  })
}

test('rejects output with symlink ancestry before download', async context => {
  const data = fixture(context)
  symlinkSync(data.parent, join(data.parent, 'link'), 'dir')
  data.destination = join(data.parent, 'link', 'download')
  await assert.rejects(select(data), /inputs/)
  assert.equal(data.calls.length, 0)
})

test('raw external errors and signed URLs never escape the provider', async context => {
  const data = fixture(context)
  data.runner = async () => { throw new Error('token=SYNTHETIC_SECRET https://example.invalid/?sig=SYNTHETIC_SIGNED_URL') }
  await assert.rejects(select(data), error => {
    assert.equal(error.message, 'Plugin Release failed: release metadata')
    assert(!String(error.stack).includes('SYNTHETIC'))
    assert.equal(error.cause, undefined)
    return true
  })
})

test('CLI rejects invalid local input with sanitized stderr and empty stdout', context => {
  const data = fixture(context)
  const locatorPath = join(data.parent, 'locator.json'), expectedPath = join(data.parent, 'expected.json')
  writeFileSync(locatorPath, '{"token":"SYNTHETIC_CLI_SECRET"')
  writeFileSync(expectedPath, JSON.stringify(data.expected))
  const result = spawnSync(process.execPath, [resolve('scripts/plugin-release.mjs'), data.repository, locatorPath, data.destination, expectedPath], {encoding: 'utf8'})
  assert.equal(result.status, 1)
  assert.equal(result.stdout, '')
  assert(!result.stderr.includes('SYNTHETIC_CLI_SECRET'))
  assert.match(result.stderr, /Plugin Release download failed/)
})

test('CLI emits exactly one verified JSON result using binary gh assets and no Actions endpoints', context => {
  const data = fixture(context)
  const commandDirectory = join(data.parent, 'commands')
  mkdirSync(commandDirectory)
  const prefix = `repos/${data.repository}/`
  const responses = {
    [prefix + 'releases/40']: data.release,
    [prefix + 'releases/40/assets?per_page=100&page=1']: Object.values(data.assets),
    [prefix + 'git/ref/tags/' + data.locator.tagName]: data.ref
  }
  for (const [role, asset] of Object.entries(data.assets)) {
    responses[prefix + 'releases/assets/' + asset.id] = asset
    writeFileSync(join(commandDirectory, String(asset.id)), data.content[role])
  }
  writeFileSync(join(commandDirectory, 'responses.json'), JSON.stringify(responses))
  const fakeGh = `#!${process.execPath}
const fs=require('node:fs'),path=require('node:path');
const endpoint=process.argv.at(-1);
if(endpoint.includes('/actions/'))process.exit(2);
if(process.argv.includes('Accept: application/octet-stream')) {
 process.stdout.write(fs.readFileSync(path.join(__dirname,endpoint.split('/').at(-1))));
} else {
 const data=JSON.parse(fs.readFileSync(path.join(__dirname,'responses.json')));
 if(!Object.hasOwn(data,endpoint))process.exit(3);
 process.stdout.write(JSON.stringify(data[endpoint]));
}
`
  writeFileSync(join(commandDirectory, 'gh'), fakeGh, {mode: 0o700})
  const locatorPath = join(data.parent, 'locator.json'), expectedPath = join(data.parent, 'expected.json')
  writeFileSync(locatorPath, JSON.stringify(data.locator))
  writeFileSync(expectedPath, JSON.stringify(data.expected))
  const result = spawnSync(process.execPath, [resolve('scripts/plugin-release.mjs'), data.repository, locatorPath, data.destination, expectedPath], {
    encoding: 'utf8', env: {...process.env, PATH: commandDirectory + ':' + process.env.PATH}, timeout: 30000
  })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stderr, '')
  const selected = JSON.parse(result.stdout)
  assert.deepEqual(selected.release, data.locator)
  assert.deepEqual(readFileSync(selected.jarPath), jar)
  assert(!result.stdout.includes('UNTRUSTED'))
})
