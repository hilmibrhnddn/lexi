#!/usr/bin/env bash
# Sparse-clones the 8 OpenStax book repos tools/fact_sources.py reads into .cache/sources/openstax/.
# Safe to run again. Downloaded files are only ever parsed as XML, never run.
set -euo pipefail
cd "$(dirname "$0")/.."
DEST=.cache/sources/openstax
mkdir -p "$DEST"
for repo in osbooks-psychology osbooks-principles-economics-bundle osbooks-introduction-philosophy \
            osbooks-world-history osbooks-biology-bundle osbooks-chemistry-bundle \
            osbooks-college-physics-bundle osbooks-astronomy; do
  if [ -d "$DEST/$repo/.git" ]; then
    git -C "$DEST/$repo" sparse-checkout set collections modules
    git -C "$DEST/$repo" pull -q --ff-only
  else
    rm -rf "${DEST:?}/$repo"
    git clone -q --depth 1 --filter=blob:none --sparse "https://github.com/openstax/$repo.git" "$DEST/$repo"
    git -C "$DEST/$repo" sparse-checkout set collections modules
  fi
  echo "$repo: $(ls "$DEST/$repo/modules" | wc -l) modules"
done
