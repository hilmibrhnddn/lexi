"""Tests for the book recorder's timing (no voice model needed)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import record_book as rb  # noqa: E402

SR = 24000
PARTS = [
    {'idea': 'one', 'kind': 'title', 'text': 'Start small.', 'gap': 0.7},
    {'idea': 'one', 'kind': 'sentence', 'text': 'A first line.', 'gap': 0.28},
    {'idea': 'one', 'kind': 'sentence', 'text': 'A second, longer line.', 'gap': 1.4},
    {'idea': 'two', 'kind': 'title', 'text': 'Keep going.', 'gap': 0.7},
    {'idea': 'two', 'kind': 'sentence', 'text': 'The last line.', 'gap': 1.4},
]


def fake(text):
    return [0.1] * (len(text) * 100)


class Assemble(unittest.TestCase):
    def setUp(self):
        self.samples, self.ideas = rb.assemble(PARTS, fake, SR)

    def test_length_is_every_part_and_gap(self):
        want = sum(len(p['text']) * 100 + round(p['gap'] * SR) for p in PARTS)
        self.assertEqual(len(self.samples), want)

    def test_start_times_match_the_samples(self):
        at = 0
        want = {'one': [], 'two': []}
        starts = {}
        for p in PARTS:
            starts.setdefault(p['idea'], at / SR)
            if p['kind'] == 'sentence':
                want[p['idea']].append(at / SR)
            at += len(p['text']) * 100 + round(p['gap'] * SR)
        for idea in want:
            self.assertAlmostEqual(self.ideas[idea]['start'], starts[idea], delta=0.001)
            self.assertEqual(len(self.ideas[idea]['at']), len(want[idea]))
            for got, exp in zip(self.ideas[idea]['at'], want[idea]):
                self.assertAlmostEqual(got, exp, delta=0.001)

    def test_a_title_takes_time_but_has_no_entry(self):
        self.assertEqual({k: len(v['at']) for k, v in self.ideas.items()}, {'one': 2, 'two': 1})
        self.assertGreater(self.ideas['one']['at'][0], self.ideas['one']['start'])

    def test_times_strictly_increase(self):
        times = [t for i in self.ideas.values() for t in i['at']]
        self.assertEqual(times, sorted(set(times)))

    def test_gaps_are_silent(self):
        first = len(PARTS[0]['text']) * 100
        self.assertEqual(set(self.samples[first:first + round(0.7 * SR)]), {0.0})


class Pace(unittest.TestCase):
    def test_words_per_minute_counts_every_spoken_word(self):
        self.assertAlmostEqual(rb.words_per_minute(PARTS, 6.0), 140.0)

    def test_speed_is_kept_when_the_pace_is_right(self):
        self.assertEqual(rb.next_speed(0.85, 160), 0.85)

    def test_speed_moves_towards_the_middle_when_it_is_not(self):
        self.assertAlmostEqual(rb.next_speed(0.85, 185), 0.85 * 165 / 185, places=3)
        self.assertAlmostEqual(rb.next_speed(0.85, 150), 0.85 * 165 / 150, places=3)


class OldFiles(unittest.TestCase):
    def test_only_this_books_older_recordings_are_replaced(self):
        names = ['deep-work-0a1b2c3d.m4a', 'deep-work-ffffffff.m4a', 'deep-work-two-0a1b2c3d.m4a', 'mindset-0a1b2c3d.m4a', 'deep-work-notes.m4a']
        self.assertEqual(rb.outdated(names, 'deep-work', 'ffffffff'), ['deep-work-0a1b2c3d.m4a'])


if __name__ == '__main__':
    unittest.main()
