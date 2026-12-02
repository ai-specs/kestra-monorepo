import assert from 'node:assert/strict'
import {downloadPluginRelease} from './plugin-release.mjs'
import {validateAmisPublishedRelease} from './amis-apps-release.mjs'

export async function download(release, destination, expected, {runner, releaseReader = validateAmisPublishedRelease} = {}) {
  const result = await downloadPluginRelease('ai-specs/kestra-plugin-amis-apps', release, destination, {
    commit: expected.amisCommit, jarSha256: expected.jarSha256,
    hostImage: expected.hostImage, hostExecutableSha256: expected.hostExecutableSha256
  }, {runner})
  assert.equal(result.jarSha256, expected.jarSha256)
  const audit = await releaseReader(result.releaseDirectory, structuredClone(expected))
  return {...result, audit}
}
