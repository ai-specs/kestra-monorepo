import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('persistent_selection', Path(__file__).parents[1] / 'select-plugin-release.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class PersistentSelectionTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.parent = Path(self.temporary.name).resolve()
        self.repository = 'ai-specs/kestra-plugin-rbac'
        self.commit = 'a' * 40
        self.host = 'ghcr.io/ai-specs/kestra-overlay@sha256:' + 'b' * 64
        common = {'head_sha': self.commit, 'head_branch': 'main', 'head_repository': {'full_name': self.repository}, 'status': 'completed', 'conclusion': 'success'}
        self.source = {**common, 'id': 10, 'event': 'push', 'path': '.github/workflows/build.yml'}
        self.publisher = {**common, 'id': 20, 'event': 'workflow_run', 'path': '.github/workflows/publish.yml'}
        self.locator = {'id': 40, 'tagName': 'commit-' + self.commit, 'sourceRunId': 10, 'publisherRunId': 20,
                        'assets': {role: {'id': 50 + index, 'name': name, 'digest': 'sha256:' + 'c' * 64}
                                   for index, (role, name) in enumerate([('jar', 'kestra-rbac-authorizer.jar'), ('bundle', 'plugin-bundle.zip'),
                                                                       ('manifest', 'plugin-release.json'), ('checksums', 'SHA256SUMS')])}}
        self.receipt = {'schemaVersion': 1, 'repository': self.repository, 'releaseId': 40, 'tagName': self.locator['tagName'],
                        'sourceCommit': self.commit, 'sourceRunId': 10, 'publisherRunId': 20, 'hostImage': self.host,
                        'jarSha256': 'c' * 64, 'hostExecutableSha256': 'd' * 64, 'assets': self.locator['assets'], 'release': self.locator}
        self.artifact = {'id': 30, 'name': 'plugin-release-' + self.commit, 'expired': False, 'workflow_run': {'id': 20, 'head_sha': self.commit}}

    def transport(self, arguments):
        if arguments[0] == 'api':
            if '/artifacts?' in arguments[1]:
                return json.dumps({'total_count': 1, 'artifacts': [self.artifact]})
            return json.dumps({'total_count': 2, 'workflow_runs': [self.source, self.publisher]})
        self.assertEqual(arguments[:3], ['run', 'download', '20'])
        destination = Path(arguments[-1])
        destination.mkdir()
        (destination / 'release-receipt.json').write_text(json.dumps(self.receipt))
        return ''

    def select(self):
        return module.select(self.repository, self.commit, self.host, self.parent / 'new', self.transport)

    def test_successful_source_publisher_and_receipt_select_exact_release(self):
        self.assertEqual(self.select()['release'], self.locator)

    def test_failures_or_foreign_runs_cannot_become_release_inputs(self):
        for run, key, value in [(self.source, 'status', 'in_progress'), (self.publisher, 'conclusion', 'failure'),
                                (self.source, 'head_repository', {'full_name': 'foreign/repo'})]:
            original = run[key]
            run[key] = value
            with self.subTest(key=key), self.assertRaises(AssertionError):
                module.select(self.repository, self.commit, self.host, self.parent / ('fail-' + key), self.transport)
            run[key] = original

    def test_wrong_receipt_source_and_expiry_fail(self):
        self.artifact['expired'] = True
        with self.assertRaises(AssertionError):
            self.select()

    def test_receipt_host_or_publisher_mismatch_fails(self):
        for key, value in [('hostImage', 'wrong'), ('publisherRunId', 999), ('sourceCommit', 'e' * 40)]:
            original = self.receipt[key]
            self.receipt[key] = value
            with self.subTest(key=key), self.assertRaises(AssertionError):
                module.select(self.repository, self.commit, self.host, self.parent / key, self.transport)
            self.receipt[key] = original

    def test_incomplete_or_ambiguous_asset_locator_fails_initial_selection(self):
        import copy
        original = copy.deepcopy(self.locator)
        for index, mutate in enumerate([
            lambda: self.locator['assets'].pop('bundle'),
            lambda: self.locator['assets']['jar'].update(digest='latest'),
            lambda: self.locator['assets']['jar'].update(id=True),
            lambda: self.locator['assets']['bundle'].update(id=self.locator['assets']['jar']['id']),
            lambda: self.locator['assets']['manifest'].update(name='other.json'),
        ]):
            self.locator.clear()
            self.locator.update(copy.deepcopy(original))
            self.receipt['assets'] = self.locator['assets']
            mutate()
            with self.subTest(index=index), self.assertRaises(AssertionError):
                module.select(self.repository, self.commit, self.host, self.parent / ('invalid-' + str(index)), self.transport)


if __name__ == '__main__':
    unittest.main()
