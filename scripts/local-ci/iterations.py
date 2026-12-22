"""只读：重建 Kestra 主仓相邻成功验收的间隔，诊断时间不重复计算。"""
import argparse
from datetime import datetime, timedelta, timezone
import json
from statistics import mean, median
import subprocess

API = 'repos/ai-specs/kestra-monorepo/actions/'
ZONE = timezone(timedelta(hours=8))


def get(path):
    return json.loads(subprocess.check_output(['gh', 'api', API + path], timeout=60))


def instant(value):
    return datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(ZONE)


def collect(since):
    # 以运行创建时间限定样本；不按结论筛选，保留失败、取消和同一运行的重试。
    path = 'workflows/compose-acceptance.yml/runs?branch=main&per_page=100&created=>=' + since
    runs = {}
    for page in range(1, 11):
        batch = get(path + '&page=' + str(page))
        if batch['total_count'] >= 1000:
            raise ValueError('请缩短查询范围，避免截断')
        for run in batch['workflow_runs']:
            runs[run['id']] = run
        if len(runs) == batch['total_count']:
            break
    else:
        raise ValueError('分页不完整，请重试')
    for rid, run in runs.items():
        if run['event'] not in ('push', 'workflow_dispatch'):
            continue
        for n in range(1, run['run_attempt'] + 1):
            base = f'runs/{rid}/attempts/{n}'
            data = run if n == run['run_attempt'] else get(base)
            if data['status'] != 'completed':
                continue
            start = instant(data['created_at'] if n == 1 else data['run_started_at'])
            end = instant(data['updated_at'])
            if data['conclusion'] == 'success':
                jobs = get(base + '/jobs?per_page=100')
                if len(jobs['jobs']) != jobs['total_count'] or not jobs['jobs']:
                    raise ValueError(f'{rid}: 作业不完整')
                end = max(instant(j['completed_at']) for j in jobs['jobs'])
            yield dict(id=rid, attempt=n, sha=run['head_sha'], start=start,
                       end=end, result=data['conclusion'])


def cycles(rows):
    good = sorted((r for r in rows if r['result'] == 'success'), key=lambda r:r['end'])
    for prev, current in zip(good, good[1:]):
        a, b = prev['end'], current['end']
        spans = sorted((max(a,r['start']), min(b,r['end'])) for r in rows
                       if r['start'] < b and r['end'] > a)
        covered = timedelta()
        cursor = a
        for left, right in spans:
            covered += max(timedelta(), right - max(cursor, left))
            cursor = max(cursor, right)
        before = spans[0][0] - a
        counts = [sum(a < r['end'] <= b and r['result']==state for r in rows)
                  for state in ('failure','cancelled')]
        yield (prev, current, b-a, before, covered, b-a-before-covered, *counts)


def duration(seconds):
    h, s = divmod(round(seconds), 3600)
    return f'{h:02}:{s//60:02}:{s%60:02}'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--since', required=True, help='UTC 起始日期 YYYY-MM-DD，含当天')
    parser.add_argument('--limit', type=int, default=6)
    args = parser.parse_args()
    if args.limit < 1:
        parser.error('limit 必须为正数')
    rows = list(collect(datetime.strptime(args.since,'%Y-%m-%d').date().isoformat()))
    results = list(cycles(rows))[-args.limit:]
    if not results:
        parser.error('至少需要两次成功，请提前起始日期')
    print('北京时间 上次成功 → 本次成功 | 总间隔 首次送验前 运行覆盖 其余空档 | 失败 取消 | 运行/尝试')
    for prev, cur, *values in results:
        print(f"{prev['end']:%m-%d %H:%M:%S} → {cur['end']:%m-%d %H:%M:%S}",
              *(duration(t.total_seconds()) for t in values[:4]), *values[4:],
              f"{cur['id']}/{cur['attempt']}")
    times = [r[2].total_seconds() for r in results]
    print('周期数',len(times),'均值',duration(mean(times)),'中位数',duration(median(times)))
