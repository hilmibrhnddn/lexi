"""Build data/words.json for Lexi from openly licensed sources.

Sources:
  * Open English WordNet 2024 (CC BY 4.0): definitions, examples, synonyms, IPA.
  * Etymological Wordnet, bundled JSON in the `ety` package (CC BY-SA 3.0): origins.
  * wordfreq: word frequency, used only to assign levels.
  * LDNOOBW `en` list: used only to exclude words.

Usage:
  .venv/bin/python -I tools/build_words.py --oewn .cache/sources/english-wordnet-2024.xml.gz \
      --ety-dir <ety data dir> --blocklist .cache/sources/en --out data/words.json
"""

import argparse
import collections
import gzip
import hashlib
import json
import os
import re
import xml.etree.ElementTree as ET

VERSION = '2026-12-21.2'
PER_LEVEL = 700

TOPIC_IDS = ['feelings', 'mind', 'talk', 'society', 'nature', 'action', 'everyday']

LEXFILE_TOPICS = {
    'feelings': ['noun.feeling', 'noun.motive', 'noun.attribute', 'noun.person', 'verb.emotion'],
    'mind': ['noun.cognition', 'verb.cognition', 'verb.perception'],
    'talk': ['noun.communication', 'verb.communication'],
    'society': ['noun.group', 'noun.relation', 'noun.state', 'noun.possession', 'verb.social',
                'verb.possession', 'verb.competition'],
    'nature': ['noun.phenomenon', 'noun.process', 'verb.weather'],
    'action': ['noun.act', 'noun.event', 'verb.motion', 'verb.change', 'verb.creation', 'verb.contact',
               'verb.body'],
    'everyday': ['noun.artifact', 'noun.food', 'noun.time', 'noun.quantity', 'verb.consumption'],
}
_LEXFILE_TO_TOPIC = {lf: topic for topic, lfs in LEXFILE_TOPICS.items() for lf in lfs}
# Topics for adjectives and adverbs made from nouns whose own lexfile is left
# out of the list (e.g. "arboreal" from "tree", "briny" from "brine").
_DERIVED_TOPIC = {**_LEXFILE_TO_TOPIC, 'noun.plant': 'nature', 'noun.animal': 'nature',
                  'noun.substance': 'nature', 'noun.object': 'nature', 'noun.shape': 'nature',
                  'noun.body': 'everyday', 'noun.location': 'society'}

EXCLUDED_LEXFILES = {'noun.plant', 'noun.animal', 'noun.body', 'noun.substance', 'noun.Tops',
                     'noun.location', 'noun.object', 'noun.shape'}
TECHNICAL = re.compile(
    r'\b(genus|species|family \w+|phylum|chemical|compound|acid|enzyme|disease|inflammation|tissue|'
    r'slur|offensive|vulgar|obscene|derogatory|disparaging)\b', re.I)
DOMAIN_LABEL = re.compile(
    r'^\((medicine|chemistry|physics|anatomy|biology|botany|zoology|pathology|biochemistry|slang)\)', re.I)

# Rude words for scrubbing synonyms, examples and origins: the blocklist's
# single words, plus a few slurs it misses, minus ordinary words that only
# look rude out of context (kept so words like "chaste" keep their meaning).
EXTRA_RUDE = {'shitty', 'bitchy', 'spastic', 'retard', 'retarded', 'boob'}
NOT_RUDE = {'sex', 'sexual', 'sexually', 'sexuality', 'intercourse', 'nude', 'nudity', 'hardcore', 'sexy',
            'suck', 'grope', 'bondage', 'butt', 'cocky'}
_RUDE_SUFFIXES = ('iest', 'ier', 'ies', 'ty', 'y', 'es', 's', 'ed', 'ing')


def rude_words(blocklist):
    single = {b for b in blocklist if re.fullmatch(r'[a-z]+', b)}
    return (single | EXTRA_RUDE) - NOT_RUDE


def is_rude_text(text, rude):
    for tok in re.findall(r'[a-z]+', text.lower()):
        if tok in NOT_RUDE:
            continue
        if tok in rude:
            return True
        for suf in _RUDE_SUFFIXES:
            stem = tok[:-len(suf)]
            if tok.endswith(suf) and len(stem) >= 3 and stem in rude:
                return True
    return False


def scrub(word, rude):
    """Removes rude synonyms, examples, senses and origins; None if the word itself is rude."""
    first = word['senses'][0]
    if is_rude_text(word['w'], rude) or is_rude_text(first['def'], rude):
        return None
    senses = [first] + [s for s in word['senses'][1:] if not is_rude_text(s['def'], rude)]
    senses = [{**s, 'ex': [e for e in s['ex'] if not is_rude_text(e, rude)]} for s in senses]
    origin = word['origin']
    return {
        **word,
        'senses': senses,
        'syn': [y for y in word['syn'] if not is_rude_text(y, rude)],
        'origin': None if origin and is_rude_text(origin, rude) else origin,
    }


POS_NAMES = {'a': 'adjective', 's': 'adjective', 'v': 'verb', 'n': 'noun', 'r': 'adverb'}
POS_ORDER = ['a', 's', 'v', 'n', 'r']
SUFFIXES = r'(?:s|es|d|ed|ing|ly|er|ers|est|ness)?'

CREDITS = [
    'Definitions, examples, synonyms and pronunciations: Open English WordNet 2024 '
    '(https://en-word.net), CC BY 4.0.',
    'Word origins: Etymological Wordnet by Gerard de Melo, derived from Wiktionary, CC BY-SA 3.0.',
    'Levels from word frequencies by wordfreq (Robyn Speer).',
    'This word list as a whole: CC BY-SA 4.0.',
]


def level_for_zipf(z):
    if 3.4 <= z < 4.3:
        return 1
    if 2.6 <= z < 3.4:
        return 2
    if 1.6 <= z < 2.6:
        return 3
    return None


def topic_for_lexfile(lexfile):
    return _LEXFILE_TO_TOPIC.get(lexfile)


def is_excluded(word, definition, lexfile, blocklist):
    if word in blocklist or lexfile in EXCLUDED_LEXFILES:
        return True
    return bool(TECHNICAL.search(definition) or DOMAIN_LABEL.search(definition))


def clean_example(text):
    t = text.strip()
    m = re.match(r'^"([^"]*)"\s*(?:-+|\u2014)\s*[^"]*$', t) or re.match(r'^"([^"]*)"$', t)
    if m:
        t = m.group(1)
    return re.sub(r'\s+', ' ', t).strip()


def word_pattern(word):
    """Regex matching the word and its regular inflections, case-insensitive."""
    stems = {word}
    if word.endswith('e'):
        stems.add(word[:-1])
    if word.endswith('y'):
        stems.add(word[:-1] + 'i')
    stems.add(word + word[-1])
    alt = '|'.join(sorted((re.escape(s) for s in stems), key=len, reverse=True))
    return re.compile(r'\b(?:' + alt + r')' + SUFFIXES + r'\b', re.I)


def _lang_name(code, langs):
    name = langs.get(code)
    if not name:
        return None
    return re.sub(r'\s*\(.*\)\s*$', '', name).strip()


def _describe(term, code, langs):
    if code == 'eng':
        return term
    name = _lang_name(code, langs)
    return f'{name} {term}' if name else None


def _is_affix(term):
    return term.startswith('-') or term.endswith('-')


def format_origin(word, etym, langs):
    comps = [(t, l) for item in etym.get('eng', {}).get(word, []) for t, l in item.items()]
    if not comps:
        return None
    if len(comps) == 1 and comps[0][1] == 'eng' and comps[0][0].lower() == word.lower():
        return None
    prefixes = [c for c in comps if c[0].endswith('-') and not c[0].startswith('-')]
    suffixes = [c for c in comps if c[0].startswith('-')]
    plain = [c for c in comps if c not in prefixes and c not in suffixes]
    ordered = prefixes + plain + suffixes
    single = len(ordered) == 1
    parts = []
    for term, code in ordered:
        text = _describe(term, code, langs)
        if text is None:
            return None
        if not _is_affix(term):
            parents = [(pt, pl) for item in etym.get(code, {}).get(term, []) for pt, pl in item.items()
                       if not (pt == term and pl == code) and not _is_affix(pt) and len(pt) >= 3]
            if parents:
                ptext = _describe(parents[0][0], parents[0][1], langs)
                if ptext:
                    text += f', from {ptext}' if single else f' (from {ptext})'
        parts.append(text)
    return 'From ' + ' + '.join(parts) + '.'


def pick_sense(word, entries, synsets):
    pattern = word_pattern(word)
    for entry in entries:
        if not entry['senses']:
            continue
        sid = entry['senses'][0]['synset']
        if any(pattern.search(ex) for ex in synsets[sid]['ex']):
            return entry, sid
    for pos in POS_ORDER:
        for entry in entries:
            if entry['pos'] == pos and entry['senses']:
                return entry, entry['senses'][0]['synset']
    return None


def parse_oewn(path):
    root = ET.parse(gzip.open(path)).getroot()
    lexicon = root[0]
    entries_by_word = collections.defaultdict(list)
    entry_forms = {}
    sense_synset = {}
    synsets = {}
    for el in lexicon:
        if el.tag == 'LexicalEntry':
            lemma = el.find('Lemma')
            form = lemma.get('writtenForm')
            entry_forms[el.get('id')] = form
            ipa = {}
            for p in lemma.findall('Pronunciation'):
                text = (p.text or '').strip()
                if not text:
                    continue
                variety = p.get('variety')
                if variety in ('US', None):
                    ipa.setdefault('us', text)
                if variety in ('GB', None):
                    ipa.setdefault('gb', text)
            senses = []
            for s in el.findall('Sense'):
                sense_synset[s.get('id')] = s.get('synset')
                rels = [(r.get('relType'), r.get('target')) for r in s.findall('SenseRelation')]
                senses.append({'synset': s.get('synset'), 'rels': rels})
            entries_by_word[form].append({'pos': lemma.get('partOfSpeech'), 'ipa': ipa, 'senses': senses})
        elif el.tag == 'Synset':
            d = el.find('Definition')
            synsets[el.get('id')] = {
                'def': (d.text or '').strip() if d is not None else '',
                'ex': [e.text for e in el.findall('Example') if e.text],
                'lexfile': el.get('lexfile'),
                'members': el.get('members', '').split(),
                'similar': [r.get('target') for r in el.findall('SynsetRelation')
                            if r.get('relType') == 'similar'],
            }
    for es in entries_by_word.values():
        for e in es:
            for sense in e['senses']:
                if sense['synset'] in synsets:
                    synsets[sense['synset']].setdefault('sense_rels', []).extend(sense['rels'])
    return entries_by_word, entry_forms, sense_synset, synsets


def _examples(word, synset, limit):
    pattern = word_pattern(word)
    out = []
    for ex in synset['ex']:
        cleaned = clean_example(ex)
        if pattern.search(cleaned) and cleaned not in out:
            out.append(cleaned)
        if len(out) >= limit:
            break
    return out


def _topic(entry, sid, synsets, sense_synset):
    topic = topic_for_lexfile(synsets[sid]['lexfile'])
    if topic:
        return [topic]
    if entry['pos'] in ('a', 's', 'r'):
        first = next(s for s in entry['senses'] if s['synset'] == sid)
        rels = list(first['rels'])
        for head in synsets[sid].get('similar', []):  # a satellite borrows its head adjective's links
            rels += synsets.get(head, {}).get('sense_rels', [])
        for rel, target in rels:
            if rel in ('derivation', 'pertainym') and target in sense_synset:
                t = _DERIVED_TOPIC.get(synsets[sense_synset[target]]['lexfile'])
                if t:
                    return [t]
    return []


def _synonyms(word, entry, sid, synsets, entry_forms, freq):
    forms = [entry_forms.get(eid, '').replace('_', ' ') for eid in synsets[sid]['members']]
    if entry['pos'] in ('a', 's'):
        for sim in synsets[sid]['similar']:
            for eid in synsets[sim]['members']:
                form = entry_forms.get(eid, '')
                if re.fullmatch(r'[a-z]+', form) and freq(form) >= 2.5:
                    forms.append(form)
    out = []
    for form in forms:
        if form and form.lower() != word and form not in out:
            out.append(form)
    return out[:6]


def _is_british_variant(entry, sid):
    first = next(s for s in entry['senses'] if s['synset'] == sid)
    return any(rel == 'exemplifies' and 'british_spelling' in target for rel, target in first['rels'])


def build_word(word, entries, synsets, entry_forms, sense_synset, etym, langs, blocklist, freq, rude=None):
    if not re.fullmatch(r'[a-z]{4,15}', word):
        return None
    level = level_for_zipf(freq(word))
    if level is None:
        return None
    if word.endswith('ness') or (word.endswith('ly') and all(e['pos'] == 'r' for e in entries)):
        return None
    picked = pick_sense(word, entries, synsets)
    if not picked:
        return None
    entry, sid = picked
    if not entry['ipa'] or _is_british_variant(entry, sid):
        return None
    syn = synsets[sid]
    if not syn['def'] or is_excluded(word, syn['def'], syn['lexfile'], blocklist):
        return None
    if re.search(re.escape(word.rstrip('ey')), syn['def'], re.I):
        return None
    senses = [{'def': syn['def'], 'ex': _examples(word, syn, 2)}]
    for s in entry['senses']:
        if len(senses) >= 3:
            break
        other = synsets[s['synset']]
        if s['synset'] == sid or not other['def'] or is_excluded(word, other['def'], other['lexfile'], blocklist):
            continue
        senses.append({'def': other['def'], 'ex': _examples(word, other, 1)})
    return scrub({
        'id': word,
        'w': word,
        'pos': POS_NAMES[entry['pos']],
        'ipa': {k: entry['ipa'][k] for k in ('us', 'gb') if k in entry['ipa']},
        'senses': senses,
        'syn': _synonyms(word, entry, sid, synsets, entry_forms, freq),
        'origin': format_origin(word, etym, langs),
        'level': level,
        'topics': _topic(entry, sid, synsets, sense_synset),
    }, rude if rude is not None else rude_words(blocklist))


def score(w):
    d = w['senses'][0]['def']
    return (2 * bool(w['origin']) + 2 * bool(w['senses'][0]['ex']) + (len(w['syn']) >= 2)
            + (w['pos'] in ('adjective', 'verb')) + (15 <= len(d) <= 120))


def _tiebreak(word):
    return hashlib.md5(('lexi:' + word).encode()).hexdigest()


def select(words, per_level=PER_LEVEL):
    chosen = []
    for level in (1, 2, 3):
        at = [w for w in words if w['level'] == level]
        at.sort(key=lambda w: (-score(w), _tiebreak(w['w'])))
        chosen.extend(at[:per_level])
    return sorted(chosen, key=lambda w: w['id'])


def load_langs(ety_dir):
    langs = {}
    for name in ('iso-639-2.json', 'iso-639-3.json'):
        with open(os.path.join(ety_dir, name), encoding='utf-8') as f:
            langs.update(json.load(f))
    return langs


def main():
    from wordfreq import zipf_frequency

    ap = argparse.ArgumentParser()
    ap.add_argument('--oewn', required=True)
    ap.add_argument('--ety-dir', required=True)
    ap.add_argument('--blocklist', required=True)
    ap.add_argument('--out', required=True)
    args = ap.parse_args()

    with open(args.blocklist, encoding='utf-8') as f:
        blocklist = {line.strip().lower() for line in f if line.strip()}
    with open(os.path.join(args.ety_dir, 'etymologies.json'), encoding='utf-8') as f:
        etym = json.load(f)
    langs = load_langs(args.ety_dir)
    rude = rude_words(blocklist)
    entries_by_word, entry_forms, sense_synset, synsets = parse_oewn(args.oewn)

    built = []
    for word, entries in entries_by_word.items():
        if not re.fullmatch(r'[a-z]{4,15}', word):
            continue
        w = build_word(word, entries, synsets, entry_forms, sense_synset, etym, langs, blocklist,
                       lambda x: zipf_frequency(x, 'en'), rude)
        if w:
            built.append(w)
    words = select(built)
    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump({'version': VERSION, 'credits': CREDITS, 'words': words}, f,
                  ensure_ascii=False, separators=(',', ':'))
    for level in (1, 2, 3):
        at = [w for w in words if w['level'] == level]
        print(f'level {level}: {len(at)} of {sum(1 for w in built if w["level"] == level)} candidates')
    print(f'total {len(words)}; with origin {sum(1 for w in words if w["origin"]) / len(words):.0%}; '
          f'with example {sum(1 for w in words if w["senses"][0]["ex"]) / len(words):.0%}')


if __name__ == '__main__':
    main()
