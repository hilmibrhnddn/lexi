"""Check that every source link in content/facts/ answers 200.

Usage: python -I tools/check_fact_links.py [<subject>]
Exits 1 and lists the URLs that don't answer 200. Sends only `User-Agent: LexiFactsBuilder/1.0`.
Only `openstax:` refs are supported for now; a fact with a `web:` ref is reported as an error.
"""
import glob
import json
import os
import sys
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fact_check_packet import FACTS_DIR, PacketError, parse_ref  # noqa: E402

USER_AGENT = 'LexiFactsBuilder/1.0'


def status_of(url):
    req = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status
    except urllib.error.HTTPError as e:
        return e.code
    except (urllib.error.URLError, OSError) as e:
        return f'{type(e).__name__}: {getattr(e, "reason", e)}'


def main(argv):
    if len(argv) > 1:
        print(__doc__, file=sys.stderr)
        return 2
    paths = [os.path.join(FACTS_DIR, f'{argv[0]}.json')] if argv else sorted(glob.glob(os.path.join(FACTS_DIR, '*.json')))
    urls, problems = {}, []
    for path in paths:
        try:
            with open(path, encoding='utf-8') as fh:
                facts = json.load(fh)
        except OSError as e:
            print(f'error: {e}', file=sys.stderr)
            return 2
        for f in facts:
            try:
                parse_ref(f['source']['ref'])
            except PacketError as e:
                problems.append(f"{f['id']}: {e}")
                continue
            urls.setdefault(f['source']['url'], []).append(f['id'])
    for url, ids in urls.items():
        status = status_of(url)
        if status != 200:
            problems.append(f"{url} answered {status} (facts: {', '.join(ids)})")
    for p in problems:
        print(p)
    print(f'{len(urls)} links checked, {len(problems)} problems')
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
