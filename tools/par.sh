#!/bin/bash
# tools/par.sh <world> "name=js" ... : one browser per picture, all at once. GPU times are only honest from a single run.
w=$1; shift; for p in "$@"; do node "$(dirname "$0")/shot.mjs" "$w" "$p" & done; wait
