"""Build the packet an independent checker reads: each unchecked fact of a subject with the text
of the textbook section it cites. Instructions for the checker: tools/fact-check-prompt.md.

Usage:
  python -I tools/fact_check_packet.py <subject>                  writes .cache/check/<subject>.md
  python -I tools/fact_check_packet.py <subject> --part N/M       the unchecked facts in id order are split
                                                                  into M nearly equal consecutive parts (the
                                                                  first parts get the extra facts); writes
                                                                  only part N, to .cache/check/<subject>-<N>.md

Only `openstax:<repo>:<module>` source refs are supported for now; a `web:` ref is an error.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fact_sources import ROOT, module_path, module_text  # noqa: E402

FACTS_DIR = os.path.join(ROOT, 'content', 'facts')
CHECK_DIR = os.path.join(ROOT, '.cache', 'check')


class PacketError(Exception):
    pass


def parse_ref(ref):
    """("repo", "module") for an `openstax:<repo>:<module>` ref; PacketError for anything else."""
    if isinstance(ref, str) and ref.startswith('web:'):
        raise PacketError(f'web: sources are not supported yet (Arts and Geography are skipped): {ref}')
    m = re.fullmatch(r'openstax:(osbooks-[a-z-]+):(m[0-9]+)', ref) if isinstance(ref, str) else None
    if not m:
        raise PacketError(f'not an openstax:<repo>:<module> ref: {ref!r}')
    return m.group(1), m.group(2)


def select_part(facts, n, m):
    """Part n (1-based) of m: the facts in id order split into m nearly equal consecutive parts."""
    if not (1 <= n <= m):
        raise PacketError(f'--part {n}/{m}: N must be from 1 to M')
    facts = sorted(facts, key=lambda f: f['id'])
    size, extra = divmod(len(facts), m)
    start = (n - 1) * size + min(n - 1, extra)
    return facts[start:start + size + (1 if n <= extra else 0)]


def build_packet(subject, part=None):
    """Writes the packet and returns (path, number of facts)."""
    path = os.path.join(FACTS_DIR, f'{subject}.json')
    try:
        with open(path, encoding='utf-8') as fh:
            facts = json.load(fh)
    except FileNotFoundError:
        raise PacketError(f'no such subject file: {path}') from None
    facts = [f for f in facts if not f.get('checked')]
    if part:
        facts = select_part(facts, *part)
    else:
        facts.sort(key=lambda f: f['id'])
    label = f'{subject}-{part[0]}' if part else subject
    out = [f'# Fact check packet: {label}', '',
           f'{len(facts)} unchecked facts. Instructions: tools/fact-check-prompt.md.', '']
    shown = {}
    for f in facts:
        repo, module = parse_ref(f.get('source', {}).get('ref'))
        shown_fact = {k: v for k, v in f.items() if k not in ('checked',)}
        shown_fact['source'] = {k: v for k, v in f['source'].items() if k != 'ref'}
        out += [f"## Fact {f['id']}", '', '```json', json.dumps(shown_fact, ensure_ascii=False, indent=2), '```', '']
        if (repo, module) in shown:
            out += [f'Section text: same section as fact {shown[(repo, module)]} (above).', '']
            continue
        shown[(repo, module)] = f['id']
        try:
            text = module_text(module_path(repo, module))['text']
        except (OSError, ValueError) as e:
            raise PacketError(f"fact {f['id']}: cannot read section {repo}:{module}: {e}") from None
        out += [f"### Section text for {f['id']} ({repo}:{module})", '', text, '']
    os.makedirs(CHECK_DIR, exist_ok=True)
    out_path = os.path.join(CHECK_DIR, f'{label}.md')
    with open(out_path, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(out))
    return out_path, len(facts)


def main(argv):
    part = None
    args = list(argv)
    if '--part' in args:
        i = args.index('--part')
        m = re.fullmatch(r'([0-9]+)/([0-9]+)', args[i + 1]) if i + 1 < len(args) else None
        if not m or int(m.group(2)) < 1:
            print('error: --part needs N/M, for example --part 2/2', file=sys.stderr)
            return 2
        part = (int(m.group(1)), int(m.group(2)))
        del args[i:i + 2]
    if len(args) != 1 or not re.fullmatch(r'[a-z]+', args[0]):
        print(__doc__, file=sys.stderr)
        return 2
    try:
        path, n = build_packet(args[0], part)
    except PacketError as e:
        print(f'error: {e}', file=sys.stderr)
        return 1
    print(f'{path}: {n} facts')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
