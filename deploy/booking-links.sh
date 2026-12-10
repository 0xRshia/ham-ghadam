#!/bin/sh
# Root-run: feed the data panel's crawled events to the production app's link sync.
# Usage: hamghadam-booking-links [--dry-run]
set -eu
source=${BOOKING_SOURCE:-/opt/hmghadam-data-panel/shared/data/events/events.json}
project=${BOOKING_PROJECT:-ham-ghadam}
container=$(docker ps --quiet --filter "label=com.docker.compose.project=$project" --filter label=com.docker.compose.service=app)
[ -n "$container" ] || { echo "The $project app container is not running" >&2; exit 1; }
[ -s "$source" ] || { echo "Missing data panel catalogue: $source" >&2; exit 1; }
exec docker exec --interactive "$container" node --no-warnings scripts/sync-booking-links.mjs "$@" < "$source"
