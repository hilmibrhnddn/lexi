import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from build_words import (  # noqa: E402
    level_for_zipf, topic_for_lexfile, is_excluded, clean_example,
    format_origin, pick_sense, word_pattern, rude_words, is_rude_text, scrub, _topic,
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


BLOCK = {'shit', 'bitch', 'penis', 'sexual', 'intercourse', 'butt', 'anal', 'cock', 'pussy', 'two words'}


class RudeTextTests(unittest.TestCase):
    def setUp(self):
        self.rude = rude_words(BLOCK)

    def test_rude_words_and_their_forms(self):
        for text in ['shitty', 'bitchy', 'a bitch', 'spastic', 'a flaccid penis', 'From pussy + foot.']:
            self.assertTrue(is_rude_text(text, self.rude), text)

    def test_ordinary_words_that_contain_rude_ones(self):
        for text in ['butter', 'buttery', 'analysis', 'analogous', 'cocktail', 'peacock', 'cocky',
                     'abstaining from sexual intercourse', 'butt against', 'scathing']:
            self.assertFalse(is_rude_text(text, self.rude), text)


class ScrubTests(unittest.TestCase):
    def setUp(self):
        self.rude = rude_words(BLOCK)

    def word(self, **kw):
        w = {'id': 'lousy', 'w': 'lousy', 'senses': [{'def': 'very bad', 'ex': ['a lousy day']}],
             'syn': ['bad', 'shitty', 'rotten'], 'origin': 'From louse + -y.'}
        w.update(kw)
        return w

    def test_drops_rude_synonyms(self):
        self.assertEqual(scrub(self.word(), self.rude)['syn'], ['bad', 'rotten'])

    def test_drops_rude_examples_and_other_senses(self):
        w = self.word(senses=[{'def': 'very bad', 'ex': ['a lousy penis joke', 'a lousy day']},
                              {'def': 'relating to the penis', 'ex': []},
                              {'def': 'infested with lice', 'ex': ['a lousy coat']}])
        self.assertEqual(scrub(w, self.rude)['senses'], [
            {'def': 'very bad', 'ex': ['a lousy day']},
            {'def': 'infested with lice', 'ex': ['a lousy coat']},
        ])

    def test_drops_a_rude_origin(self):
        self.assertIsNone(scrub(self.word(origin='From pussy + foot.'), self.rude)['origin'])

    def test_rejects_a_word_whose_meaning_is_rude(self):
        self.assertIsNone(scrub(self.word(w='penile', id='penile', senses=[{'def': 'of the penis', 'ex': []}]), self.rude))

    def test_clean_word_unchanged(self):
        w = self.word(syn=['bad', 'rotten'])
        self.assertEqual(scrub(w, self.rude), w)


class TopicTests(unittest.TestCase):
    SYNSETS = {
        'adj1': {'lexfile': 'adj.pert', 'similar': []},
        'sat1': {'lexfile': 'adj.all', 'similar': ['head1']},
        'head1': {'lexfile': 'adj.all', 'similar': [], 'sense_rels': [('derivation', 'joy-n')]},
        'plant': {'lexfile': 'noun.plant', 'similar': []},
        'feel': {'lexfile': 'noun.feeling', 'similar': []},
        'bare': {'lexfile': 'adj.all', 'similar': []},
    }
    SENSES = {'tree-n': 'plant', 'joy-n': 'feel'}

    def test_adjective_from_a_plant_word_is_nature(self):
        entry = {'pos': 'a', 'senses': [{'synset': 'adj1', 'rels': [('pertainym', 'tree-n')]}]}
        self.assertEqual(_topic(entry, 'adj1', self.SYNSETS, self.SENSES), ['nature'])

    def test_satellite_adjective_uses_its_head_adjective(self):
        entry = {'pos': 's', 'senses': [{'synset': 'sat1', 'rels': []}]}
        self.assertEqual(_topic(entry, 'sat1', self.SYNSETS, self.SENSES), ['feelings'])

    def test_unlinked_adjective_has_no_topic(self):
        entry = {'pos': 'a', 'senses': [{'synset': 'bare', 'rels': []}]}
        self.assertEqual(_topic(entry, 'bare', self.SYNSETS, self.SENSES), [])
