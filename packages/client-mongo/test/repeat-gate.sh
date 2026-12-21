#!/usr/bin/env bash
# The launcher of the repeat gate. The gate is test/repeat-gate.ts. Use: bash test/repeat-gate.sh <repeats>, from the folder of the package.
exec node "$(dirname "$0")/repeat-gate.ts" "$@"
