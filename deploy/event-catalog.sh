#!/bin/sh
# Root-run: feed the data panel's crawled events to the production app.
#   hamghadam-event-catalog [import|links|all] [--dry-run]
# import publishes upcoming Davvvat/Jabama events; links fills payment links on
# events the site already had. all (the default) runs both, import first.
set -eu
step=${1:-all}
case "$step" in import|links|all) [ $# -gt 0 ] && shift ;; --dry-run) step=all ;; *) echo "Unknown step: $step" >&2; exit 2 ;; esac
source=${CATALOG_SOURCE:-/opt/hmghadam-data-panel/shared/data/events/events.json}
project=${CATALOG_PROJECT:-ham-ghadam}
container=$(docker ps --quiet --filter "label=com.docker.compose.project=$project" --filter label=com.docker.compose.service=app)
[ -n "$container" ] || { echo "The $project app container is not running" >&2; exit 1; }
[ -s "$source" ] || { echo "Missing data panel catalogue: $source" >&2; exit 1; }
if [ "$step" != links ]; then docker exec --interactive "$container" node --no-warnings scripts/import-event-catalog.mjs "$@" < "$source"; fi
if [ "$step" != import ]; then docker exec --interactive "$container" node --no-warnings scripts/sync-booking-links.mjs "$@" < "$source"; fi
