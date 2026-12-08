#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "=== Semiconductor Light Absorption & Band-Gap Simulator ==="

if ! command -v python3 >/dev/null 2>&1; then
  echo "Error: python3 was not found."
  echo "Install Python 3.12 or newer from: https://www.python.org/downloads/macos/"
  if [[ -t 0 ]]; then
    read -r -p "Press Enter to close..." _
  fi
  exit 1
fi

PY_VER="$(python3 -c 'import sys; print(".".join(map(str, sys.version_info[:3])))')"
if ! python3 -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)'; then
  echo "Error: Python 3.12+ is required (found Python ${PY_VER})."
  echo "Install Python 3.12 or newer from: https://www.python.org/downloads/macos/"
  if [[ -t 0 ]]; then
    read -r -p "Press Enter to close..." _
  fi
  exit 1
fi

echo "Using Python ${PY_VER}"
echo "Starting local offline server (open http://127.0.0.1:8000 in your browser)..."
echo "Press Ctrl+C to stop."

set +e
python3 server.py "$@"
STATUS=$?
set -e

if [[ $STATUS -ne 0 && -t 0 ]]; then
  echo "Server exited with status ${STATUS}."
  read -r -p "Press Enter to close..." _
fi

exit "$STATUS"
