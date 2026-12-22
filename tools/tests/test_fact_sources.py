import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))

from fact_sources import page_slug, parse_collection, module_text  # noqa: E402
from fact_check_packet import select_part  # noqa: E402

FIXTURES = os.path.join(HERE, 'fixtures')


class PageSlugTests(unittest.TestCase):
    def test_simple(self):
        self.assertEqual(page_slug(10, 1, 'Motivation'), '10-1-motivation')

    def test_apostrophe_and_punctuation(self):
        self.assertEqual(page_slug(3, 2, 'Maslow’s Hierarchy: Needs & Wants'), '3-2-maslows-hierarchy-needs-wants')

    def test_dash_becomes_hyphen_and_o_slash_is_o(self):
        self.assertEqual(page_slug(18, 4, 'The H–R Diagram'), '18-4-the-h-r-diagram')
        self.assertEqual(page_slug(14, 1, 'Brønsted-Lowry Acids'), '14-1-bronsted-lowry-acids')


class ParseCollectionTests(unittest.TestCase):
    def setUp(self):
        self.book = parse_collection(os.path.join(FIXTURES, 'mini.collection.xml'), FIXTURES)

    def test_book_fields(self):
        self.assertEqual(self.book['slug'], 'mini-psychology-2e')
        self.assertEqual(self.book['title'], 'Mini Psychology')
        self.assertEqual(self.book['licence'], 'CC BY-NC-SA 4.0')

    def test_numbering_skips_preface_and_appendix_and_counts_chapters_inside_units(self):
        rows = [(s['chapter_no'], s['section_no'], s['title'], s['module']) for s in self.book['sections']]
        self.assertEqual(rows, [
            (1, 0, 'Introduction', 'm2'),
            (1, 1, 'Maslow’s Hierarchy: Needs & Wants', 'm1'),
            (1, 2, 'Motivation', 'm4'),
            (2, 0, 'Introduction', 'm3'),
        ])

    def test_chapter_titles_and_urls(self):
        s = self.book['sections']
        self.assertEqual([x['chapter_title'] for x in s], ['Getting Started'] * 3 + ['Second Chapter'])
        base = 'https://openstax.org/books/mini-psychology-2e/pages/'
        self.assertEqual(
            [x['url'] for x in s],
            [base + '1-introduction', base + '1-1-maslows-hierarchy-needs-wants',
             base + '1-2-motivation', base + '2-introduction'])


class ModuleTextTests(unittest.TestCase):
    def setUp(self):
        self.mod = module_text(os.path.join(FIXTURES, 'm1', 'index.cnxml'))

    def test_headings_with_their_text(self):
        self.assertEqual(self.mod['title'], 'Maslow’s Hierarchy: Needs & Wants')
        self.assertEqual([h['title'] for h in self.mod['headings']],
                         ['Maslow’s Hierarchy: Needs & Wants', 'THE LEVELS', 'Summary'])
        first, levels, summary = self.mod['headings']
        self.assertEqual(first['text'],
                         'People have many needs. Maslow ranked them in a hierarchy.\n'
                         'The lowest level is food and water, where water is H2O.')
        self.assertEqual(levels['text'],
                         'There are five levels:\n- Physiological needs\n- Safety\n'
                         'Watch a short video about it.')
        self.assertEqual(summary['text'], 'Needs come before wants.')

    def test_drops_captions_exercises_glossary_and_markup(self):
        text = self.mod['text']
        for gone in ('pyramid', 'credit', 'Which need', 'Food and water.', 'a ranking in levels',
                     'Link to Learning', 'Review Questions', '<', 'By the end of this section'):
            self.assertNotIn(gone, text)
        self.assertTrue(text.startswith('# Maslow’s Hierarchy: Needs & Wants\n\n## Maslow’s'))


class SelectPartTests(unittest.TestCase):
    FACTS = [{'id': f'x-{i}'} for i in range(1, 6)]

    def test_second_of_two_gives_last_two(self):
        self.assertEqual([f['id'] for f in select_part(self.FACTS, 2, 2)], ['x-4', 'x-5'])

    def test_first_of_two_gives_first_three(self):
        self.assertEqual([f['id'] for f in select_part(self.FACTS, 1, 2)], ['x-1', 'x-2', 'x-3'])

    def test_ordered_by_id(self):
        self.assertEqual([f['id'] for f in select_part(list(reversed(self.FACTS)), 2, 2)], ['x-4', 'x-5'])


if __name__ == '__main__':
    unittest.main()
