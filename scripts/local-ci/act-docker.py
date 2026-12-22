#!/usr/bin/env python3
"""Use only an exact, already downloaded formal image for a local pull."""
import json
import os
from pathlib import Path
import subprocess
import sys


def main(args):
    docker = str(Path(__file__).resolve().with_name('docker-native'))
    if len(args) == 2 and args[0] == 'pull':
        image = args[1]
        locked = json.loads(Path('deployment/amis-apps-release.json').read_text())['hostImage']
        baseline = json.loads(Path('deployment/upstream-upgrade-baseline.json').read_text())['image']
        if image in (locked, baseline) and '@sha256:' in image:
            found = subprocess.run([docker, 'image', 'inspect', '--format', '{{json .RepoDigests}}', image],
                                   capture_output=True, text=True, timeout=30)
            if found.returncode == 0 and image in (json.loads(found.stdout) or []):
                print('Local pinned image verified:', image)
                return
    os.execv(docker, [docker, *args])


if __name__ == '__main__':
    main(sys.argv[1:])
