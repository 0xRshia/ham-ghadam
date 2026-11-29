#!/bin/sh
set -eu
case "${RENEWED_LINEAGE##*/}" in
    hmghadam.app|web.hmghadam.app|stage.hmghadam.app|blog-stage.hmghadam.app|\
    game.hmghadam.app|www.hmghadam.app|app.hmghadam.com|game.hmghadam.com|www.hmghadam.com)
        nginx -t
        systemctl reload nginx
        ;;
esac
