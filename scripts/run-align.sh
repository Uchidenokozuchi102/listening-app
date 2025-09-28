#!/usr/bin/env bash
set -euo pipefail
mkdir -p tmp assets/captions
docker run --rm -it \
  -e PYTHONIOENCODING=UTF-8 \
  ${UNIT:+-e UNIT=${UNIT}} \
  ${IDS:+-e IDS=${IDS}} \
  ${FORCE:+-e FORCE=${FORCE}} \
  -v "$PWD":/work -w /work aeneas-batch:1 \
  python scripts/align_all.py | tee -a tmp/align.log
