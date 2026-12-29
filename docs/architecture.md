# Architecture

How the database, search, caching, and scheduled jobs work, and what running the
app needs. The code is the source of truth; this covers what reading it won't tell
you quickly: the reasons, the environment, and the traps. Commands are in
[CLAUDE.md](../CLAUDE.md).

## Database

PostgreSQL 16 only. Search, JSONB, and partial indexes are Postgres features, and
the tests run against Postgres too.

- **Set `DB_CONNECTION=pgsql`.** `config/database.php` falls back to SQLite when it's
  unset. Every Postgres-only migration then does nothing, and search quietly
  becomes `LIKE`. `.env.example` sets it.
- **TLS:** `DB_SSLMODE` defaults to `prefer`. Use `require` in production, or
  `verify-ca`/`verify-full` once certificates are set up.
- **Connection pooling:** the repo has no pooler, and no pool settings: the
  pool's size and mode are PgBouncer's own configuration. To use PgBouncer, point
  `DB_HOST`/`DB_PORT` (usually 6432) at it. Laravel uses real server-side prepared statements
  (`PDO::ATTR_EMULATE_PREPARES` is false), so in **transaction** mode either run
  a PgBouncer that tracks prepared statements (`max_prepared_statements` above 0),
  or add `PDO::ATTR_EMULATE_PREPARES => true` to the `pgsql` connection's
  `options`. The app itself uses no session-level features (advisory locks,
  `LISTEN`/`NOTIFY`, session `SET`), which transaction mode would break. Laravel does run
  `SET search_path` when it connects (`search_path` in `config/database.php`).
- **`pg_stat_statements`:** migration `2026_02_17_155710` tries to create it. In
  `local` and `testing` it skips quietly when it lacks the privilege. In any other
  environment it **throws**, unless the database user can `CREATE EXTENSION` or a
  superuser created it first. Nothing in the app reads it.

### Migrations

- Never edit one that has shipped: add a new one (see CLAUDE.md).
- Postgres-specific index migrations use `CREATE`/`DROP INDEX CONCURRENTLY`, which can't run in a
  transaction, so they set `public $withinTransaction = false`
  (`PostgreSQLMigrationSafetyTest` checks this). They return early when the driver
  isn't `pgsql`.
- Every `down()` must undo its `up()`: CI runs `migrate`, `migrate:rollback`, then
  `migrate` again.

### Indexes

`PostgreSQLIndexPerformanceTest` pins the exact set on `blog_posts`, `comments`,
`blog_post_likes`, and `user_follows`. Changing that list is a deliberate decision.
Besides primary keys and unique constraints, these remain:

| Index | Serves |
|---|---|
| `blog_posts_published_date_index` | published posts, newest first (partial: `is_published`) |
| `blog_posts_featured_published_index` | featured posts, newest first |
| `blog_posts_user_drafts_covering_index` | an author's posts by status, a regular admin's drafts page included; the only general `user_id` index on `blog_posts` |
| `blog_posts_user_published_count_index` | per-author published counts and dashboard joins, as index-only scans |
| `blog_posts_tags_gin_index` | every tag filter (`tags::jsonb @> ...`) |
| `blog_posts_search_index` | full-text search (below) |
| `comments_thread_index` | a post's top-level comments, newest first: the post page loads them all (`parent_id IS NULL`, no limit), and this index gives both the filter and the order |
| `comments_blog_post_id_index`, `comments_parent_id_index`, `comments_user_id_index` | comment counts, replies, and a user's comments |
| `blog_post_likes_post_id_index`, `blog_post_likes_user_id_index` | like counts and a user's likes |
| `user_follows_follower_id_index`, `user_follows_following_id_index` | follower and following lists |
| `idx_invitation_status`, `users_last_active_at_index` | invitation lists and active-user metrics |

`tags` is a `json` column, which has no GIN operator class, so the index is on
`(tags::jsonb) jsonb_path_ops`. "Published" also means `published_at <= now()`,
which is a runtime filter, not part of any index predicate.

**How the set was chosen (December 2026).** Every query the test suite runs was
captured (519 distinct), then `EXPLAIN`ed on the dev schema with
`enable_seqscan = off`, so the planner names the index it would pick. Indexes no
query ever picked were dropped (migration `2026_12_12_000000`, 21 in all): 16
partial indexes for hardcoded tag names, which the GIN index already serves, and
covering indexes that duplicated a smaller one with the same key. No query lost its
index. A later migration (`2026_12_29_000000`) dropped the index on an author's
unpublished posts after the same check: the drafts lists also include scheduled posts,
so no app query could use it. A master admin's drafts page lists every author's posts, and
reads the whole table with or without that index.

Small data hides one thing this check can't show: an index whose value is the
**order** it returns rows in. On a few rows, the planner happily reads a
single-column index and sorts in memory, so `comments_thread_index` was never
picked, yet on a post with thousands of comments it saves reading every reply and
sorting. Read the query (its filter, its `ORDER BY`, and whether it has a `LIMIT`)
before dropping an index the check calls unused.

The published covering index INCLUDEd every column the listing query selects, so
at volume it could have served listings as an index-only scan. (The featured one
lacked `is_featured`, so it never could.) It was dropped anyway: listings are
page-sized (`LIMIT` 4 to 50), and the plain partial index gives the same order,
so an early page reads only that many rows from the table. Deep pages are the
exception: `OFFSET` pagination reads offset plus limit rows, so page 500 of 50
reads about 25,000. Meanwhile, the covering index copied most of each post on
every write. If deep listing pages slow down at real volume, check this first:
the migration's `down()` restores it exactly. The data was small, so this shows which
indexes can serve the app's queries, not how they perform at volume. To justify a
new index, repeat the check for the query it serves.

## Full-text search

On Postgres, search matches
`to_tsvector(lang, title || excerpt || content) @@ plainto_tsquery(lang, ?)`,
where `lang` comes from `DB_FTS_LANGUAGE` (default `english`). Other drivers use
`LOWER(...) LIKE`.

**The language is fixed when the index is built.** `blog_posts_search_index` is
built with the language configured when its migration runs. Changing
`DB_FTS_LANGUAGE` later doesn't rebuild it, and the index stops matching the
queries. `php artisan db:check-fts-language` reports a mismatch, and CI runs it
after migrating. To change the language, add a migration that runs
`DROP INDEX CONCURRENTLY` and `CREATE INDEX CONCURRENTLY` for the index with the
new language, following `2026_02_16_000000`. The language name must match
`^[a-zA-Z0-9_.]+$`.

## Caching

### Blog data (`app/Services/Concerns/CachesBlogData.php`)

- **What's cached:** the landing page (featured and recent posts) and the tag and
  author lists. Listings filtered by tag or author are cached; searches and the
  paginated `/blog` listing are not.
- **Keys:** if the cache store supports tags (array, Redis, Memcached), entries go
  under the tag `blog_posts`. Otherwise, including the default
  `CACHE_STORE=database`, keys are versioned (`blog:v{n}:...`), and the version
  lives under `blog:cache_version`.
- **Invalidation:** saving or deleting a `BlogPost` flushes the tag or bumps the
  version, and clears the dashboard cache. Renaming or deleting a `User` clears
  both too: both caches show author names, and a user's posts go by a database
  cascade that fires no `BlogPost` events. Other user saves don't. A bump leaves old entries to expire.
  `cache:clear` resets the version to 1, which is safe because it clears the
  entries too.
- **Expiry:** one hour, but never past the next scheduled post's `published_at`.
  No event fires when a post goes live, so the cache has to expire then.
- **Failure:** if the cache backend errors, the app logs a warning and queries the
  database directly.

### Admin dashboard (`config/dashboard.php`)

| Variable | Default | Effect |
|---|---|---|
| `DASHBOARD_CACHE_ENABLED` | `true` | cache dashboard metrics |
| `DASHBOARD_CACHE_TTL_SECONDS` | `600` | how long metrics stay cached |
| `DASHBOARD_CACHE_WARM_ENABLED` | `true` | every 5 minutes, the scheduler fills cache entries that are missing or expired |
| `DASHBOARD_VIEWS_RETENTION_DAYS` | unset (keep all) | the scheduler deletes older `blog_post_views` rows daily |

A `BlogPost` save or delete, a `User` rename or delete, a comment, like, or
follow added or removed, and a view-pruning run that deletes rows all clear the
dashboard cache at once. Other user changes (new users and invitations, 2FA confirmed or
disabled, invitation cleanup) show up when the cache expires.

Pruning views lowers the lifetime totals the dashboard shows, which is why it's
off by default. View tracking is best-effort: a failure is logged and never breaks
the page. Crawlers, `HEAD` requests, and prefetches aren't counted. Active-user
metrics come from `users.last_active_at`, which only has data from when that column
was added.

## Uploaded images

`BlogImageService` stores images in `storage/app/public/blog-images` and saves
their `/storage/...` address on the post. The browser reaches them through the
`public/storage` link, so run `php artisan storage:link` once on each machine or
server; without it, uploading works but the images don't load. Keep
`storage/app/public` between deploys: the database holds only the addresses.

## Scheduled jobs

The schedule is in `bootstrap/app.php`. Production needs the scheduler running:

```
* * * * * php /path/to/artisan schedule:run >> /dev/null 2>&1
```

It runs `invitations:cleanup` (daily), `dashboard:warm-metrics-cache` (every 5
minutes, when enabled), and `dashboard:prune-views` (daily, only with a retention
window set). Queued mail also needs a queue worker (`php artisan queue:work`);
`composer dev` starts one locally.

## Query logging

`AppServiceProvider` logs queries only when `APP_ENV` is `local` or `staging`:

- over 100 ms at WARNING, and over 500 ms at ERROR with a stack trace, whatever
  `APP_DEBUG` is;
- more than 50 queries in one request, as a possible N+1, only with
  `APP_DEBUG=true`, and only for HTTP requests (never console commands or tests).

Bindings are logged as `[REDACTED]` unless `LOG_QUERY_BINDINGS=true`. Even then,
strings stay redacted: only nulls, booleans, numbers, and dates are logged. The
variable is read from the process environment rather than through `config()`, so
after `config:cache` it must be set in the real environment, not only in `.env`.

## Tests and CI

The local Postgres setup, the parallel test databases, and their cleanup are in
the `postgres-local` skill (`.claude/skills/postgres-local/`). CI's Postgres
service and steps are in `.github/workflows/tests.yml`. CI's credentials fall back
to defaults, so it needs no secrets. Its Postgres user is a superuser and the local
one isn't, so a migration that needs a superuser behaves differently in each (see
the project profile's **CI quirks**).
