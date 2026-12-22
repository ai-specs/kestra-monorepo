import unittest
from datetime import timedelta
from unittest.mock import patch

from iterations import collect, cycles, instant


class Intervals(unittest.TestCase):
    def test_overlap_gaps_and_unfinished_cycle(self):
        def run(start, end, state):
            t = instant('2026-12-01T16:00:00Z')
            return dict(start=t+timedelta(hours=start), end=t+timedelta(hours=end), result=state)
        rows = [run(0, 1, 'success'), run(3, 5, 'cancelled'), run(4, 6, 'failure'),
                run(7, 9, 'success'), run(10, 12, 'failure')]
        (interval,) = cycles(rows[::-1])
        self.assertEqual(interval[2:6], tuple(timedelta(hours=h) for h in (8, 2, 5, 1)))
        self.assertEqual(interval[-2:], (1, 1))

    def test_retry_is_not_one_continuous_run(self):
        def stamp(h):
            return f'2026-12-06T0{h}:00:00Z'
        def attempt(n, state, start, end):
            return dict(id=1, head_sha='a', run_attempt=n, event='push', status='completed',
                        conclusion=state, created_at=stamp(0), run_started_at=stamp(start),
                        updated_at=stamp(end))
        with patch('iterations.get', side_effect=[
            dict(total_count=1, workflow_runs=[attempt(2, 'success', 4, 7)]),
            attempt(1, 'failure', 0, 1),
            dict(total_count=2, jobs=[dict(completed_at=stamp(5)), dict(completed_at=stamp(6))]),
        ]):
            first, second = collect('2026-12-06')
        self.assertEqual(first['result'], 'failure')
        self.assertEqual(second['start'] - first['end'], timedelta(hours=3))
        self.assertEqual(second['end'], instant(stamp(6)))
