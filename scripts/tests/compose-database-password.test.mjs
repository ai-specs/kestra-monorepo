import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import YAML from 'yaml'

const cwd = fileURLToPath(new URL('../../', import.meta.url))
test('Compose passes identical password bytes without interpolating them into nested YAML', () => {
  for (const password of ['fixture # suffix', 'fixture: value', '[false]', 'null', '"quoted"']) {
    const result = JSON.parse(execFileSync('docker', ['compose', '--env-file', '.env.example', 'config', '--format', 'json'], {
      cwd, env: {...process.env, POSTGRES_PASSWORD: password, KESTRA_OIDC_UI_CLIENT_SECRET: 'test-only'}, encoding: 'utf8'
    }))
    const {postgres, kestra} = result.services
    assert.ok(postgres.environment.POSTGRES_PASSWORD === password)
    assert.ok(kestra.environment.DATASOURCES_POSTGRES_PASSWORD === password)
    assert.equal(Object.hasOwn(YAML.parse(kestra.environment.KESTRA_CONFIGURATION).datasources.postgres, 'password'), false)
  }
})
