#!/usr/bin/env bash
# A temporary measurement of the SQL servers. It leaves the branch before the review.
set -uo pipefail
image="$1"
kind="$2"
docker pull --quiet "$image"

# start <port> <docker options...> -- <server options...>
start() {
  local port="$1"; shift
  local options=()
  while [ "$1" != "--" ]; do options+=("$1"); shift; done
  shift
  local inner=3306
  [ "$kind" = postgres ] && inner=5432
  docker run -d --name "s$port" -p "$port:$inner" -e MYSQL_ALLOW_EMPTY_PASSWORD=yes -e MARIADB_ALLOW_EMPTY_ROOT_PASSWORD=yes -e POSTGRES_HOST_AUTH_METHOD=trust "${options[@]}" "$image" "$@" > /dev/null
  for _ in $(seq 1 90); do
    case "$kind" in
      mysql) docker exec "s$port" mysqladmin ping -h 127.0.0.1 --silent > /dev/null 2>&1 && return ;;
      mariadb) docker exec "s$port" mariadb-admin ping -h 127.0.0.1 --silent > /dev/null 2>&1 && return ;;
      postgres) docker exec "s$port" pg_isready -U postgres -h 127.0.0.1 > /dev/null 2>&1 && return ;;
    esac
    sleep 1
  done
  echo "no server on $port"; docker logs "s$port" | tail -20
}

# measure <name> <port> <settings>
measure() {
  local folder=src/mysql
  export MEASURE_NAME="$image $1" MEASURE_SET="${3:-}" MEASURE_SESSION="${4:-}"
  if [ "$kind" = postgres ]; then
    folder=src/postgres
    export MEASURE_PG_URL="postgres://postgres@127.0.0.1:$2/postgres"
  else
    export MEASURE_URL="mysql://root@127.0.0.1:$2"
  fi
  pnpm --filter @procedures/datastore exec vitest run "$folder/zz-measure.test.ts" --disable-console-intercept
}

# "sync" tells how long one flush takes on the disk of the runner.
start 4001 --
df -h / /var/lib/docker
measure default 4001
if [ "$kind" = postgres ]; then
  measure no-sync-commit 4001 "ALTER SYSTEM SET synchronous_commit = off;ALTER SYSTEM SET fsync = off;SELECT pg_reload_conf()"
  data=/var/lib/postgresql/data
  [ "$image" = postgres:18 ] && data=/var/lib/postgresql
else
  measure keys-off 4001 "" "SET SESSION foreign_key_checks = 0"
  measure few-flushes 4001 "SET GLOBAL sync_binlog = 0;SET GLOBAL innodb_flush_log_at_trx_commit = 0"
  data=/var/lib/mysql
fi
docker rm -f s4001 > /dev/null
start 4002 --tmpfs "$data" --
measure memory-disk 4002
[ "$kind" = postgres ] || measure memory-disk-few-flushes 4002 "SET GLOBAL sync_binlog = 0;SET GLOBAL innodb_flush_log_at_trx_commit = 0"
docker rm -f s4002 > /dev/null
if [ "$kind" = mysql ]; then
  start 4003 -- --skip-log-bin
  measure no-binlog 4003
  docker rm -f s4003 > /dev/null
fi
exit 0
