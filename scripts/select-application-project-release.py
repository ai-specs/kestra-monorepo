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


root = Path(__file__).resolve().parent.parent
output = Path(sys.argv[1]).resolve()
output.mkdir(parents=True, exist_ok=True)
evidence = {}
for name, repository in [('overlay', 'kestra-overlay'), ('plugin', 'kestra-plugin-rbac')]:
    assert Path(command('git', '-C', str(root / repository), 'rev-parse', '--show-toplevel')).resolve() == (root / repository).resolve(), 'Independent submodule checkout required'
    commit = command('git', '-C', str(root / repository), 'rev-parse', 'HEAD')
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
        jar = destination / 'build/libs/kestra-rbac-authorizer.jar'
        evidence['jarSha256'] = hashlib.sha256(jar.read_bytes()).hexdigest()
        provenance = json.loads((destination / '.integration/host-provenance.json').read_text())
        image = (output / 'image').read_text().strip()
        assert provenance['image'] == image, 'Published plugin compilation image differs from deployment'
        for directory in ['.evidence/unit/results', '.evidence/postgres/results', '.evidence/lifecycle/results']:
            assert list((destination / directory).glob('*.xml')), f'Missing downloaded {directory}'
        command(sys.executable, str(root / repository / 'scripts/check-application-project-tests.py'),
                str(destination / '.evidence/unit/results'))
        command(sys.executable, str(root / repository / 'scripts/check-policy-tests.py'),
                str(destination / '.evidence/postgres/results'))
        command(sys.executable, str(root / repository / 'scripts/check-declaration-upgrade-tests.py'),
                str(destination / '.evidence/postgres/results'))
        command(sys.executable, str(root / repository / 'scripts/check-lifecycle-tests.py'),
                str(destination / '.evidence/lifecycle/results'),
                str(destination / '.integration/host-provenance.json'))
(output / 'release-evidence.json').write_text(json.dumps(evidence, indent=2) + '\n')
print(json.dumps(evidence))
