import unittest
from push_kestra import review, REPO, FLOW


class PushReview(unittest.TestCase):
    def setUp(self):
        repo = {'full_name': REPO}
        self.run = dict(id=1, head_sha='a', run_attempt=1, path='.github/workflows/'+FLOW,
                        head_branch='main', event='push', repository=repo, head_repository=repo,
                        status='in_progress', conclusion=None)
        self.jobs = dict(total_count=3, jobs=[dict(name=n, run_id=1, head_sha='a', run_attempt=1,
                         status='completed', conclusion='success') for n in ('upgrade','compose','amis-p0')])

    def test_failure_does_not_end_independent_work(self):
        self.jobs['jobs'][1]['conclusion']='failure'
        self.jobs['jobs'][2].update(status='in_progress',conclusion=None)
        self.assertEqual(review(self.run,self.jobs)[0],'等待剩余作业，保留独立诊断')
        self.jobs['jobs'][2].update(status='completed',conclusion='success')
        self.run.update(status='completed',conclusion='failure')
        self.assertEqual(review(self.run,self.jobs)[0],'先核对未通过的作业')

    def test_matching_success_and_wrong_attempt(self):
        self.run.update(status='completed',conclusion='success')
        self.assertEqual(review(self.run,self.jobs)[0],'通过')
        self.jobs['jobs'][0]['run_attempt']=2
        with self.assertRaises(ValueError):
            review(self.run,self.jobs)

class LocalGate(unittest.TestCase):
    def test_all_jobs_must_pass_on_same_revision_and_definition(self):
        from push_kestra import require_local
        from hashlib import sha256
        row = dict(approved='x', workflowSha256=sha256(b'w').hexdigest(), results={
            k:dict(status=0,verified=True) for k in ['amis-p0','upgrade','compose']})
        require_local('x', b'w', [row])
        for items in [[],[dict(row,approved='old')],[dict(row,workflowSha256='old')],
                      [dict(row,results={'compose':dict(status=0,verified=True)})],
                      [row,dict(row,results={'upgrade':dict(status=1,verified=False)})]]:
            with self.assertRaises(ValueError):
                require_local('x', b'w', items)
