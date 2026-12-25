#!/bin/sh
# run.sh PYTHON MODULE:ASSET...   builds assets on several processes
PY=$1; shift
export ART_THREADS=1
printf '%s\n' "$@" | xargs -P "$(nproc)" -I{} sh -c '
  spec={}; "$0" "$1/build.py" "${spec%%:*}" "${spec##*:}" 2>&1 | grep -E "tris,|Traceback|Error:|error:|line [0-9]" | grep -v "Draco\|MeshOpt"' "$PY" "$(dirname "$0")"
