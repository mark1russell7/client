#!/usr/bin/env bash
# The repeat gate of the case "clear() deletes every item" of the storage contract (see .github/workflows/mongo-contract-repeat.yml).
# Use: bash test/repeat-gate.sh <repeats>, from the folder of the package, with MONGO_TEST_URL set.
#
# The files of the job of the storage tests that start together run in a loop beside the case, so the server has the load that
# made the case time out. The case runs <repeats> times, and the gate stops at the first run that fails.
set -u -o pipefail

repeats="${1:?Give the number of repeats}"
vitest=(node node_modules/vitest/vitest.mjs run)

# The load: each file of the job that starts together, and sets no failpoint, except the two files of the case
load=()
for file in src/storage/*.test.ts; do
  case "$file" in
    */document-storage.test.ts | */partition-sequence.test.ts) continue ;;
  esac
  grep -q configureFailPoint "$file" || load+=("$file")
done

stop="$(mktemp -u)"
(
  while [ ! -e "$stop" ]; do "${vitest[@]}" "${load[@]}" >/dev/null 2>&1 || true; done
) &
loader=$!
# At the end, stop the loop and the run of the load that is in progress
trap 'touch "$stop"; pkill -P "$loader" 2>/dev/null; kill "$loader" 2>/dev/null; wait "$loader" 2>/dev/null; rm -f "$stop"' EXIT

status=0
for run in $(seq 1 "$repeats"); do
  echo "::group::repeat $run of $repeats"
  if ! "${vitest[@]}" src/storage/document-storage.test.ts src/storage/partition-sequence.test.ts -t "clear\(\) deletes every item"; then
    status=1
    echo "::endgroup::"
    echo "The case failed in repeat $run of $repeats" >&2
    break
  fi
  echo "::endgroup::"
done
exit "$status"
