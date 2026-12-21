import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from build_words import (  # noqa: E402
    level_for_zipf, topic_for_lexfile, is_excluded, clean_example,
    format_origin, pick_sense, word_pattern,
)

ETYM = {
    'eng': {
        'ubiquitous': [{'ubique': 'lat'}],
        'ephemeral': [{'ephemerus': 'lat'}],
        'serendipity': [{'-ity': 'eng'}, {'Serendip': 'eng'}],
        'Serendip': [{'سراندیپ': 'fas'}],
        'whimsical': [{'-ical': 'eng'}, {'whimsy': 'eng'}],
        'candid': [{'candidus': 'lat'}],
        'echo': [{'echo': 'eng'}],
        'unkind': [{'kind': 'eng'}, {'un-': 'eng'}],
        'metallic': [{'metallicus': 'lat'}],
        'elude': [{'eludo': 'lat'}],
    },
    'lat': {
        'ubique': [{'ubi': 'lat'}],
        'metallicus': [{'-icus': 'lat'}, {'metallum': 'lat'}],
        'eludo': [{'e': 'lat'}, {'ludo': 'lat'}],
        'ephemerus': [{'ἐφήμερος': 'grc'}],
    },
}
LANGS = {'eng': 'English', 'lat': 'Latin', 'grc': 'Ancient Greek (to 1453)', 'fas': 'Persian'}


class LevelTests(unittest.TestCase):
    def test_bands(self):
        cases = {4.29: 1, 3.4: 1, 3.39: 2, 2.6: 2, 2.59: 3, 1.6: 3, 1.59: None, 4.3: None}
        for z, want in cases.items():
            self.assertEqual(level_for_zipf(z), want, z)


class TopicTests(unittest.TestCase):
    def test_mapping(self):
        self.assertEqual(topic_for_lexfile('noun.feeling'), 'feelings')
        self.assertEqual(topic_for_lexfile('verb.communication'), 'talk')
        self.assertEqual(topic_for_lexfile('noun.cognition'), 'mind')
        self.assertEqual(topic_for_lexfile('verb.weather'), 'nature')
        self.assertIsNone(topic_for_lexfile('adj.all'))


class ExcludeTests(unittest.TestCase):
    def test_blocklisted_word(self):
        self.assertTrue(is_excluded('badword', 'a fine definition', 'noun.act', {'badword'}))

    def test_animal(self):
        self.assertTrue(is_excluded('canvasback', 'North American wild duck', 'noun.animal', set()))

    def test_ordinary_word_kept(self):
        self.assertFalse(is_excluded('ubiquitous', 'being present everywhere at once', 'adj.all', set()))

    def test_domain_label(self):
        self.assertTrue(is_excluded('hood', '(slang) a neighborhood', 'noun.group', set()))

    def test_technical_definition(self):
        self.assertTrue(is_excluded('gastritis', 'inflammation of the lining of the stomach', 'noun.state', set()))


class ExampleTests(unittest.TestCase):
    def test_strips_quotes_and_attribution(self):
        self.assertEqual(clean_example('"the whole street protested" - Anon'), 'the whole street protested')

    def test_collapses_spaces(self):
        self.assertEqual(clean_example('  a   b  '), 'a b')


class WordPatternTests(unittest.TestCase):
    def test_inflections_match(self):
        for text in ['She was Candidly honest', 'a candid photo', 'he relates well', 'they related',
                     'relating to', 'tidied up', 'admitted it']:
            word = {'She was Candidly honest': 'candid', 'a candid photo': 'candid', 'he relates well': 'relate',
                    'they related': 'relate', 'relating to': 'relate', 'tidied up': 'tidy',
                    'admitted it': 'admit'}[text]
            self.assertTrue(word_pattern(word).search(text), text)

    def test_other_words_do_not_match(self):
        self.assertIsNone(word_pattern('candid').search('the candidate spoke'))
        self.assertIsNone(word_pattern('rate').search('a pirate ship'))


class OriginTests(unittest.TestCase):
    def test_single_component_with_parent(self):
        self.assertEqual(format_origin('ubiquitous', ETYM, LANGS), 'From Latin ubique, from Latin ubi.')

    def test_language_parenthetical_removed(self):
        self.assertEqual(format_origin('ephemeral', ETYM, LANGS),
                         'From Latin ephemerus, from Ancient Greek ἐφήμερος.')

    def test_compound_with_suffix_last(self):
        self.assertEqual(format_origin('serendipity', ETYM, LANGS),
                         'From Serendip (from Persian سراندیپ) + -ity.')

    def test_english_parts(self):
        self.assertEqual(format_origin('whimsical', ETYM, LANGS), 'From whimsy + -ical.')

    def test_prefix_first(self):
        self.assertEqual(format_origin('unkind', ETYM, LANGS), 'From un- + kind.')

    def test_parent_skips_affixes_and_tiny_terms(self):
        self.assertEqual(format_origin('metallic', ETYM, LANGS), 'From Latin metallicus, from Latin metallum.')
        self.assertEqual(format_origin('elude', ETYM, LANGS), 'From Latin eludo, from Latin ludo.')

    def test_no_parent(self):
        self.assertEqual(format_origin('candid', ETYM, LANGS), 'From Latin candidus.')

    def test_unknown_word(self):
        self.assertIsNone(format_origin('zzz', ETYM, LANGS))

    def test_self_reference(self):
        self.assertIsNone(format_origin('echo', ETYM, LANGS))


class PickSenseTests(unittest.TestCase):
    def test_prefers_entry_with_matching_example(self):
        synsets = {
            's1': {'def': 'a thing', 'ex': ['nothing here'], 'lexfile': 'noun.artifact'},
            's2': {'def': 'to do', 'ex': ['they Candidly spoke'], 'lexfile': 'verb.communication'},
        }
        entries = [
            {'pos': 'n', 'senses': [{'synset': 's1'}]},
            {'pos': 'v', 'senses': [{'synset': 's2'}]},
        ]
        entry, synset = pick_sense('candid', entries, synsets)
        self.assertEqual(entry['pos'], 'v')
        self.assertEqual(synset, 's2')

    def test_falls_back_to_pos_order(self):
        synsets = {
            's1': {'def': 'a thing', 'ex': [], 'lexfile': 'noun.artifact'},
            's2': {'def': 'nice', 'ex': [], 'lexfile': 'adj.all'},
        }
        entries = [
            {'pos': 'n', 'senses': [{'synset': 's1'}]},
            {'pos': 's', 'senses': [{'synset': 's2'}]},
        ]
        entry, synset = pick_sense('word', entries, synsets)
        self.assertEqual(synset, 's2')


if __name__ == '__main__':
    unittest.main()
