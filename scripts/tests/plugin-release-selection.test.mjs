import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'

test('plugin Actions selectors retain source, ZIP digest and safe extraction regressions', () => {
  for (const pattern of ['test_amis_release_selection.py', 'test_plugin_actions_selection.py', 'test_persistent_release_selection.py']) {
    const result = spawnSync('python3', ['-m', 'unittest', 'discover', '-s', 'scripts/tests', '-p', pattern, '-v'], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']})
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stderr, /Ran [1-9][0-9]* tests?/, 'Selector regression suite must actually execute')
  }
})
