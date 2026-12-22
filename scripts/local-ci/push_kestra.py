"""检查主仓上次验收的每个作业；只有 --push 才会推送固定的本地提交。"""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

REPO = 'ai-specs/kestra-monorepo'
FLOW = 'compose-acceptance.yml'
JOBS = {'compose', 'upgrade', 'amis-p0'}


def api(path):
    return json.loads(subprocess.check_output(['gh', 'api', f'repos/{REPO}/actions/{path}'], timeout=45))


def review(run, jobs):
    if (run['path'] != '.github/workflows/' + FLOW or run['head_branch'] != 'main'
            or run['repository']['full_name'] != REPO or run['head_repository']['full_name'] != REPO
            or run['event'] not in ('push', 'workflow_dispatch')):
        raise ValueError('运行来源不匹配')
    if jobs['total_count'] != len(jobs['jobs']):
        raise ValueError('作业列表不完整')
    states = {}
    for job in jobs['jobs']:
        if (job['run_id'] != run['id'] or job['head_sha'] != run['head_sha']
                or job['run_attempt'] != run['run_attempt'] or job['name'] in states):
            raise ValueError('作业身份不匹配')
        states[job['name']] = job['conclusion'] if job['status'] == 'completed' else job['status']
    if run['status'] != 'completed':
        return '等待剩余作业，保留独立诊断', states
    if set(states) != JOBS or any(s not in ('failure','cancelled','success','timed_out') for s in states.values()):
        return '作业证据不全', states
    if run['conclusion'] == 'success' and set(states.values()) == {'success'}:
        return '通过', states
    return '先核对未通过的作业', states


def require_local(head, workflow, records):
    # A failed attempt may only be replaced by a later run of the same job.
    states = {}
    for record in records:
        if record['approved'] != head or record['workflowSha256'] != hashlib.sha256(workflow).hexdigest():
            raise ValueError('act 结果与待推提交或工作流不同')
        for name, job in record['results'].items():
            states[name] = type(job['status']) is int and job['status'] == 0 and job.get('verified') is True
    if set(states) != JOBS or not all(states.values()):
        raise ValueError('本地三个作业的报告未全部通过')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('--local', type=Path, action='append', default=[], help='按先后顺序提供 act 结果文件')
    parser.add_argument('--push', action='store_true')
    parser.add_argument('--reviewed', type=int, help='已经核对并处理失败或取消的运行号')
    args = parser.parse_args()

    def git(*parts):
        return subprocess.check_output(['git', *parts], cwd=args.checkout, text=True).strip()

    head = git('rev-parse','HEAD')
    if git('remote','get-url','--push','origin') not in (f'git@github.com:{REPO}.git', f'https://github.com/{REPO}.git'):
        raise ValueError('目标不是 Kestra 主仓')
    tip = git('ls-remote','origin','refs/heads/main').split()[0]
    listing = api(f'workflows/{FLOW}/runs?branch=main&per_page=100')
    candidates = [r for r in listing['workflow_runs'] if r['event'] in ('push','workflow_dispatch')]
    current = [r for r in candidates if r['head_sha'] == tip]
    if not current:
        raise ValueError('远端 HEAD 尚无对应运行，核对提交和触发情况，禁止自动推送')
    blocked = False
    for run in candidates:
        if run['status'] == 'completed' and run != current[0]:
            continue
        reason, states = review(run, api(f"runs/{run['id']}/attempts/{run['run_attempt']}/jobs?per_page=100"))
        print(run['id'], reason, states)
        if reason != '通过' and not (reason == '先核对未通过的作业' and args.reviewed == run['id']):
            blocked = True
    if blocked:
        return 1
    if args.push or args.local:
        workflow = subprocess.check_output(['git','show',head+':.github/workflows/'+FLOW], cwd=args.checkout)
        require_local(head, workflow, [json.loads(p.read_text()) for p in args.local])
    if args.push:
        if head == tip or git('branch','--show-current') != 'main' or git('status','--porcelain'):
            raise ValueError('需要干净的 main 和新提交')
        git('merge-base','--is-ancestor',tip,head)
        if git('ls-remote','origin','refs/heads/main').split()[0] != tip:
            raise ValueError('远端已变更，请重新检查')
        git('push','origin',head+':refs/heads/main')
    return 0


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (OSError, ValueError, KeyError, IndexError, TypeError, subprocess.SubprocessError) as error:
        raise SystemExit(f'未推送：{error}')
