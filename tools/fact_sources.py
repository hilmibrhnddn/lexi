"""Read OpenStax textbook sources for Lexi's facts: outline, page URLs and plain section text.

The OpenStax book repos (CNXML) are cloned by tools/fetch_fact_sources.sh into
.cache/sources/openstax/. Their contents are untrusted data: this file only parses them
with xml.etree and never runs anything from them.

Usage:
  python -I tools/fact_sources.py list <repo> [<collection>]   module<TAB>chapter.section<TAB>title<TAB>url
  python -I tools/fact_sources.py show <repo> <module>         the section's plain text
"""
import html
import os
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OPENSTAX_DIR = os.path.join(ROOT, '.cache', 'sources', 'openstax')
BOOK_URL = 'https://openstax.org/books/{slug}/pages/{page}'

# The collection each repo is read from by default (the book named in the spec's Sources table).
PRIMARY = {
    'osbooks-psychology': 'psychology-2e',
    'osbooks-principles-economics-bundle': 'principles-economics-3e',
    'osbooks-introduction-philosophy': 'introduction-philosophy-2e',
    'osbooks-world-history': 'world-history-volume-1',
    'osbooks-biology-bundle': 'biology-2e',
    'osbooks-chemistry-bundle': 'chemistry-2e',
    'osbooks-college-physics-bundle': 'college-physics-2e',
    'osbooks-astronomy': 'astronomy-2e',
}
# openstax.org book names that differ from the collection slug.
SITE_SLUG = {'introduction-philosophy-2e': 'introduction-philosophy'}

COL = '{http://cnx.rice.edu/collxml}'
MD = '{http://cnx.rice.edu/mdml}'
CNX = '{http://cnx.rice.edu/cnxml}'


# Letters that don't split into base letter + accent but that openstax.org writes as plain letters.
_LETTERS = str.maketrans({'ø': 'o', 'Ø': 'O', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'đ': 'd', 'ł': 'l'})


def _slugify(title):
    t = ''.join(c for c in unicodedata.normalize('NFKD', title.translate(_LETTERS)) if not unicodedata.combining(c))
    t = re.sub(r"['\u2019]", '', t.lower())
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')


def page_slug(chapter_no, section_no, title):
    """The openstax.org page name: "<ch>-<sec>-<title>", lowercase, apostrophes dropped."""
    return f'{chapter_no}-{section_no}-{_slugify(title)}'


def _licence(url):
    m = re.search(r'/licenses/([a-z-]+)/([0-9.]+)', url or '')
    return f'CC {m.group(1).upper()} {m.group(2)}' if m else (url or '')


def _title_of(root):
    """The section's title as the book shows it: the metadata title (openstax.org page names use
    it; it can differ from the <title> element), else the <title> element."""
    meta = root.find(CNX + 'metadata')
    t = meta.findtext(MD + 'title') if meta is not None else None
    return _squash(html.unescape(t or root.findtext(CNX + 'title') or ''))


def _module_title(modules_dir, module):
    return _title_of(ET.parse(os.path.join(modules_dir, module, 'index.cnxml')).getroot())


def parse_collection(path, modules_dir=None):
    """Outline of one collection file.

    Chapters are the subcollections that hold modules directly (a unit holds chapters; units are
    not numbered). The first module of a chapter is its introduction (section_no 0, page "<ch>-<its title>", usually <ch>-introduction). Modules
    outside any chapter (preface, appendices) are skipped.
    """
    modules_dir = modules_dir or os.path.join(os.path.dirname(os.path.abspath(path)), '..', 'modules')
    root = ET.parse(path).getroot()
    meta = root.find(COL + 'metadata')
    if meta is None:
        meta = root.find('metadata')
    slug = meta.findtext(MD + 'slug')
    lic = meta.find(MD + 'license')
    book = {
        'slug': slug,
        'title': meta.findtext(MD + 'title'),
        'licence': _licence(lic.get('url') if lic is not None else ''),
        'sections': [],
    }
    chapter_no = 0

    def walk(node):
        nonlocal chapter_no
        for sub in node.find(COL + 'content').findall(COL + 'subcollection'):
            kids = sub.find(COL + 'content')
            if kids.findall(COL + 'subcollection'):
                walk(sub)
                continue
            chapter_no += 1
            chapter_title = sub.findtext(MD + 'title')
            for i, mod in enumerate(kids.findall(COL + 'module')):
                module = mod.get('document')
                title = _module_title(modules_dir, module)
                page = f'{chapter_no}-{_slugify(title)}' if i == 0 else page_slug(chapter_no, i, title)
                book['sections'].append({
                    'chapter_no': chapter_no,
                    'chapter_title': chapter_title,
                    'section_no': i,
                    'title': title,
                    'module': module,
                    'url': BOOK_URL.format(slug=SITE_SLUG.get(slug, slug), page=page),
                })

    walk(root)
    return book


# Elements whose text is not reading text: pictures, captions, labels, exercises, notes to editors.
_SKIP = {'figure', 'media', 'caption', 'label', 'exercise', 'solution', 'footnote', 'glossary',
         'metadata', 'title', 'newline'}
_BLOCKS = {'para', 'item', 'row', 'equation', 'quote', 'definition'}


def _squash(s):
    return ' '.join(s.split())


def _inline(el):
    """Text of an element and its inline children, skipping the _SKIP elements."""
    parts = [el.text or '']
    for child in el:
        name = child.tag.split('}')[-1]
        if name == 'math':
            parts.append(''.join(child.itertext()))
        elif name not in _SKIP:
            parts.append(_inline(child))
        parts.append(child.tail or '')
    return ''.join(parts)


def _blocks(el, out):
    """Collect reading paragraphs of el (not of its sub-sections) into out."""
    for child in el:
        name = child.tag.split('}')[-1]
        if name in _SKIP or name == 'section':
            continue
        if name in ('list', 'note', 'example', 'table', 'tgroup', 'tbody', 'thead', 'problem'):
            _blocks(child, out)
        elif name == 'item':
            out.append('- ' + _squash(_inline(child)))
        elif name == 'row':
            out.append(' | '.join(_squash(_inline(e)) for e in child.iter(CNX + 'entry')))
        elif name in _BLOCKS:
            out.append(_squash(_inline(child)))
        else:
            _blocks(child, out)


def module_text(path):
    """{ title, headings: [{ title, text }], text } of one module (index.cnxml).

    The text before the first section sits under the module's own title; every section (nested
    ones too, in order) is a heading. Exercises, figures and captions are dropped.
    """
    root = ET.parse(path).getroot()
    title = _title_of(root)
    content = root.find(CNX + 'content')
    headings = []

    def add(heading, el):
        out = []
        _blocks(el, out)
        text = '\n'.join(p for p in out if p.strip(' -|'))
        if text:
            headings.append({'title': heading, 'text': text})

    def sections(el):
        for sec in el.findall(CNX + 'section'):
            add(_squash(sec.findtext(CNX + 'title') or ''), sec)
            sections(sec)

    add(title, content)
    sections(content)
    full = '\n\n'.join(f"## {h['title']}\n\n{h['text']}" for h in headings)
    return {'title': title, 'headings': headings, 'text': f'# {title}\n\n{full}' if full else f'# {title}'}


def repo_dir(repo):
    return os.path.join(OPENSTAX_DIR, repo)


def module_path(repo, module):
    if not re.fullmatch(r'm[0-9]+', module):
        raise ValueError(f'not a module id: {module}')
    return os.path.join(repo_dir(repo), 'modules', module, 'index.cnxml')


def collection_path(repo, collection=None):
    collection = collection or PRIMARY.get(repo)
    if not collection:
        raise ValueError(f'unknown repo: {repo}')
    return os.path.join(repo_dir(repo), 'collections', f'{collection}.collection.xml')


def main(argv):
    try:
        if len(argv) in (2, 3) and argv[0] == 'list':
            book = parse_collection(collection_path(argv[1], argv[2] if len(argv) == 3 else None))
            for s in book['sections']:
                print(f"{s['module']}\t{s['chapter_no']}.{s['section_no']}\t{s['title']}\t{s['url']}")
            return 0
        if len(argv) == 3 and argv[0] == 'show':
            print(module_text(module_path(argv[1], argv[2]))['text'])
            return 0
    except (OSError, ValueError, ET.ParseError) as e:
        print(f'error: {e}', file=sys.stderr)
        return 1
    print(__doc__, file=sys.stderr)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
