#!/usr/bin/env python3
"""Local act only: reuse exact GitHub artifact bytes, never fabricate status or evidence."""
import hashlib
import shutil
import json
import os
from pathlib import Path
import subprocess
import sys
import zipfile


def download(gh, args, *, capture=False):
    # Retry only idempotent reads. Never pass shell arguments through interpolation.
    read = (args[:2] in (['run','download'], ['run','view']) or
            (args[:1] == ['api'] and not any(a.startswith(('-X','-f','-F','--method','--input','--field','--raw-field')) for a in args)))
    if not read:
        raise ValueError('Only read operations are supported')
    shell = shutil.which('zsh')
    for proxy in ([True,False] if shell else [False]):
        cmd = ([shell,'-ic','proxy_on >/dev/null 2>&1 || exit 125; exec "$@"','act-gh'] if proxy else []) + [gh,*args]
        p = subprocess.run(cmd,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        if p.returncode == 0:
            if capture:
                return p.stdout
            sys.stdout.buffer.write(p.stdout)
            return
        if not proxy or (p.returncode != 125 and not any(term in p.stderr for term in
                (b'EOF',b'timeout',b'connection reset',b'TLS',b'Connection refused',b'502 Bad Gateway'))):
            break
        if args[:2] == ['run','download'] and '--dir' in args:
            dest = Path(args[args.index('--dir')+1])
            if dest.is_dir() and any(dest.iterdir()):
                break
    sys.stderr.buffer.write(p.stderr)
    sys.exit(p.returncode)


def main(args):
    gh = os.environ['LOCAL_GH']
    # Only binary GETs for pinned plugin assets are eligible. The workflow
    # still obtains the live release, asset IDs, sizes, hashes and tags.
    if (args[:6] == ['api', '--hostname', 'github.com', '--allow-escape-sequences', '-H',
                     'Accept: application/octet-stream'] and len(args) == 7):
        assets = json.loads(Path('deployment/amis-apps-release.json').read_text())['rbacRelease']['assets']
        for item in assets.values():
            if args[6] != 'repos/ai-specs/kestra-plugin-rbac/releases/assets/' + str(item['id']):
                continue
            root = Path(os.environ['LOCAL_INPUTS']) / 'public-release/plugin-release/assets'
            file = (root / item['name']).resolve()
            if file.parent != root.resolve():
                raise ValueError('Unexpected release asset path')
            data = file.read_bytes()
            if 'sha256:' + hashlib.sha256(data).hexdigest() != item['digest']:
                raise ValueError('Cached release asset digest differs')
            sys.stdout.buffer.write(data)
            return
    if (len(args) != 9 or args[:2] != ['run','download'] or not args[2].isdigit()
            or args[3] != '-R' or args[4] != 'ai-specs/kestra-plugin-rbac'
            or args[5:8] != ['--name','kestra-rbac-authorizer','--dir']):
        return download(gh, args)
    cache = Path(os.environ['LOCAL_ARCHIVES']) / (args[2] + '.zip')
    if not cache.is_file():
        return download(gh, args)
    data = json.loads(download(gh, ['api',f'repos/{args[4]}/actions/runs/{args[2]}/artifacts?per_page=100'],capture=True))
    artifact, = [a for a in data['artifacts'] if a['name'] == args[6] and not a['expired']]
    with cache.open('rb') as f:
        if artifact['digest'] != 'sha256:' + hashlib.file_digest(f,'sha256').hexdigest():
            raise ValueError('Cached artifact differs from GitHub')
        target = Path(args[8]).resolve()
        if not target.is_relative_to(Path(os.environ['RUNNER_TEMP']).resolve()):
            raise ValueError('Destination outside job')
        target.mkdir(mode=0o700, parents=True, exist_ok=True)
        if any(target.iterdir()):
            raise ValueError('Expected an empty destination')
        with zipfile.ZipFile(f) as archive:
            archive.extractall(target)


if __name__ == '__main__':
    main(sys.argv[1:])
