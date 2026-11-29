#!/bin/sh
set -eu
case "${RENEWED_LINEAGE##*/}" in
    hmghadam.app|stage.hmghadam.app|blog-stage.hmghadam.app|app.hmghadam.app|game.hmghadam.app|www.hmghadam.app|www.hmghadam.com)
        nginx -t
        systemctl reload nginx
        ;;
esac
