"""Initially audit a permanent plugin Release using completed source/publisher CI."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import time

PROFILES = {
    'ai-specs/kestra-plugin-rbac': '.github/workflows/build.yml',
    'ai-specs/kestra-plugin-amis-apps': '.github/workflows/foundation.yml',
}


def transport(arguments):
    for attempt in range(3):
        result = subprocess.run(['gh', *arguments], capture_output=True, text=True, timeout=1200)
        if result.returncode == 0:
            return result.stdout
        if attempt == 2 or not re.search(r'EOF|ETIMEDOUT|ECONNRESET|TLS handshake timeout|502 Bad Gateway|503 Service Unavailable', result.stderr, re.I):
            raise RuntimeError('GitHub Release selection request failed; check access and connectivity')
        time.sleep(attempt + 1)


def select(repository, commit, host_image, output, gh=transport):
    assert repository in PROFILES and re.fullmatch(r'[a-f0-9]{40}', commit), 'Known repository and exact commit required'
    assert re.fullmatch(r'ghcr\.io/ai-specs/kestra-overlay@sha256:[a-f0-9]{64}', host_image), 'Immutable host required'
    output = Path(output).absolute()
    assert output.parent.resolve() == output.parent, 'Symlink output parent forbidden'
    output.mkdir(mode=0o700)

    def api(path):
        return json.loads(gh(['api', path]))

    runs = []
    for page in range(1, 1001):
        response = api(f'repos/{repository}/actions/runs?head_sha={commit}&per_page=100&page={page}')
        runs.extend(response['workflow_runs'])
        if len(runs) >= response['total_count'] or len(response['workflow_runs']) < 100:
            break
    else:
        raise AssertionError('Source run pagination limit exceeded')

    def valid(run, path, event):
        return (run.get('head_sha') == commit and run.get('head_repository', {}).get('full_name') == repository
                and run.get('head_branch') == 'main' and run.get('status') == 'completed'
                and run.get('conclusion') == 'success' and run.get('event') == event and run.get('path') == path)

    sources = {run['id']: run for run in runs if valid(run, PROFILES[repository], 'push')}
    publishers = [run for run in runs if valid(run, '.github/workflows/publish.yml', 'workflow_run')]
    assert sources and publishers, 'Completed successful source and publisher required'
    publisher = max(publishers, key=lambda run: run['id'])
    artifacts = []
    for page in range(1, 1001):
        response = api(f'repos/{repository}/actions/runs/{publisher["id"]}/artifacts?per_page=100&page={page}')
        artifacts.extend(response['artifacts'])
        if len(artifacts) >= response['total_count'] or len(response['artifacts']) < 100:
            break
    else:
        raise AssertionError('Receipt pagination limit exceeded')
    name = 'plugin-release-' + commit
    candidates = [item for item in artifacts if item.get('name') == name]
    assert len(candidates) == 1, 'Exactly one persistent Release receipt required'
    artifact = candidates[0]
    assert artifact.get('expired') is False and artifact.get('workflow_run', {}).get('id') == publisher['id'], 'Receipt run/expiry differs'
    assert artifact['workflow_run'].get('head_sha') == commit, 'Receipt commit differs'
    receipt_directory = output / 'receipt'
    gh(['run', 'download', str(publisher['id']), '--repo', repository, '--name', name, '--dir', str(receipt_directory)])
    paths = list(receipt_directory.rglob('release-receipt.json'))
    assert len(paths) == 1 and not paths[0].is_symlink() and paths[0].resolve().is_relative_to(receipt_directory.resolve()), 'Unsafe or ambiguous receipt'
    receipt = json.loads(paths[0].read_text())
    assert receipt.get('schemaVersion') == 1 and receipt.get('repository') == repository and receipt.get('sourceCommit') == commit, 'Receipt source differs'
    assert receipt.get('sourceRunId') in sources and receipt.get('publisherRunId') == publisher['id'], 'Receipt CI differs'
    assert receipt.get('hostImage') == host_image, 'Receipt compilation host differs'
    for key in ['jarSha256', 'hostExecutableSha256']:
        assert re.fullmatch(r'[a-f0-9]{64}', receipt.get(key, '')), 'Receipt hash missing'
    locator = receipt['release']
    assert set(locator) == {'id', 'tagName', 'sourceRunId', 'publisherRunId', 'assets'}, 'Exact Release locator required'
    for field in ['id', 'sourceRunId', 'publisherRunId']:
        assert type(locator[field]) is int and locator[field] > 0, 'Positive Release/run ID required'
    assert set(locator['assets']) == {'jar', 'bundle', 'manifest', 'checksums'}, 'Four Release assets required'
    jar_name = 'kestra-rbac-authorizer.jar' if repository.endswith('kestra-plugin-rbac') else 'kestra-amis-apps.jar'
    expected_names = {'jar': jar_name, 'bundle': 'plugin-bundle.zip', 'manifest': 'plugin-release.json', 'checksums': 'SHA256SUMS'}
    ids = set()
    for role, asset in locator['assets'].items():
        assert set(asset) == {'id', 'name', 'digest'}, 'Exact asset locator required'
        assert type(asset['id']) is int and asset['id'] > 0 and asset['id'] not in ids, 'Unique asset ID required'
        ids.add(asset['id'])
        assert asset['name'] == expected_names[role] and re.fullmatch(r'sha256:[a-f0-9]{64}', asset['digest']), 'Asset name/digest differs'
    assert locator['assets']['jar']['digest'] == 'sha256:' + receipt['jarSha256'], 'Release jar identity differs'
    assert locator['id'] == receipt['releaseId'] and locator['tagName'] == receipt['tagName'] == 'commit-' + commit, 'Release identity differs'
    assert locator['sourceRunId'] == receipt['sourceRunId'] and locator['publisherRunId'] == publisher['id'], 'Release CI locator differs'
    assert locator['assets'] == receipt['assets'], 'Release asset references differ'
    result = {**receipt, 'receiptArtifactId': artifact['id'], 'receiptArtifactName': name,
              'sourceRun': sources[receipt['sourceRunId']], 'publisherRun': publisher,
              'scope': 'Successful CI and receipt selection only; downloadPluginRelease and plugin report validation are mandatory before deployment'}
    (output / 'release-selection.json').write_text(json.dumps(result, indent=2) + '\n')
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repository', required=True, choices=PROFILES)
    parser.add_argument('--commit40', required=True)
    parser.add_argument('--host-image', required=True)
    parser.add_argument('--output', required=True, type=Path)
    arguments = parser.parse_args()
    try:
        print(json.dumps(select(arguments.repository, arguments.commit40, arguments.host_image, arguments.output)))
    except Exception:
        parser.exit(1, 'Plugin Release selection failed; check successful CI and its published receipt\n')
