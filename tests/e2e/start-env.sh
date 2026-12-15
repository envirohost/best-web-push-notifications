#!/usr/bin/env bash
# Starts the local test stack used by the E2E tests: MariaDB and PHP's built-in
# server for each WordPress copy given as PORT:DIR (default: the three test sites).
set -u
pgrep -x mariadbd >/dev/null || { mkdir -p /run/mysqld; chown mysql /run/mysqld 2>/dev/null; (mysqld_safe >/dev/null 2>&1 &); for i in $(seq 20); do mysqladmin ping >/dev/null 2>&1 && break; sleep 1; done; }
SITES=("$@"); [ ${#SITES[@]} -eq 0 ] && SITES=(8096:/srv/perf 8097:/srv/fresh 8098:/srv/wp)
for s in "${SITES[@]}"; do
  port=${s%%:*}; dir=${s#*:}
  [ -d "$dir" ] || { echo "skip $dir (missing)"; continue; }
  curl -s -o /dev/null -m 2 "http://localhost:$port/" || (cd "$dir" && PHP_CLI_SERVER_WORKERS=4 php -S "localhost:$port" -t "$dir" >/dev/null 2>&1 &)
done
sleep 1
for s in "${SITES[@]}"; do printf '%s %s\n' "${s%%:*}" "$(curl -s -o /dev/null -w '%{http_code}' -m 5 "http://localhost:${s%%:*}/")"; done
