#!/bin/sh
# Creates <POSTGRES_DB>_test next to the dev database, so database tests never touch dev data.
# Postgres runs this only on the first start, when the data volume is empty.
set -e
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -c "CREATE DATABASE \"${POSTGRES_DB}_test\";"
