import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const hash = data => createHash('sha256').update(data).digest('hex');
function sorted(value) {
  if (Array.isArray(value)) return value.map(sorted);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])]));
  }
  return value;
}
function inputs(directory) {
  const manifest = JSON.parse(readFileSync(resolve(root, directory, 'package.json')));
  // Both installs use npm ci --ignore-scripts. All other manifest fields are inputs.
  delete manifest.scripts;
  return [sorted(manifest), hash(readFileSync(resolve(root, directory, 'package-lock.json')))];
}
const fingerprint = hash(JSON.stringify([inputs('.'), inputs('scripts/ci-toolchain/browser-client')]));
const [mode, tools, image] = process.argv.slice(2);
if (mode === 'fingerprint') console.log(fingerprint);
else if (mode === 'verify') {
  const legacy = new Set([
    'sha256:f3bb4a7be0a172c0391c3711eb05b84f450f9dfdc871bd8ca654d98c50e6e95e',
    'sha256:40de73c0b87fdd61246245dd7c352bc0ab3df14a05dad83b972a58ca155d9695',
  ]);
  if (legacy.has(image?.split('@')[1])) {
    assert.equal(fingerprint, 'b72e8d6c5ee2bf36c44247c8522fb7a95f5ad2e2b3a5f7d421208d0ebb911a18', 'Legacy image npm inputs changed; publish a new toolchain');
    const old = readFileSync(resolve(tools, 'root-lock.sha256'), 'utf8');
    assert.equal(old.trim().split('\n')[1]?.split(/\s+/)[0], inputs('.')[1], 'Legacy root npm lock mismatch');
  } else {
    assert.equal(readFileSync(resolve(tools, 'npm-inputs.sha256'), 'utf8').trim(), fingerprint,
      'Toolchain npm inputs changed; publish a new toolchain');
  }
} else throw new Error('Expected fingerprint or verify');
