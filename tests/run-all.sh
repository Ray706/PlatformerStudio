#!/bin/sh
# Runs every Node test file in tests/ and reports the failing ones.
# Usage: sh tests/run-all.sh   (exit status 1 when any file fails)
cd "$(dirname "$0")/.." || exit 1
# PR58.1: the service-worker cache check runs first, so a precached-file change fails within seconds.
if ! timeout 120 node tests/sw-coverage.mjs >/tmp/run-all-sw.txt 2>&1; then
  echo "FAIL tests/sw-coverage.mjs (precached files changed)"
  tail -n 6 /tmp/run-all-sw.txt
  echo "Fix: SW_AUTO_BUMP=1 node tests/sw-coverage.mjs, then re-run sh tests/run-all.sh"
  exit 1
fi
total=1; fails=0
for f in tests/*.mjs; do
  [ "$f" = "tests/sw-coverage.mjs" ] && continue
  # Helper driven by tests/lua-html-stomper-parity.py (needs an output directory and scenario).
  case "$f" in *stomper-parity-html.mjs|*bomb-lua-files.mjs|*jumper-parity.mjs|*enemy-family-trace.mjs) continue ;; esac
  total=$((total + 1))
  # history-budget pushes ~120M characters through real undo/redo (46-90 s alone), so it gets a longer limit.
  limit=120
  case "$f" in *history-budget.mjs) limit=300 ;; esac
  # Tests that take an output directory (CI passes one) get a scratch directory here.
  scratch="/tmp/run-all-$(basename "$f" .mjs)"; mkdir -p "$scratch"
  if ! timeout "$limit" node "$f" "$scratch" >/tmp/run-all-out.txt 2>&1; then
    fails=$((fails + 1))
    echo "FAIL $f"
    tail -n 6 /tmp/run-all-out.txt
  fi
done
echo "TOTAL=$total FAILS=$fails"
[ "$fails" -eq 0 ]
