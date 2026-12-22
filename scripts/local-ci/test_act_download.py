from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
from unittest.mock import patch
from unittest import TestCase
from subprocess import CompletedProcess
import hashlib
import tempfile
import zipfile
import json

spec = spec_from_file_location('act_download',Path(__file__).with_name('act-download.py'))
helper = module_from_spec(spec)
spec.loader.exec_module(helper)


class Download(TestCase):
    def test_verified_archive_only(self):
        with tempfile.TemporaryDirectory() as d:
            target = Path(d)/'restore'
            path = Path(d)/'42.zip'
            with zipfile.ZipFile(path,'w') as out:
                out.writestr('value','abc')
            asset = dict(name='kestra-rbac-authorizer',expired=False,
                         digest='sha256:'+hashlib.sha256(path.read_bytes()).hexdigest())
            args = ['run','download','42','-R','ai-specs/kestra-plugin-rbac','--name',asset['name'],'--dir',str(target)]
            with patch.dict(helper.os.environ, LOCAL_GH='gh',LOCAL_ARCHIVES=d,RUNNER_TEMP=d), \
                    patch.object(helper,'download',return_value=json.dumps(dict(artifacts=[asset]))):
                helper.main(args)
                self.assertEqual((target/'value').read_text(),'abc')
                with self.assertRaisesRegex(ValueError,'empty'):
                    helper.main(args)
                path.write_bytes(b'bad')
                with self.assertRaisesRegex(ValueError,'differs'):
                    helper.main(args)

    def test_proxy_fallback_read_only(self):
        with patch.object(helper.shutil,'which',return_value='zsh'), patch.object(helper.subprocess,'run',side_effect=[
                CompletedProcess([],1,b'',b'EOF'), CompletedProcess([],0,b'good',b'')]) as run:
            self.assertEqual(helper.download('gh',['api','repos/example'],capture=True),b'good')
            self.assertEqual(run.call_count,2)
            with self.assertRaises(ValueError):
                helper.download('gh',['api','-X','POST','repos/example'])
