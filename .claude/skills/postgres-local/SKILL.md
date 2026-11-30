---
name: postgres-local
description: Set up, start, stop, and clean up rd-blog's local PostgreSQL 16 (the backend tests and the dev app both need it), including the parallel-test databases that pile up and the dev data and cache resets. Use with kit-dev:run-locally whenever Postgres is needed, when tests fail with database connection errors, and at the end of any session that started Postgres or ran `composer test`.
---

This holds the Postgres procedure that `kit-dev:run-locally` defers to through the
profile's **Run → Services** line. The general rules (check what's already running,
stop only what you started) come from that skill.

`phpunit.xml` defaults to `pgsql` on `127.0.0.1:5432`, database `rd_blog_test`, user
`rd_blog_user`. The suite uses Postgres-only features (full-text search, JSONB, partial
indexes), so SQLite won't work.

psql isn't linked by default, so start every shell command that uses it with:

```sh
export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"
```

## One-time setup

Already done on this machine. Ask the user before installing anything. The password
goes only into the gitignored `.env`. Never commit it or put it in `phpunit.xml`.

```sh
brew install postgresql@16
PW=$(openssl rand -hex 16)
psql postgres -v ON_ERROR_STOP=1 -v pw="$PW" <<'SQL'
CREATE USER rd_blog_user WITH PASSWORD :'pw' CREATEDB;
CREATE DATABASE rd_blog_dev OWNER rd_blog_user;
CREATE DATABASE rd_blog_test OWNER rd_blog_user;
SQL
# then, in the same shell: set DB_DATABASE=rd_blog_dev, DB_USERNAME=rd_blog_user,
# and DB_PASSWORD=$PW in .env
```

psql variables (`:'pw'`) only work in SQL sent on stdin, not with `-c`. `CREATEDB` is
required because `composer test` runs Pest with `--parallel`, which creates a database
for each worker.

## Start, use, stop

The server runs only while someone is working. Leave nothing behind.

**Check first, and write both results down:**

```sh
pg_isready -h 127.0.0.1 -q && echo already-running
brew services info postgresql@16 --json | jq -e '.[0].registered' # true, false, or an error
```

- **Already running:** the user started it. Use it, skip Start and Stop, leave it
  running at the end, and say so.
- **`registered: true`:** the user set it to launch at login (or at boot, if
  registered with `sudo`). That's their choice: never change it, and end the session
  with `kill`, not `stop` (below).
- **An error** (formula missing, or no `registered` field in an older Homebrew):
  don't guess. Ask the user before starting anything.

**Start (session only, and only if it wasn't running):**

```sh
brew services run postgresql@16    # NOT `start`: that also registers it to launch at login
for i in $(seq 60); do pg_isready -h 127.0.0.1 -q && break; sleep 0.5; done; pg_isready -h 127.0.0.1
```

**Stop, when the work session ends, and only if you started it** (not between
commands; tests need it all session). Drop the worker databases first (below), then:

```sh
# It wasn't registered when you checked: stop it, then confirm nothing launches at login.
brew services stop postgresql@16
brew services info postgresql@16 --json | jq -e '.[0].registered == false' >/dev/null \
  && echo "not registered" || echo "CHECK FAILED: registered, or brew/jq error"

# It WAS registered when you checked: stop it but keep the user's registration.
brew services kill postgresql@16
```

**`stop` also unregisters:** it deletes the login (or boot) registration, so running
it on a service the user registered silently removes their setting. That's why a
registered service ends with `kill`. The check uses `jq -e`, so a Homebrew error or a
missing field fails it instead of reading as "not registered". `registered` is
Homebrew's own record for this formula, so it also covers `sudo` registrations in
`/Library/LaunchDaemons` and ignores other Postgres versions (don't grep
`~/Library/LaunchAgents`: that matches other versions' files and misses those).

## Stale state, and how to clear it

| State | Goes stale when | Reset |
|---|---|---|
| `rd_blog_test_test_1..N` (parallel workers) | they pile up; Laravel keeps them, and neither `--drop-databases` nor its env var cleans them in this version | `psql postgres -Atc "select datname from pg_database where datname like 'rd\_blog\_test\_test\_%'" \| xargs -n1 dropdb --if-exists` |
| `rd_blog_test` | rarely: `RefreshDatabase` re-migrates it each run | nothing to do |
| `rd_blog_dev` data | migrations or seeders change, or manual testing leaves junk | `php artisan migrate:fresh --seed` (wipes dev data; ask first if the user may have content there) |
| dev cache (`CACHE_STORE=database`) | after reseeding, or when cache-version bugs are suspected | `php artisan cache:clear` |

Drop the worker databases at the end of any session that ran `composer test`, then
stop the server. Check for leftovers with
`psql postgres -Atc "select datname from pg_database where datname like 'rd_blog%'"`.
Only `rd_blog_dev` and `rd_blog_test` should remain.

`CACHE_STORE=database` locally and `array` in tests, so cache bugs can hide in tests.
Reproduce them in the running app.
