"""Download a successful independent plugin release matching the root gitlinks."""
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import re
import stat
import zipfile
import unicodedata
import time
import argparse


def checked_output(args, binary=False):
    for attempt in range(3):
        try:
            options = {'stderr': subprocess.PIPE, 'timeout': 1200}
            if not binary:
                options['text'] = True
            return subprocess.check_output(args, **options)
        except subprocess.CalledProcessError as failure:
            transient = args[0] == 'gh' and re.search(r'EOF|ETIMEDOUT|ECONNRESET|TLS handshake timeout|502 Bad Gateway|503 Service Unavailable', str(failure.stderr), re.I)
            if not transient or attempt == 2:
                raise RuntimeError(f'{args[0]} command failed; check access and connectivity') from None
            time.sleep(attempt + 1)
        except (subprocess.SubprocessError, OSError):
            raise RuntimeError(f'{args[0]} command failed; check access and connectivity') from None


def command(*args):
    return checked_output(args).strip()


def api(path):
    return json.loads(command('gh', 'api', path))


def pages(path, key):
    items = []
    for page in range(1, 1001):
        response = api(path + ('&' if '?' in path else '?') + f'per_page=100&page={page}')
        rows = response[key]
        items.extend(rows)
        if len(items) >= response.get('total_count', len(items)) or len(rows) < 100:
            return items
    raise AssertionError('API pagination limit exceeded')


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('output', type=Path)
parser.add_argument('--release-selection', type=Path)
parser.add_argument('--legacy-actions', action='store_true')
arguments = parser.parse_args()
assert not (arguments.release_selection and arguments.legacy_actions), 'Choose one delivery channel'
root = Path(__file__).resolve().parent.parent
selection_path = arguments.release_selection or root / 'deployment/amis-apps-release.json'
release_selection = None
if arguments.release_selection:
    assert selection_path.is_file(), 'Explicit Release selection file missing'
if not arguments.legacy_actions and selection_path.is_file():
    configured = json.loads(selection_path.read_text())
    if 'rbacRelease' in configured:
        assert isinstance(configured['rbacRelease'], dict) and configured['rbacRelease'], 'Pinned RBAC Release required'
        release_selection = configured
    elif arguments.release_selection:
        raise AssertionError('Pinned RBAC Release required')
output = arguments.output.resolve()
output.mkdir(parents=True, exist_ok=True)
evidence = {}


def verify_plugin_payload(destination, repository):
    jar = destination / 'build/libs/kestra-rbac-authorizer.jar'
    actual = hashlib.sha256(jar.read_bytes()).hexdigest()
    provenance = json.loads((destination / '.integration/host-provenance.json').read_text())
    assert provenance['image'] == (output / 'image').read_text().strip(), 'Published plugin compilation image differs from deployment'
    for directory in ['.evidence/unit/results', '.evidence/postgres/results', '.evidence/lifecycle/results']:
        assert list((destination / directory).glob('*.xml')), f'Missing downloaded {directory}'
    for script, directory in [
        ('check-application-project-tests.py', '.evidence/unit/results'),
        ('check-policy-tests.py', '.evidence/postgres/results'),
        ('check-declaration-upgrade-tests.py', '.evidence/postgres/results'),
        ('check-lifecycle-tests.py', '.evidence/lifecycle/results'),
    ]:
        extra = [str(destination / '.integration/host-provenance.json')] if script == 'check-lifecycle-tests.py' else []
        command(sys.executable, str(root / repository / 'scripts' / script), str(destination / directory), *extra)
    return actual


for name, repository in [('overlay', 'kestra-overlay'), ('plugin', 'kestra-plugin-rbac')]:
    assert Path(command('git', '-C', str(root / repository), 'rev-parse', '--show-toplevel')).resolve() == (root / repository).resolve(), 'Independent submodule checkout required'
    commit = command('git', '-C', str(root / repository), 'rev-parse', 'HEAD')
    if name == 'plugin' and release_selection:
        assert release_selection['rbacCommit'] == commit, 'Release source differs from gitlink'
        image = (output / 'image').read_text().strip()
        assert release_selection['hostImage'] == image, 'Release selection host differs'
        locator_file = output / 'rbac-release-locator.json'
        expected_file = output / 'rbac-release-expected.json'
        for path in [locator_file, expected_file]:
            assert not path.exists(), 'Do not reuse earlier Release inputs'
        locator_file.write_text(json.dumps(release_selection['rbacRelease']))
        expected_file.write_text(json.dumps({
            'commit': commit, 'jarSha256': release_selection['rbacJarSha256'], 'hostImage': image,
            'hostExecutableSha256': release_selection['hostExecutableSha256'],
        }))
        area = output / 'plugin-release'
        downloaded = json.loads(command('node', str(root / 'scripts/plugin-release.mjs'),
                                        'ai-specs/kestra-plugin-rbac', str(locator_file), str(area), str(expected_file)))
        manifest = downloaded['manifest']
        payload = Path(downloaded['releaseDirectory']).resolve()
        assert payload.is_relative_to(area.resolve()) and payload.is_dir(), 'Release payload escapes download'
        destination = output / 'plugin-artifact'
        assert not destination.exists(), 'Do not reuse an earlier plugin payload'
        payload.rename(destination)
        evidence.update({
            'pluginRunId': manifest['sourceCi']['runId'],
            'pluginArtifactId': manifest['bundle']['sourceArtifact']['id'],
            'pluginArtifactDigest': manifest['bundle']['sourceArtifact']['digest'],
            'pluginRelease': downloaded['release'], 'pluginReleaseManifest': manifest,
            'pluginSourceCiEvidence': manifest['sourceCiEvidence'],
            'pluginReleaseId': downloaded['release']['id'],
            'pluginBundleAssetId': downloaded['release']['assets']['bundle']['id'],
            'pluginHostExecutableSha256': release_selection['hostExecutableSha256'],
            'jarSha256': verify_plugin_payload(destination, repository),
        })
        assert evidence['jarSha256'] == release_selection['rbacJarSha256'], 'Release jar differs'
        continue
    runs = pages(f'repos/ai-specs/{repository}/actions/runs?head_sha={commit}&status=success', 'workflow_runs')
    workflow = '.github/workflows/' + ('overlay.yml' if name == 'overlay' else 'build.yml')
    runs = [run for run in runs if run['head_sha'] == commit and run['event'] == 'push'
            and run['head_branch'] == 'main' and run['status'] == 'completed' and run['conclusion'] == 'success'
            and run.get('head_repository', {}).get('full_name') == f'ai-specs/{repository}'
            and run.get('path') == workflow]
    assert runs, f'No successful published {name} CI for gitlink {commit}; inspect the actual failed run'
    run = max(runs, key=lambda item: item['id'])
    evidence[name + 'RunId'] = run['id']
    if name == 'plugin':
        artifacts = pages(f'repos/ai-specs/{repository}/actions/runs/{run["id"]}/artifacts', 'artifacts')
        artifacts = [item for item in artifacts if item['name'] == 'kestra-rbac-authorizer' and not item['expired']]
        assert len(artifacts) == 1, 'Exactly one nonexpired plugin artifact required'
        artifact = artifacts[0]
        metadata = artifact.get('workflow_run', {})
        assert metadata.get('head_sha') == commit and metadata.get('id') == run['id'], 'Artifact source run differs'
        assert re.fullmatch(r'sha256:[a-f0-9]{64}', artifact.get('digest', '')), 'Artifact digest required'
        assert type(artifact.get('size_in_bytes')) is int and 0 < artifact['size_in_bytes'] <= 512 * 1024 ** 2, 'Artifact compressed size limit exceeded or missing'
        evidence['pluginArtifactId'] = artifact['id']
        evidence['pluginArtifactDigest'] = artifact['digest']
        destination = output / 'plugin-artifact'
        assert not destination.exists(), 'Do not reuse an earlier plugin artifact download'
        archive = checked_output(['gh', 'api', '--allow-escape-sequences',
                                  f'repos/ai-specs/{repository}/actions/artifacts/{artifact["id"]}/zip'], binary=True)
        assert len(archive) == artifact['size_in_bytes'], 'Downloaded artifact ZIP size differs'
        assert 'sha256:' + hashlib.sha256(archive).hexdigest() == artifact['digest'], 'Downloaded artifact ZIP digest differs'
        with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
            names = set()
            total = 0
            entries = bundle.infolist()
            assert entries and len(entries) <= 100000, 'Invalid archive entry count'
            for item in entries:
                name = item.filename
                parts = name.rstrip('/').split('/')
                assert name and not name.startswith('/') and '\\' not in name and ':' not in name and all(part not in ('', '.', '..') for part in parts), 'Unsafe artifact path'
                normalized = unicodedata.normalize('NFC', '/'.join(parts)).casefold()
                assert normalized not in names, 'Duplicate artifact path'
                names.add(normalized)
                assert stat.S_IFMT(item.external_attr >> 16) in (0, stat.S_IFREG, stat.S_IFDIR), 'Non-regular artifact entry'
                assert not item.flag_bits & 1, 'Encrypted artifact entry'
                total += item.file_size
                assert total <= 2 * 1024 ** 3, 'Artifact unpacked size limit exceeded'
            destination.mkdir(mode=0o700)
            bundle.extractall(destination)
        evidence['jarSha256'] = verify_plugin_payload(destination, repository)
(output / 'release-evidence.json').write_text(json.dumps(evidence, indent=2) + '\n')
print(json.dumps(evidence))
