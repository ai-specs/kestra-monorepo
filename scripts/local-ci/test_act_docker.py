import json
import unittest
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from subprocess import CompletedProcess
from unittest.mock import patch

spec = spec_from_file_location('act_docker', Path(__file__).with_name('act-docker.py'))
helper = module_from_spec(spec)
spec.loader.exec_module(helper)


class PinnedImage(unittest.TestCase):
    def test_only_exact_local_digest_is_reused(self):
        image = 'test/host@sha256:' + 'a'*64
        other = 'test/host@sha256:' + 'b'*64
        native = str(Path(helper.__file__).resolve().with_name('docker-native'))
        config = json.dumps(dict(hostImage=image, image=image))
        with patch.object(Path, 'read_text', return_value=config), \
                patch.object(helper.subprocess, 'run') as inspect, \
                patch.object(helper.os, 'execv') as forward, patch('builtins.print'):
            inspect.return_value = CompletedProcess([],0,json.dumps([image]))
            helper.main(['pull',image])
            forward.assert_not_called()
            for args in (['pull',other], ['pull','test/host:latest'], ['compose','up'], ['pull','--all-tags','test/host']):
                helper.main(args)
                forward.assert_called_with(native,[native,*args])
            inspect.return_value = CompletedProcess([],0,json.dumps([other]))
            helper.main(['pull',image])
            forward.assert_called_with(native,[native,'pull',image])
