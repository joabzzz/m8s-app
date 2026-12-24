#!/bin/sh
# macOS Finder shortcut for the adjacent, explicitly selected Vast credential file.
set -eu
cd "$(dirname "$0")"
exec ./scripts/glimmer "${1:-../.env}"
