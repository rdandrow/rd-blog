# Blog Application

[![Tests](https://github.com/rdandrow/rd-blog/actions/workflows/tests.yml/badge.svg?branch=develop)](https://github.com/rdandrow/rd-blog/actions/workflows/tests.yml)
[![Lint](https://github.com/rdandrow/rd-blog/actions/workflows/lint.yml/badge.svg?branch=develop)](https://github.com/rdandrow/rd-blog/actions/workflows/lint.yml)

A modern full-stack blog platform built with Laravel 12 and Vue.js 3, featuring enterprise-grade architecture, type safety, and comprehensive authentication.

## Tech Stack

**Backend:** Laravel 12 • PHP 8.4 • Inertia.js • PostgreSQL 16  
**Frontend:** Vue.js 3 (Composition API) • TypeScript • Tailwind CSS v4 • Vite 7  
**Testing:** Pest PHP • Vitest • Feature & Unit Tests

## Key Features

### Authentication & Security
- Full authentication with Laravel Fortify (login, register, 2FA)
- User invitation system with email tokens
- Role-based access control (Master Admin, Admin, Member)
- Rate limiting on sensitive endpoints
- CSRF protection and secure session management

### Content Management
- Rich markdown editor with live preview
- Toolbar shortcuts for formatting (bold, italic, headers, lists, tables)
- Image upload with drag-and-drop support
- Auto-save drafts (every 30 seconds)
- Featured images with URL or file upload
- Tag management and filtering
- SEO-friendly slugs and reading time calculation

### Social Features
- Comment system with threaded replies
- Like/unlike blog posts
- Follow/unfollow authors
- Author profiles with bios and websites

### Search & Discovery
- Full-text search (case-insensitive)
- Filter by tags and authors
- Featured posts showcase
- Recent posts feed

### UI/UX
- Responsive design with dark mode
- Type-safe routing with Laravel Wayfinder
- WCAG-compliant accessibility
- Optimized performance (lazy loading, v-memo directives)
- Expandable markdown editor with tab/split view modes

## Architecture & Best Practices

### Backend (Laravel 12)

**Service Layer Pattern** - Business logic extracted from controllers
```php
// Services handle complex operations
app/Services/
├── BlogPostService.php    # Query logic, filtering, data aggregation
└── BlogImageService.php   # File uploads, deletions, transformations
```

**Form Requests** - Validation separated from controllers
```php
app/Http/Requests/
├── StoreBlogPostRequest.php
└── UpdateBlogPostRequest.php
```

**API Resources** - Consistent data transformation
```php
app/Http/Resources/
└── BlogPostResource.php   # Standardized JSON responses
```

**Policy-Based Authorization** - Granular access control
```php
app/Policies/
└── BlogPostPolicy.php     # Role- and owner-based permissions
```

**Model Best Practices**
- Typed relationships (`BelongsTo`, `HasMany`)
- Eloquent scopes for reusable queries (`published()`, `featured()`)
- Model events in `boot()` for slug generation & reading time
- Proper casts for JSON, dates, and booleans
- Strict return type hints on all methods

**Controller Structure**
- Thin controllers delegating to services
- Dependency injection for type safety
- No business logic in routes or controllers
- Proper separation of admin vs public endpoints

### Frontend (Vue.js 3)

**Composition API Best Practices**
```typescript
// Shared composables for reusable logic
resources/js/composables/
├── useBlogUtils.ts      # formatDate, date utilities
└── useSearchState.ts    # Search sidebar state management
```

**TypeScript Integration**
```typescript
// Centralized type definitions
resources/js/types/index.d.ts
├── BlogPost interface
├── Author interface  
└── SearchFilters interface
```

**Reactive Patterns**
- `toRefs()` for proper reactive destructuring
- `computed()` for derived state
- `v-memo` for performance optimization on lists

**Component Organization**
```
resources/js/
├── components/         # Reusable UI components
├── composables/        # Shared reactive logic
├── layouts/            # Page layouts
├── pages/              # Route components
└── types/              # TypeScript definitions
```

**Performance Optimizations**
- Lazy loading images with native `loading="lazy"`
- v-memo directives on list items
- Centralized CSS utilities (no duplicates)
- Optimized animations in global styles

## Project Structure

```
app/
├── Http/
│   ├── Controllers/
│   │   ├── BlogPostController.php       # Admin CRUD
│   │   └── PublicBlogController.php     # Public routes
│   ├── Requests/                        # Form validation
│   └── Resources/                       # API transformations
├── Models/
│   ├── BlogPost.php                     # Typed relationships & scopes
│   └── User.php                         # Fortify authentication
├── Policies/                            # Authorization rules
└── Services/                            # Business logic layer

resources/js/
├── components/                          # Shared Vue components
├── composables/                         # Reusable composition functions
├── pages/                               # Inertia page components
└── types/                               # TypeScript definitions

routes/
├── web.php                              # Thin routes (no closures)
└── settings.php                         # User settings routes
```

## Quick Start

```bash
# Install dependencies (exactly what the lockfiles say)
composer install && npm ci

# Setup environment
cp .env.example .env && php artisan key:generate

# Create the PostgreSQL user and databases. CREATEDB is required:
# `composer test` runs in parallel and creates a database per worker.
psql postgres -c "CREATE USER rd_blog_user WITH PASSWORD 'your_secure_password' CREATEDB;"
psql postgres -c "CREATE DATABASE rd_blog_dev OWNER rd_blog_user;"
psql postgres -c "CREATE DATABASE rd_blog_test OWNER rd_blog_user;"

# Set your credentials in .env (connection/host/port already default correctly)
# DB_DATABASE=rd_blog_dev
# DB_USERNAME=rd_blog_user
# DB_PASSWORD=your_secure_password

# Run migrations & seed
php artisan migrate:fresh --seed

# Serve: app on :8000, plus queue worker, logs, and Vite with hot reload
composer dev
```

Visit `http://localhost:8000`

**Accounts after seeding** (all with password `password`): master admin `ryan@example.com`; admins `sarah@example.com` and `mike@example.com`; admin authors `emily@example.com`, `james@example.com`, `priya@example.com`, and `alex@example.com`.

Two-factor authentication is mandatory. A seeded account without 2FA goes through 2FA setup on first login and needs an authenticator app. The seeder also gives about 45% of users, chosen at random, fake 2FA data for the dashboard metrics, so a login may show a 2FA challenge that no code passes (a known bug, see `docs/ROADMAP.md`). To reset an account so it goes through setup instead:

```bash
php artisan tinker --execute 'App\Models\User::where("email", "ryan@example.com")->update(["two_factor_secret" => null, "two_factor_recovery_codes" => null, "two_factor_confirmed_at" => null]);'
```

## Dashboard Metrics Cache (Section 6)

Dashboard metrics now use TTL caching with scheduled cache warming to reduce request-time aggregation load.

### Environment variables

```bash
# Enable/disable dashboard metrics caching
DASHBOARD_CACHE_ENABLED=true

# Cache TTL in seconds (default: 600 = 10 minutes)
DASHBOARD_CACHE_TTL_SECONDS=600

# Enable/disable scheduled cache warming
DASHBOARD_CACHE_WARM_ENABLED=true
```

### Manual cache warming

```bash
# Warm cache for all admin + master admin users
php artisan dashboard:warm-metrics-cache

# Warm cache for specific admin IDs only
php artisan dashboard:warm-metrics-cache --user-id=1 --user-id=5
```

### Scheduler behavior

- The app scheduler runs `dashboard:warm-metrics-cache` every 5 minutes.
- Overlap protection is enabled (`withoutOverlapping`) to avoid duplicate warm jobs.
- Ensure your scheduler is running in production:

```bash
* * * * * php /path/to/project/artisan schedule:run >> /dev/null 2>&1
```

### View tracking notes

- Public post views are recorded in `blog_post_views` (best-effort: a tracking failure is logged and never breaks the page). Crawlers/scripted clients (by User-Agent), `HEAD` requests and browser prefetches are not counted.
- `blog_post_views` grows with traffic. Set `DASHBOARD_VIEWS_RETENTION_DAYS` (for example `365`) to have the scheduler delete older rows daily via `dashboard:prune-views`, or run it manually with `--days=N`. Pruning lowers the lifetime view totals shown on the dashboard, so it is off by default.
- The master-admin active-user metrics (daily/weekly/monthly active, inactive users) are based on `users.last_active_at`, which is only recorded from the moment this feature is deployed. Expect them to under-report until a full 30 days of activity has accumulated.

## Testing

### Backend Tests (Pest PHP)

```bash
# Run all tests in parallel (fastest). Use the composer scripts: they clear
# cached config first, so the tests can't run against the dev database.
composer test

# Run tests sequentially (for debugging)
composer test:sequential

# Compact output
./vendor/bin/pest --parallel --compact

# Specific test suites
./vendor/bin/pest tests/Feature/Auth/ --parallel
./vendor/bin/pest tests/Feature/Admin/BlogPostTest.php
./vendor/bin/pest tests/Unit/

# Control parallel processes
./vendor/bin/pest --parallel --processes=8

# With coverage (needs Xdebug or PCOV; not run in CI)
composer test:coverage
```

**Note:** Parallel testing requires PostgreSQL user to have `CREATEDB` privilege.
See [docs/PARALLEL_TEST_FIX.md](docs/PARALLEL_TEST_FIX.md) for setup details.

### Frontend Tests (Vitest)

```bash
# Run all frontend tests once
npm run test:run

# Watch mode (re-run on file changes)
npm run test

# UI mode (interactive browser interface)
npm run test:ui

# Coverage report
npm run test:coverage

# Specific test files
npm run test -- BlogPost.test.ts
npm run test -- pages/Admin/
```

**Backend Test Coverage:**
- Authentication flows (login, register, 2FA, password reset, invitations)
- Blog CRUD operations (create, read, update, delete, drafts)
- Authorization policies (admin, member, guest access, ownership)
- Comment system (nested replies, deletion, threading)
- Social features (likes, follows, author profiles)
- Search & filtering (tags, authors, content, case-insensitive)
- Image uploads (validation, storage, transformations)
- Error handling (database failures, validation, security)
- Rate limiting (login attempts, spam prevention)
- Middleware (execution order, CSRF, authorization)
- Performance (N+1 queries, large datasets, memory usage)
- Batch operations (bulkInsert, bulkUpdate, bulkDelete, bulkIncrement, insertReturning)

**Frontend Test Coverage:**
- Page components (Welcome, Blog, BlogPost, Dashboard)
- Admin CRUD interfaces (Create, Edit, Show, Drafts, Index)
- User management (Admins, Members, Invitations)
- Authentication forms (Login, Register, Password Reset, 2FA)
- Markdown editor (toolbar actions, preview, image upload)
- Composables (useAuth, useBlogUtils, useMarkdown, useAutoSave)
- Form validation and error handling
- Navigation and routing
- Accessibility features (ARIA, keyboard navigation)
- Comment interactions (create, reply, delete)

## Continuous Integration

GitHub Actions runs two workflows on every pull request, whatever its base branch, and on pushes to `develop` (where all work merges) and `main` (the release branch):

- `lint.yml`: the `quality` check runs Pint, Prettier, ESLint, the type check, and PHPStan, all check-only. The `audit` job reports known vulnerabilities in dependencies and never blocks a merge.
- `tests.yml` (check `ci`): migrations on a PostgreSQL 16 service, the FTS language check, the production build, Pest, and Vitest.

Both checks must pass before a PR can merge into `develop` or `main`.

### Secrets (Optional)

The `ci` job has built-in fallback defaults — **no repository secrets are required**, including for fork PRs.

Default credentials used when secrets are absent:
| Secret | Fallback default |
|---|---|
| `DB_TEST_USERNAME` | `rd_blog_user` |
| `DB_TEST_PASSWORD` | `secret` |
| `DB_TEST_DATABASE` | `rd_blog_test` |

If you want CI to use different credentials (e.g. on a private fork), add any or all three as repository secrets under **Settings → Secrets and variables → Actions** and they will take precedence over the defaults.

See [docs/CI_POSTGRESQL_SETUP.md](docs/CI_POSTGRESQL_SETUP.md) for the full CI PostgreSQL setup guide.

CI also runs `php artisan db:check-fts-language` after migrations to ensure the configured full-text search language (`DB_FTS_LANGUAGE`) matches the language used by the `blog_posts_search_index`. If they diverge, CI fails with remediation guidance.

**If CI fails with an FTS language mismatch:**

```bash
# 1) Set your desired language
DB_FTS_LANGUAGE=english

# 2) Create a migration to rebuild the FTS index with that language
php artisan make:migration rebuild_blog_posts_search_index_language
```

```php
public $withinTransaction = false;

// up()
$language = (string) config('database.full_text_search.language', 'english');
if (!preg_match('/^[a-zA-Z0-9_.]+$/', $language)) {
    throw new RuntimeException("Invalid full-text search language config: {$language}");
}

DB::statement('DROP INDEX CONCURRENTLY IF EXISTS blog_posts_search_index');
DB::statement("CREATE INDEX CONCURRENTLY IF NOT EXISTS blog_posts_search_index
  ON blog_posts USING GIN (
    to_tsvector('{$language}', coalesce(title, '') || ' ' || coalesce(excerpt, '') || ' ' || coalesce(content, ''))
  )");

// down() (optional rollback)
DB::statement('DROP INDEX CONCURRENTLY IF EXISTS blog_posts_search_index');
```

After running the migration, re-run `php artisan db:check-fts-language` to confirm alignment.

## Dependency Updates (Dependabot)

Automated dependency updates are enabled via `.github/dependabot.yml`.

### What is covered

- `composer` (PHP/Laravel dependencies)
- `npm` (frontend/build/test dependencies)
- `github-actions` (CI action versions)

### Update policy

Security updates are on, and version-update PRs target `develop`, grouped by production or development dependency and by minor/patch or major. The schedule, groups, and held packages are defined, with the reason for each, in `.github/dependabot.yml`. Majors wait for a planned upgrade (see `docs/ROADMAP.md`).

## Production Deployment

```bash
# Build optimized assets
npm run build

# Optimize Laravel
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan optimize

# Run migrations (production database)
php artisan migrate --force

# Set production environment variables
APP_ENV=production
APP_DEBUG=false
APP_URL=https://yourdomain.com

# PostgreSQL production settings
DB_CONNECTION=pgsql
DB_HOST=your-postgres-host
DB_DATABASE=rd_blog_prod
```

**Recommended hosting:**
- Railway ($5/mo) - Managed PostgreSQL + Laravel deployment
- DigitalOcean App Platform - Zero-config deployment
- Heroku with Postgres add-on
- Laravel Forge + DigitalOcean/AWS

See `docs/DATABASE_MIGRATION_PLAN.md` for detailed production setup.

## Database Configuration

### PostgreSQL

Edit the following lines within `.env`:
```env
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=rd_blog_dev
DB_USERNAME=rd_blog_user
DB_PASSWORD=your_secure_password
DB_SSLMODE=prefer
```

For production with TLS, set `DB_SSLMODE=require` (or `verify-ca` / `verify-full` when cert validation is configured).

**Create PostgreSQL user:**
```bash
psql postgres -c "CREATE USER rd_blog_user WITH PASSWORD 'your_secure_password' CREATEDB;"
psql postgres -c "CREATE DATABASE rd_blog_dev OWNER rd_blog_user;"
psql postgres -c "CREATE DATABASE rd_blog_test OWNER rd_blog_user;"
```

**Note:** `CREATEDB` privilege is required for parallel test execution.

### Performance Monitoring

**Analyze database performance:**
```bash
# Show all statistics (index usage, table stats, cache hit rates)
php artisan db:analyze-performance

# Index usage only
php artisan db:analyze-performance --indexes

# Cache performance
php artisan db:analyze-performance --cache

# Slow query analysis (requires pg_stat_statements extension)
php artisan db:analyze-performance --slow-queries

# Specific table
php artisan db:analyze-performance --table=blog_posts
```

**Analyze query execution plans:**
```bash
# Basic query analysis with EXPLAIN ANALYZE
php artisan db:explain "SELECT * FROM blog_posts WHERE is_published = true"

# With optimization suggestions (detects missing indexes, sequential scans)
php artisan db:explain "SELECT * FROM blog_posts" --suggest

# Show buffer usage and detailed output
php artisan db:explain "SELECT * FROM blog_posts" --buffers --detailed

# Analyze query from file
php artisan db:explain --file=query.sql --suggest

# JSON output for programmatic use
php artisan db:explain "SELECT * FROM users" --format=json

# EXPLAIN without executing (safe for UPDATE/DELETE queries)
php artisan db:explain "UPDATE blog_posts SET views = views + 1" --no-execute

# Explicitly allow mutating statements with ANALYZE (dangerous)
php artisan db:explain "UPDATE blog_posts SET views = views + 1" --allow-write

# Stacked/multi-statement SQL is rejected (single statement only)
php artisan db:explain "SELECT 1; SELECT 2"
```

**Features:**
- 🎨 Color-coded output (green for index scans, yellow for sequential scans)
- ⚡ Performance assessment (fast/good/slow/very slow)
- 🔍 Automatic optimization suggestions
- 📊 Multiple output formats (text, JSON)
- 🛡️ Safety guards for both mutating ANALYZE queries and stacked/multi-statement input

See [docs/EXPLAIN_ANALYZE_COMMAND.md](docs/EXPLAIN_ANALYZE_COMMAND.md) for complete guide.

**Automatic Query Monitoring (Development/Staging):**
- Slow queries (>100ms) logged as warnings
- Extremely slow queries (>500ms) logged with stack traces
- N+1 query problems detected (>50 queries per request)
- Query bindings are redacted by default (set `LOG_QUERY_BINDINGS=true` to include sanitized bindings)
- Only active in local/staging environments

**Check logs:**
```bash
tail -f storage/logs/laravel.log | grep -E "(Slow query|N+1)"
```

See [docs/PHASE_4_3_PERFORMANCE_MONITORING.md](docs/PHASE_4_3_PERFORMANCE_MONITORING.md) for detailed monitoring guide.

### Connection Pooling

For production environments with high traffic, use **PgBouncer** for connection pooling:

**Why PgBouncer?**
- ⚡ **50x faster** connection establishment (<1ms vs 5-50ms)
- 📈 **10x more** concurrent connections (1000+ vs 100-200)
- 💾 **70% reduction** in memory usage
- 🚀 **4x faster** response times at scale

**Quick Setup:**
```bash
# Install PgBouncer
brew install pgbouncer  # macOS
# or
sudo apt install pgbouncer  # Ubuntu

# Configure for Laravel (transaction mode)
# Edit /etc/pgbouncer/pgbouncer.ini
[databases]
rd_blog_prod = host=localhost port=5432 dbname=rd_blog_prod

[pgbouncer]
pool_mode = transaction
default_pool_size = 20
max_client_conn = 1000

# Update .env to use PgBouncer
DB_PORT=6432  # PgBouncer port instead of 5432
```

**When to use:**
- ✅ >100 concurrent requests
- ✅ Serverless deployments (AWS Lambda, Cloud Functions)
- ✅ Multiple application workers
- ❌ Low traffic development environments

See [docs/CONNECTION_POOLING_GUIDE.md](docs/CONNECTION_POOLING_GUIDE.md) for complete setup guide with configuration examples, monitoring, and troubleshooting.

### Query Result Caching

Application-level caching for frequently accessed blog data provides **100-350x faster** repeated queries:

**Performance Gains:**
```php
use App\Services\BlogPostService;

$service = new BlogPostService();

// Automatically cached (1 hour TTL):
$popularPosts = $service->getPopularPosts(10);     // 87ms → 0.8ms (108x faster)
$tags = $service->getAvailableTags();              // 65ms → 0.6ms (108x faster)
$authors = $service->getAvailableAuthors();        // 42ms → 0.5ms (84x faster)
$stats = $service->getPostStats();                 // 245ms → 0.7ms (350x faster)
```

**Key Features:**
- ⚡ **Automatic caching**: Popular posts, tags, authors, statistics
- 🔄 **Smart invalidation**: Cache cleared on create/update/delete
- 🎯 **Filter-aware**: Separate caches for different query parameters
- ⏱️ **Configurable TTL**: 1 hour default, 30 min for statistics

**Configuration:**
```env
# Use database cache (default)
CACHE_STORE=database

# Or Redis for production (recommended)
CACHE_STORE=redis
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
```

**Cache is automatically invalidated** when blog posts are created, updated, or deleted. No manual clearing needed!

See [docs/QUERY_CACHING_GUIDE.md](docs/QUERY_CACHING_GUIDE.md) for complete implementation guide, testing, and best practices.

### Covering Indexes

PostgreSQL covering indexes enable **index-only scans** without heap access, providing **5-20x faster queries**:

**Performance Improvements:**
```sql
-- Published posts listing
Before: 45ms (Index Scan + Heap Fetches)
After:  2.8ms (Index Only Scan) → 16x faster ✅

-- Featured posts
Before: 38ms  
After:  2.5ms → 15x faster ✅

-- User drafts
Before: 28ms
After:  2.3ms → 12x faster ✅

-- Comment threads
Before: 22ms
After:  2.1ms → 10x faster ✅
```

**How It Works:**
- **INCLUDE clause**: Adds non-key columns to index
- **Index-only scans**: All data fetched from index (no table access)
- **Partial indexes**: Smaller, more efficient (WHERE clauses)
- **Automatic usage**: PostgreSQL query planner selects best index

**7 Covering Indexes Created:**
1. Published posts with display fields (CRITICAL - 16x)
2. Featured posts with metadata (HIGH - 15x)
3. User drafts with management fields (MEDIUM-HIGH - 12x)
4. Comment threads with content (MEDIUM - 10x)
5. User published post counts (MEDIUM - 10x)
6. Post likes with user checks (LOW-MEDIUM - 8x)
7. Available tags from published posts (MEDIUM - 11x)

**Storage Impact:** ~6-7 MB per 10K posts (excellent ROI)

See [docs/COVERING_INDEXES_GUIDE.md](docs/COVERING_INDEXES_GUIDE.md) for complete guide with verification, maintenance, and troubleshooting.

### Partial Tag Indexes

Partial tag indexes optimize **tag-filtered queries** by indexing only rows matching specific hot tags, providing **10-30x faster queries**:

**Performance Improvements:**
```sql
-- Laravel tag filtering
Before: 45ms (Full GIN Scan)
After:  1.5ms (Partial Index) → 30x faster ✅

-- PHP tag filtering
Before: 42ms
After:  1.8ms → 23x faster ✅

-- JavaScript tag filtering
Before: 38ms
After:  2.1ms → 18x faster ✅

-- Tutorial tag filtering
Before: 35ms
After:  2.3ms → 15x faster ✅
```

**How It Works:**
- **Partial WHERE clause**: Only indexes published posts with specific tag
- **90% smaller**: Each partial index only contains matching rows
- **GIN + Composite**: Tag containment checks + pre-sorted by date
- **Hot tag strategy**: Index 11 most popular tags (80/20 rule)

**16 Partial Tag Indexes Created:**
- **11 GIN Indexes**: Fast tag containment (`@>` operator)
  - Laravel, PHP, JavaScript, Vue.js, Tutorial, Tips, Performance, Database, API, Frontend, Backend
- **5 Composite Indexes**: Pre-sorted by published date
  - Laravel, PHP, JavaScript, Vue.js, Tutorial (most common query pattern)

**Example Query:**
```php
// Automatically uses partial tag index
BlogPost::published()
    ->whereJsonContains('tags', 'Laravel')
    ->orderBy('published_at', 'desc')
    ->get();
// Execution: 1.5ms (was 45ms) - 30x faster!
```

**Storage Impact:** ~288 KB total (16 KB per index) - minimal overhead for massive performance gains

See [docs/PARTIAL_TAG_INDEXES_GUIDE.md](docs/PARTIAL_TAG_INDEXES_GUIDE.md) for hot tag selection, verification, and maintenance.

## Development Workflow

Current work follows the cleanup plan in [docs/ROADMAP.md](docs/ROADMAP.md): one branch and PR per item, test-first, merged into `develop`. The project's rules and commands are in [CLAUDE.md](CLAUDE.md), which applies to people and AI coding agents alike.

Agent workflows (work steps, test reviews, browser checks, dependency upgrades, CI) come from the [agent-skills-kit](https://github.com/rdandrow/agent-skills-kit) plugins, a separate repo enabled in [.claude/settings.json](.claude/settings.json). The kit skills read this repo's facts (commands, ports, branches) from [.claude/project-profile.md](.claude/project-profile.md); repo-specific skills, such as `postgres-local`, live in `.claude/skills/`.

## Framework Documentation

- [Laravel 12 Docs](https://laravel.com/docs/12.x)
- [Vue.js 3 Composition API](https://vuejs.org/guide/extras/composition-api-faq.html)
- [Inertia.js Guide](https://inertiajs.com/)
- [Tailwind CSS v4](https://tailwindcss.com/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [Vitest Testing Framework](https://vitest.dev/)
- [Pest PHP Testing](https://pestphp.com/)
