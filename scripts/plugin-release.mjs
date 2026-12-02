import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {chmodSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs'
import {dirname, join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {artifactRunner} from './plugin-actions-artifact.mjs'

const profiles = {
  'ai-specs/kestra-plugin-rbac': {
    jar: 'kestra-rbac-authorizer.jar', jarEntry: 'build/libs/kestra-rbac-authorizer.jar',
    hostEntry: '.integration/host-provenance.json', workflow: '.github/workflows/build.yml',
    artifact: 'kestra-rbac-authorizer', artifactRun: 'sourceCi'
  },
  'ai-specs/kestra-plugin-amis-apps': {
    jar: 'kestra-amis-apps.jar', jarEntry: 'kestra-amis-apps.jar',
    hostEntry: 'host-provenance.json', workflow: '.github/workflows/foundation.yml',
    artifact: 'kestra-amis-apps', artifactRun: 'publisher'
  }
}
const hex = /^[a-f0-9]{64}$/, commit40 = /^[a-f0-9]{40}$/
const hostImage = /^ghcr\.io\/ai-specs\/kestra-overlay@sha256:[a-f0-9]{64}$/
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const positive = value => Number.isSafeInteger(value) && value > 0
const assetNames = jar => ({jar, bundle: 'plugin-bundle.zip', manifest: 'plugin-release.json', checksums: 'SHA256SUMS'})
const limits = {jar: 256 * 1024 * 1024, bundle: 512 * 1024 * 1024, manifest: 1024 * 1024, checksums: 65536}

function keys(value, expected) {
  assert(value && typeof value === 'object' && !Array.isArray(value), 'Object required')
  assert.deepEqual(Object.keys(value).sort(), [...expected].sort(), 'Unexpected object fields')
}

export function validateReleaseLocator(locator) {
  keys(locator, ['id', 'tagName', 'sourceRunId', 'publisherRunId', 'assets'])
  for (const field of ['id', 'sourceRunId', 'publisherRunId']) assert(positive(locator[field]), 'Positive Release/run ID required')
  assert(typeof locator.tagName === 'string' && /^commit-[a-f0-9]{40}$/.test(locator.tagName), 'Exact commit tag required')
  keys(locator.assets, ['jar', 'bundle', 'manifest', 'checksums'])
  const names = assetNames(locator.assets.jar?.name)
  assert(Object.values(profiles).some(profile => profile.jar === names.jar), 'Known plugin jar required')
  const ids = new Set()
  for (const [role, asset] of Object.entries(locator.assets)) {
    keys(asset, ['id', 'name', 'digest'])
    assert(positive(asset.id) && !ids.has(asset.id), 'Unique positive asset ID required')
    ids.add(asset.id)
    assert.equal(asset.name, names[role], 'Unexpected asset name')
    assert(typeof asset.digest === 'string' && /^sha256:[a-f0-9]{64}$/.test(asset.digest), 'SHA-256 asset digest required')
  }
  return locator
}

function validateManifest(manifest, repository, locator, expected, profile) {
  keys(manifest, ['schemaVersion', 'repository', 'commit', 'tagName', 'sourceCi', 'sourceCiEvidence', 'publisher', 'host', 'jar', 'bundle'])
  assert.equal(manifest.schemaVersion, 1, 'Manifest schema differs')
  assert.equal(manifest.repository, repository, 'Manifest repository differs')
  assert.equal(manifest.commit, expected.commit, 'Manifest commit differs')
  assert.equal(manifest.tagName, locator.tagName, 'Manifest tag differs')
  assert.deepEqual(manifest.sourceCi, {
    runId: locator.sourceRunId, headSha: expected.commit, repository,
    workflowPath: profile.workflow, event: 'push', branch: 'main', status: 'completed', conclusion: 'success'
  }, 'Manifest source CI snapshot differs')
  const evidence = manifest.sourceCiEvidence
  keys(evidence, ['headSha', 'status', 'conclusion', 'url', 'jobs'])
  assert.equal(evidence.headSha, expected.commit, 'Source evidence commit differs')
  assert.equal(evidence.status, 'completed', 'Source evidence incomplete')
  assert.equal(evidence.conclusion, 'success', 'Source evidence unsuccessful')
  assert.equal(evidence.url, `https://github.com/${repository}/actions/runs/${locator.sourceRunId}`, 'Source evidence URL differs')
  assert(Array.isArray(evidence.jobs) && evidence.jobs.length > 0, 'Source job evidence required')
  const jobIds = new Set()
  for (const job of evidence.jobs) {
    assert(job && typeof job === 'object' && !Array.isArray(job) && positive(job.databaseId), 'Positive source job databaseId required')
    assert(!jobIds.has(job.databaseId), 'Duplicate source job evidence')
    jobIds.add(job.databaseId)
  }
  keys(manifest.publisher, ['runId', 'headSha', 'repository', 'workflowPath', 'event'])
  assert(positive(manifest.publisher.runId), 'Positive manifest publisher ID required')
  assert.deepEqual(manifest.publisher, {
    runId: manifest.publisher.runId, headSha: expected.commit, repository,
    workflowPath: '.github/workflows/publish.yml', event: 'workflow_run'
  }, 'Manifest publisher identity differs')
  keys(manifest.host, ['image', 'executableSha256'])
  assert.equal(manifest.host.image, expected.hostImage, 'Manifest compilation host differs')
  assert(typeof manifest.host.executableSha256 === 'string' && hex.test(manifest.host.executableSha256), 'Host executable SHA-256 required')
  if (expected.hostExecutableSha256 !== undefined) assert.equal(manifest.host.executableSha256, expected.hostExecutableSha256, 'Host executable SHA-256 differs')
  assert.deepEqual(manifest.jar, {name: profile.jar, sha256: expected.jarSha256}, 'Manifest jar differs')
  keys(manifest.bundle, ['name', 'sha256', 'sourceArtifact'])
  assert.equal(manifest.bundle.name, 'plugin-bundle.zip', 'Manifest bundle name differs')
  assert.equal('sha256:' + manifest.bundle.sha256, locator.assets.bundle.digest, 'Manifest bundle digest differs')
  const artifact = manifest.bundle.sourceArtifact
  keys(artifact, ['id', 'name', 'runId', 'digest'])
  assert(positive(artifact.id), 'Positive source artifact ID required')
  assert.equal(artifact.name, profile.artifact, 'Source artifact name differs')
  assert.equal(artifact.runId, manifest[profile.artifactRun].runId, 'Source artifact run differs')
  assert.equal(artifact.digest, locator.assets.bundle.digest, 'Source artifact digest differs')
}

const extractor = `import os,pathlib,stat,sys,unicodedata,zipfile
archive,destination=map(pathlib.Path,sys.argv[1:])
with zipfile.ZipFile(archive) as source:
 entries=source.infolist(); paths={}; explicit=set(); total=0
 assert entries and len(entries)<=100000, 'Invalid archive entry count'
 for entry in entries:
  name=entry.filename; parts=name.rstrip('/').split('/')
  assert name==entry.orig_filename and name and len(name.encode('utf-8'))<=4096 and len(parts)<=128, 'Invalid archive path'
  assert not name.startswith('/') and chr(92) not in name and ':' not in name and all(component not in ('','.','..') for component in parts), 'Unsafe archive path'
  assert all(len(component.encode('utf-8'))<=255 and not component.endswith((' ','.')) and not any(ord(character)<32 or ord(character)==127 for character in component) for component in parts), 'Unsafe path component'
  reserved={'con','prn','aux','nul',*('com'+str(number) for number in range(1,10)),*('lpt'+str(number) for number in range(1,10))}
  assert not any(component.split('.')[0].casefold() in reserved for component in parts), 'Reserved path component'
  for count in range(1,len(parts)+1):
   original='/'.join(parts[:count]); normalized=unicodedata.normalize('NFC',original).casefold()
   kind='directory' if count<len(parts) or entry.is_dir() else 'file'
   assert normalized not in paths or paths[normalized]==(original,kind), 'Conflicting archive path'
   paths[normalized]=(original,kind)
  assert normalized not in explicit, 'Duplicate archive path'
  explicit.add(normalized)
  mode=stat.S_IFMT(entry.external_attr>>16)
  assert mode in (0,stat.S_IFDIR if entry.is_dir() else stat.S_IFREG), 'Non-regular archive entry'
  assert not entry.flag_bits&1, 'Encrypted archive entry'
  assert entry.file_size>=0 and entry.file_size<=512*1024**2, 'Archive file size limit exceeded'
  assert not entry.is_dir() or entry.file_size==0, 'Directory contains bytes'
  total+=entry.file_size
  assert total<=2*1024**3, 'Archive unpacked size limit exceeded'
 destination.mkdir(mode=0o700)
 actual=0
 for entry in entries:
  target=destination.joinpath(*entry.filename.rstrip('/').split('/'))
  if entry.is_dir():
   target.mkdir(parents=True,exist_ok=True,mode=0o700)
   continue
  target.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
  flags=os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,'O_NOFOLLOW',0)
  with source.open(entry) as incoming, os.fdopen(os.open(target,flags,0o600),'wb') as outgoing:
   written=0
   while True:
    chunk=incoming.read(1024*1024)
    if not chunk: break
    written+=len(chunk);actual+=len(chunk)
    assert written<=entry.file_size and actual<=2*1024**3, 'Actual unpacked size limit exceeded'
    outgoing.write(chunk)
   assert written==entry.file_size, 'Archive file size differs'
`

function regularBytes(path, maximum) {
  const info = lstatSync(path)
  assert(info.isFile() && !info.isSymbolicLink() && info.size <= maximum, 'Bounded regular file required')
  assert.equal(realpathSync(path), path, 'Symlink file ancestry forbidden')
  return readFileSync(path)
}

export async function downloadPluginRelease(repository, locator, destination, expected, {runner = artifactRunner} = {}) {
  let phase = 'inputs'
  try {
    const profile = Object.hasOwn(profiles, repository) ? profiles[repository] : undefined
    assert(profile, 'Known plugin repository required')
    validateReleaseLocator(locator)
    assert(expected && typeof expected.commit === 'string' && commit40.test(expected.commit), 'Exact expected commit required')
    assert(typeof expected.jarSha256 === 'string' && hex.test(expected.jarSha256), 'Expected jar SHA-256 required')
    assert(typeof expected.hostImage === 'string' && hostImage.test(expected.hostImage), 'Expected immutable host required')
    if (expected.hostExecutableSha256 !== undefined) assert(typeof expected.hostExecutableSha256 === 'string' && hex.test(expected.hostExecutableSha256), 'Expected host executable SHA-256 invalid')
    assert.equal(locator.tagName, 'commit-' + expected.commit, 'Locator tag differs')
    assert.equal(locator.assets.jar.name, profile.jar, 'Locator plugin jar differs')
    const area = resolve(destination)
    assert.equal(realpathSync(dirname(area)), dirname(area), 'Symlink output parent forbidden')
    mkdirSync(area, {mode: 0o700})
    const assetDirectory = join(area, 'assets')
    mkdirSync(assetDirectory, {mode: 0o700})
    const api = async (path, binary = false) => {
      const args = ['api', '--hostname', 'github.com']
      if (binary) args.push('--allow-escape-sequences', '-H', 'Accept: application/octet-stream')
      args.push(`repos/${repository}/${path}`)
      const result = await runner('gh', args)
      if (binary) {
        assert(Buffer.isBuffer(result.stdout), 'Binary asset bytes required')
        return result.stdout
      }
      return JSON.parse(String(result.stdout))
    }
    phase = 'release metadata'
    const release = await api(`releases/${locator.id}`)
    assert.equal(release.id, locator.id, 'Release ID differs')
    assert.equal(release.tag_name, locator.tagName, 'Release tag differs')
    assert.equal(release.draft, false, 'Draft release forbidden')
    assert.equal(release.prerelease, false, 'Prerelease forbidden')
    assert(typeof release.published_at === 'string' && Number.isFinite(Date.parse(release.published_at)), 'Published release required')
    assert(typeof release.immutable === 'boolean', 'Actual release immutability state required')
    phase = 'tag resolution'
    const resolveTag = async () => {
      const ref = await api(`git/ref/tags/${locator.tagName}`)
      assert.equal(ref.ref, 'refs/tags/' + locator.tagName, 'Git ref differs')
      let object = ref.object
      const visited = new Set()
      for (let depth = 0; depth < 16; depth++) {
        assert(object && typeof object.sha === 'string' && commit40.test(object.sha), 'Git object SHA invalid')
        if (object.type === 'commit') {
          assert.equal(object.sha, expected.commit, 'Git tag commit differs')
          return object.sha
        }
        assert.equal(object.type, 'tag', 'Git tag must resolve to commit')
        assert(!visited.has(object.sha), 'Git tag cycle forbidden')
        visited.add(object.sha)
        const tag = await api(`git/tags/${object.sha}`)
        assert.equal(tag.sha, object.sha, 'Git tag object differs')
        object = tag.object
      }
      throw new Error('Git tag depth limit exceeded')
    }
    const tagCommit = await resolveTag()
    phase = 'asset metadata'
    const assets = await api(`releases/${locator.id}/assets?per_page=100&page=1`)
    assert(Array.isArray(assets), 'Release asset list required')
    assert.equal(assets.length, 4, 'Exactly four Release assets required')
    const metadata = {}, bytes = {}
    for (const [role, pinned] of Object.entries(locator.assets)) {
      const matches = assets.filter(asset => asset.id === pinned.id && asset.name === pinned.name)
      assert.equal(matches.length, 1, 'Unique pinned Release asset required')
      assert.equal(assets.filter(asset => asset.name === pinned.name).length, 1, 'Duplicate Release asset name')
      const live = await api(`releases/assets/${pinned.id}`)
      for (const item of [matches[0], live]) {
        assert.equal(item.id, pinned.id, 'Asset ID differs')
        assert.equal(item.name, pinned.name, 'Asset name differs')
        assert.equal(item.digest, pinned.digest, 'Asset API digest differs')
        assert.equal(item.state, 'uploaded', 'Asset not uploaded')
        assert(positive(item.size) && item.size <= limits[role], 'Asset size limit exceeded or missing')
      }
      assert.equal(matches[0].size, live.size, 'Asset API size differs')
      metadata[role] = {id: live.id, name: live.name, digest: live.digest, size: live.size, state: live.state}
    }
    phase = 'asset download'
    for (const [role, pinned] of Object.entries(locator.assets)) {
      bytes[role] = await api(`releases/assets/${pinned.id}`, true)
      assert.equal(bytes[role].length, metadata[role].size, 'Downloaded asset size differs')
      assert.equal('sha256:' + sha256(bytes[role]), pinned.digest, 'Downloaded asset SHA-256 differs')
      writeFileSync(join(assetDirectory, pinned.name), bytes[role], {mode: 0o600, flag: 'wx'})
    }
    phase = 'manifest'
    const manifest = JSON.parse(bytes.manifest.toString('utf8'))
    validateManifest(manifest, repository, locator, expected, profile)
    assert.equal(sha256(bytes.jar), expected.jarSha256, 'Jar asset differs from expected hash')
    phase = 'checksums'
    const checksums = new Map()
    const lines = bytes.checksums.toString('utf8').replace(/\r?\n$/, '').split(/\r?\n/)
    assert.equal(lines.length, 3, 'Exactly three SHA256SUMS entries required')
    for (const line of lines) {
      const match = /^([a-f0-9]{64}) [ *]([A-Za-z0-9._-]+)$/.exec(line)
      assert(match && !checksums.has(match[2]), 'Invalid or duplicate SHA256SUMS entry')
      checksums.set(match[2], match[1])
    }
    for (const role of ['jar', 'bundle', 'manifest']) assert.equal(checksums.get(locator.assets[role].name), sha256(bytes[role]), 'SHA256SUMS differs')
    phase = 'bundle extraction'
    const releaseDirectory = join(area, 'release')
    await runner('python3', ['-c', extractor, join(assetDirectory, 'plugin-bundle.zip'), releaseDirectory])
    phase = 'bundle identity'
    const jarPath = join(releaseDirectory, profile.jarEntry)
    assert(regularBytes(jarPath, limits.jar).equals(bytes.jar), 'Bundle jar differs from jar asset')
    const host = JSON.parse(regularBytes(join(releaseDirectory, profile.hostEntry), limits.manifest).toString('utf8'))
    assert.equal(host.image, manifest.host.image, 'Bundle compilation image differs')
    assert.equal(host.sha256, manifest.host.executableSha256, 'Bundle host executable SHA-256 differs')
    if (repository === 'ai-specs/kestra-plugin-amis-apps') {
      const provenance = JSON.parse(regularBytes(join(releaseDirectory, 'release-provenance.json'), limits.manifest).toString('utf8'))
      assert.equal(provenance.repository, repository, 'Bundle provenance repository differs')
      assert.equal(provenance.commit, expected.commit, 'Bundle provenance commit differs')
      assert.equal(String(provenance.runId), String(manifest.publisher.runId), 'Bundle creator publisher differs')
      assert.equal(provenance.jarSha256, expected.jarSha256, 'Bundle provenance jar differs')
      assert.equal(provenance.host?.image, expected.hostImage, 'Bundle provenance host differs')
      for (const field of ['runId', 'headSha', 'event', 'branch', 'status', 'conclusion']) assert.equal(provenance.sourceCi?.[field], manifest.sourceCi[field], 'Bundle source CI snapshot differs')
    }
    phase = 'final tag resolution'
    await resolveTag()
    const releaseMetadata = {
      id: release.id, tag_name: release.tag_name, draft: release.draft, prerelease: release.prerelease,
      published_at: release.published_at, immutable: release.immutable, assets: metadata
    }
    chmodSync(jarPath, 0o644)
    chmodSync(join(assetDirectory, profile.jar), 0o644)
    const result = {
      releaseDirectory, jarPath, jarSha256: expected.jarSha256, manifest, release: structuredClone(locator), releaseMetadata,
      tagCommit, bundleSha256: sha256(bytes.bundle), manifestSha256: sha256(bytes.manifest), checksumsSha256: sha256(bytes.checksums),
      jarAssetPath: join(assetDirectory, profile.jar), manifestPath: join(assetDirectory, 'plugin-release.json')
    }
    writeFileSync(join(area, 'release-download.json'), JSON.stringify(result, null, 2) + '\n', {mode: 0o600, flag: 'wx'})
    return result
  } catch {
    throw new Error('Plugin Release failed: ' + phase)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    assert.equal(process.argv.length, 6, 'Release CLI arguments required')
    const [repository, locatorPath, destination, expectedPath] = process.argv.slice(2)
    const locator = JSON.parse(regularBytes(resolve(locatorPath), limits.manifest).toString('utf8'))
    const expected = JSON.parse(regularBytes(resolve(expectedPath), limits.manifest).toString('utf8'))
    console.log(JSON.stringify(await downloadPluginRelease(repository, locator, destination, expected)))
  } catch {
    console.error('Plugin Release download failed; check the pinned descriptor, published assets and GitHub access')
    process.exitCode = 1
  }
}
