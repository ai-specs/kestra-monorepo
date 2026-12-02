"""Use synthetic GitHub metadata and real ZIP bytes; no builds or network calls."""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import runpy
import stat
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import warnings
import zipfile


ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / 'scripts/select-application-project-release.py'
COMMIT = 'a' * 40
HOST = 'ghcr.io/ai-specs/kestra-overlay@sha256:' + 'b' * 64
JAR = b'synthetic tested plugin jar'


class PluginActionsSelectionTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.output = Path(self.temporary.name).resolve() / 'selection'
        self.output.mkdir()
        (self.output / 'image').write_text(HOST + '\n')
        self.runs = {}
        for repository, workflow, run_id in [
            ('kestra-overlay', 'overlay.yml', 10),
            ('kestra-plugin-rbac', 'build.yml', 20),
        ]:
            self.runs[repository] = {
                'id': run_id, 'head_sha': COMMIT, 'event': 'push', 'head_branch': 'main',
                'status': 'completed', 'conclusion': 'success',
                'head_repository': {'full_name': 'ai-specs/' + repository},
                'path': '.github/workflows/' + workflow,
            }
        self.files = {
            'build/libs/kestra-rbac-authorizer.jar': JAR,
            '.integration/host-provenance.json': json.dumps({'image': HOST}).encode(),
            '.evidence/unit/results/unit.xml': b'<testsuite tests="1"/>',
            '.evidence/postgres/results/policy.xml': b'<testsuite tests="1"/>',
            '.evidence/lifecycle/results/lifecycle.xml': b'<testsuite tests="1"/>',
        }
        self.artifact = {
            'id': 30, 'name': 'kestra-rbac-authorizer', 'expired': False,
            'workflow_run': {'id': 20, 'head_sha': COMMIT},
        }
        self.set_archive(list(self.files.items()))
        self.calls = []
        self.checkers = []
        self.downloads = 0

    def set_archive(self, entries):
        buffer = io.BytesIO()
        with warnings.catch_warnings():
            warnings.simplefilter('ignore', UserWarning)
            with zipfile.ZipFile(buffer, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
                for name, content in entries:
                    archive.writestr(name, content)
        self.archive = buffer.getvalue()
        self.artifact['size_in_bytes'] = len(self.archive)
        self.artifact['digest'] = 'sha256:' + hashlib.sha256(self.archive).hexdigest()

    def transport(self, arguments, **options):
        arguments = list(arguments)
        self.calls.append(arguments)
        if arguments[0] == 'git':
            self.assertEqual(arguments[:2], ['git', '-C'])
            self.assertIn(Path(arguments[2]).name, self.runs)
            if arguments[3:] == ['rev-parse', '--show-toplevel']:
                return arguments[2] + '\n'
            self.assertEqual(arguments[3:], ['rev-parse', 'HEAD'])
            return COMMIT + '\n'
        if arguments[0] == 'gh':
            if arguments[1:3] == ['api', '--allow-escape-sequences']:
                self.assertEqual(arguments[3:], [
                    'repos/ai-specs/kestra-plugin-rbac/actions/artifacts/30/zip'])
                self.assertNotIn('text', options)
                self.downloads += 1
                return self.archive
            self.assertEqual(arguments[:2], ['gh', 'api'])
            for repository, run in self.runs.items():
                if arguments[2] == f'repos/ai-specs/{repository}/actions/runs?head_sha={COMMIT}&status=success&per_page=100&page=1':
                    return json.dumps({'workflow_runs': [run]})
            self.assertEqual(arguments[2],
                             'repos/ai-specs/kestra-plugin-rbac/actions/runs/20/artifacts?per_page=100&page=1')
            return json.dumps({'artifacts': [self.artifact]})
        self.assertEqual(arguments[0], sys.executable)
        checker = Path(arguments[1])
        self.assertEqual(checker.parent, ROOT / 'kestra-plugin-rbac/scripts')
        self.checkers.append(arguments)
        self.assertFalse((self.output / 'release-evidence.json').exists())
        for name, content in self.files.items():
            self.assertEqual((self.output / 'plugin-artifact' / name).read_bytes(), content)
        return 'synthetic downstream checker passed\n'

    def select(self, *arguments):
        with patch.object(sys, 'argv', [str(SCRIPT), str(self.output), *(arguments or ['--legacy-actions'])]), \
                patch('subprocess.check_output', side_effect=self.transport), \
                contextlib.redirect_stdout(io.StringIO()):
            return runpy.run_path(str(SCRIPT), run_name='__main__')

    def assert_rejected(self, message, downloads=0):
        with self.assertRaisesRegex(AssertionError, message):
            self.select()
        self.assertEqual(self.downloads, downloads)
        self.assertEqual(self.checkers, [])
        self.assertFalse((self.output / 'plugin-artifact').exists())
        self.assertFalse((self.output / 'release-evidence.json').exists())
        self.assertEqual(sorted(path.name for path in self.output.iterdir()), ['image'])

    def test_correct_zip_is_verified_extracted_and_checked_before_evidence_is_written(self):
        self.select()
        evidence = json.loads((self.output / 'release-evidence.json').read_text())
        self.assertEqual(evidence, {
            'overlayRunId': 10, 'pluginRunId': 20, 'pluginArtifactId': 30,
            'pluginArtifactDigest': self.artifact['digest'],
            'jarSha256': hashlib.sha256(JAR).hexdigest(),
        })
        self.assertEqual(self.downloads, 1)
        destination = self.output / 'plugin-artifact'
        self.assertEqual(self.checkers, [
            [sys.executable, str(ROOT / 'kestra-plugin-rbac/scripts' / checker),
             str(destination / directory), *extra]
            for checker, directory, extra in [
                ('check-application-project-tests.py', '.evidence/unit/results', []),
                ('check-policy-tests.py', '.evidence/postgres/results', []),
                ('check-declaration-upgrade-tests.py', '.evidence/postgres/results', []),
                ('check-lifecycle-tests.py', '.evidence/lifecycle/results',
                 [str(destination / '.integration/host-provenance.json')]),
            ]
        ])

    def test_zip_digest_mismatch_is_rejected_before_extraction(self):
        self.artifact['digest'] = 'sha256:' + '0' * 64
        self.assert_rejected('ZIP digest differs', downloads=1)

    def test_expired_artifact_is_rejected_before_download(self):
        self.artifact['expired'] = True
        self.assert_rejected('Exactly one nonexpired')

    def test_oversized_metadata_is_rejected_before_download(self):
        self.artifact['size_in_bytes'] = 512 * 1024 ** 2 + 1
        self.assert_rejected('compressed size limit')

    def test_artifact_metadata_commit_and_run_must_match_selected_run(self):
        for change in [{'head_sha': 'c' * 40}, {'id': 999}]:
            with self.subTest(change=change):
                self.artifact['workflow_run'] = {'id': 20, 'head_sha': COMMIT, **change}
                self.assert_rejected('Artifact source run differs')

    def test_noncompleted_source_runs_are_rejected_for_both_projects(self):
        for repository in self.runs:
            with self.subTest(repository=repository):
                self.runs[repository]['status'] = 'in_progress'
                self.assert_rejected('No successful published')
                self.runs[repository]['status'] = 'completed'

    def test_foreign_and_missing_source_repository_are_rejected_for_both_projects(self):
        for repository in self.runs:
            for source in [{'full_name': 'foreign/' + repository}, None]:
                with self.subTest(repository=repository, source=source):
                    if source is None:
                        self.runs[repository].pop('head_repository')
                    else:
                        self.runs[repository]['head_repository'] = source
                    self.assert_rejected('No successful published')
                    self.runs[repository]['head_repository'] = {'full_name': 'ai-specs/' + repository}

    def test_zip_traversal_is_rejected_without_writing_any_entry(self):
        for name in ['../escaped', 'nested/../../escaped', '/absolute', './dot', 'empty//segment']:
            with self.subTest(name=name):
                self.set_archive([*self.files.items(), (name, b'unsafe')])
                previous = self.downloads
                self.assert_rejected('Unsafe artifact path', downloads=previous + 1)
                self.assertFalse((self.output.parent / 'escaped').exists())

    def test_zip_backslash_is_rejected_before_extraction(self):
        self.set_archive([*self.files.items(), ('nested\\escaped', b'unsafe')])
        self.assert_rejected('Unsafe artifact path', downloads=1)

    def test_zip_symlink_is_rejected_before_extraction(self):
        link = zipfile.ZipInfo('nested/link')
        link.create_system = 3
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        self.set_archive([*self.files.items(), (link, b'../../escaped')])
        self.assert_rejected('Non-regular artifact entry', downloads=1)

    def test_zip_duplicate_file_is_rejected_before_extraction(self):
        self.set_archive([*self.files.items(), ('build/libs/kestra-rbac-authorizer.jar', b'replacement')])
        self.assert_rejected('Duplicate artifact path', downloads=1)

    def test_zip_file_directory_duplicate_is_rejected_before_extraction(self):
        self.set_archive([*self.files.items(), ('duplicate/', b''), ('duplicate', b'replacement')])
        self.assert_rejected('Duplicate artifact path', downloads=1)

    def test_case_and_unicode_aliases_are_rejected_before_extraction(self):
        for first, second in [('REPORT.json', 'report.json'), ('caf\u00e9.json', 'cafe\u0301.json')]:
            with self.subTest(first=first):
                self.set_archive([*self.files.items(), (first, b'first'), (second, b'second')])
                previous = self.downloads
                self.assert_rejected('Duplicate artifact path', downloads=previous + 1)

    def test_successful_run_can_be_selected_from_a_later_api_page(self):
        original = self.transport
        prefix = f'repos/ai-specs/kestra-overlay/actions/runs?head_sha={COMMIT}&status=success&per_page=100&page='

        def transport(arguments, **options):
            if arguments[:2] == ('gh', 'api') or list(arguments[:2]) == ['gh', 'api']:
                if arguments[2] == prefix + '1':
                    return json.dumps({'total_count': 101, 'workflow_runs': [
                        {**self.runs['kestra-overlay'], 'path': '.github/workflows/other.yml'} for _ in range(100)]})
                if arguments[2] == prefix + '2':
                    return json.dumps({'total_count': 101, 'workflow_runs': [self.runs['kestra-overlay']]})
            return original(arguments, **options)

        self.transport = transport
        self.select()
        self.assertEqual(self.downloads, 1)

    def test_duplicate_artifact_on_a_later_api_page_is_rejected(self):
        original = self.transport
        prefix = 'repos/ai-specs/kestra-plugin-rbac/actions/runs/20/artifacts?per_page=100&page='

        def transport(arguments, **options):
            if list(arguments[:2]) == ['gh', 'api']:
                if arguments[2] == prefix + '1':
                    return json.dumps({'total_count': 101, 'artifacts': [self.artifact, *[
                        {**self.artifact, 'id': 100 + index, 'name': 'other-' + str(index)} for index in range(99)]]})
                if arguments[2] == prefix + '2':
                    return json.dumps({'total_count': 101, 'artifacts': [{**self.artifact, 'id': 999}]})
            return original(arguments, **options)

        self.transport = transport
        self.assert_rejected('Exactly one nonexpired')

    def test_download_transport_has_bounded_transient_retries_without_raw_stderr(self):
        namespace = self.select()
        transient = subprocess.CalledProcessError(1, ['gh'], stderr=b'EOF token=SYNTHETIC')
        with patch('subprocess.check_output', side_effect=[transient, b'ZIP']) as command, patch('time.sleep'):
            self.assertEqual(namespace['checked_output'](['gh', 'api', 'download'], binary=True), b'ZIP')
            self.assertEqual(command.call_count, 2)
        for failure, calls in [(transient, 3), (subprocess.CalledProcessError(1, ['gh'], stderr=b'HTTP 403 token=SYNTHETIC'), 1)]:
            with patch('subprocess.check_output', side_effect=failure) as command, patch('time.sleep'):
                with self.assertRaises(RuntimeError) as caught:
                    namespace['checked_output'](['gh', 'api', 'download'], binary=True)
                self.assertEqual(command.call_count, calls)
                self.assertNotIn('SYNTHETIC', str(caught.exception))

    def test_pinned_release_uses_retained_ci_evidence_without_plugin_actions_requests(self):
        locator = {'id': 41, 'tagName': 'commit-' + COMMIT, 'sourceRunId': 20, 'publisherRunId': 40,
                   'assets': {'bundle': {'id': 42}}}
        configured = {'rbacCommit': COMMIT, 'rbacJarSha256': hashlib.sha256(JAR).hexdigest(),
                      'hostImage': HOST, 'hostExecutableSha256': 'd' * 64, 'rbacRelease': locator}
        configured_path = self.output / 'selection.json'
        configured_path.write_text(json.dumps(configured))
        original = self.transport

        def transport(arguments, **options):
            if arguments[0] != 'node':
                return original(arguments, **options)
            arguments = list(arguments)
            self.calls.append(arguments)
            self.assertEqual(Path(arguments[1]), ROOT / 'scripts/plugin-release.mjs')
            self.assertEqual(arguments[2], 'ai-specs/kestra-plugin-rbac')
            self.assertEqual(json.loads(Path(arguments[3]).read_text()), locator)
            self.assertEqual(json.loads(Path(arguments[5]).read_text())['jarSha256'], hashlib.sha256(JAR).hexdigest())
            payload = Path(arguments[4]) / 'release'
            for name, content in self.files.items():
                target = payload / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(content)
            manifest = {'sourceCi': {'runId': 20}, 'sourceCiEvidence': {'headSha': COMMIT, 'status': 'completed', 'conclusion': 'success'},
                        'bundle': {'sourceArtifact': {'id': 30, 'digest': self.artifact['digest']}}}
            return json.dumps({'manifest': manifest, 'release': locator, 'releaseDirectory': str(payload)})

        self.transport = transport
        self.select('--release-selection', str(configured_path))
        evidence = json.loads((self.output / 'release-evidence.json').read_text())
        self.assertEqual(evidence['pluginRelease'], locator)
        self.assertEqual(evidence['pluginRunId'], 20)
        self.assertEqual(evidence['pluginArtifactId'], 30)
        self.assertEqual(len(self.checkers), 4)
        self.assertFalse(any(call[:2] == ['gh', 'api'] and 'kestra-plugin-rbac/actions/' in call[2] for call in self.calls))

    def test_explicit_release_selection_cannot_fall_back_to_actions(self):
        with self.assertRaisesRegex(AssertionError, 'Explicit Release selection file missing'):
            self.select('--release-selection', str(self.output / 'missing.json'))
        for configured in [{}, {'rbacRelease': None}, {'rbacRelease': {}}]:
            with self.subTest(configured=configured):
                path = self.output / 'selection.json'
                path.write_text(json.dumps(configured))
                with self.assertRaisesRegex(AssertionError, 'Pinned RBAC Release required'):
                    self.select('--release-selection', str(path))
                self.assertEqual(self.calls, [])


if __name__ == '__main__':
    unittest.main(verbosity=2)
