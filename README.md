# Blog Application

[![Tests](https://github.com/rdandrow/rd-blog/actions/workflows/tests.yml/badge.svg?branch=develop)](https://github.com/rdandrow/rd-blog/actions/workflows/tests.yml)
[![Lint](https://github.com/rdandrow/rd-blog/actions/workflows/lint.yml/badge.svg?branch=develop)](https://github.com/rdandrow/rd-blog/actions/workflows/lint.yml)

A multi-author blog: public posts with search, tags, comments, likes, and follows, and an admin area for writing posts and managing users and invitations. Every account uses two-factor authentication.

**Stack:** Laravel 13 (PHP 8.4) · Node 22.13 or later · Inertia 3 · Vue 3 + TypeScript · Tailwind v4 · PostgreSQL 16 · Pest and Vitest. Versions are in `composer.json` and `package.json`.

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

# Let the browser load uploaded images
php artisan storage:link

# Serve: app on :8000, plus queue worker, logs, and Vite with hot reload
composer dev
```

Visit `http://localhost:8000`

**Accounts after seeding** (all with password `password`): master admin `ryan@example.com`; admins `sarah@example.com` and `mike@example.com`; admin authors `emily@example.com`, `james@example.com`, `priya@example.com`, and `alex@example.com`.

Two-factor authentication is mandatory. These accounts are seeded without 2FA, so the first login goes through 2FA setup and needs an authenticator app. (For the dashboard's adoption metric, the seeder turns on 2FA for other users, as many as about 45% of all users; nobody can log in as those.) To reset an account after setting up 2FA, so it goes through setup again:

```bash
php artisan tinker --execute 'App\Models\User::where("email", "ryan@example.com")->update(["two_factor_secret" => null, "two_factor_recovery_codes" => null, "two_factor_confirmed_at" => null]);'
```

## Where to look next

- [CLAUDE.md](CLAUDE.md): the project's rules and every command (tests, lint, types, build). It applies to people and AI coding agents alike.
- [docs/architecture.md](docs/architecture.md): how the database, search, caching, and scheduled jobs work, and what running the app needs (environment variables, the scheduler).
- [docs/ROADMAP.md](docs/ROADMAP.md): the current cleanup plan, and known issues not yet fixed, including what must happen before the first deploy.
- [tests/docs/README.md](tests/docs/README.md): how the test suites are laid out.
- CI: [.github/workflows/tests.yml](.github/workflows/tests.yml) (migrations and their rollback, the full-text search check, build, Pest, Vitest) and [.github/workflows/lint.yml](.github/workflows/lint.yml) (Pint, Prettier, ESLint, types, PHPStan, and a dependency audit). Both must pass to merge into `develop` or `main`. Neither needs repository secrets.
- Dependencies: [.github/dependabot.yml](.github/dependabot.yml) holds the update schedule, the groups, and why each held package is held.

## Development workflow

Work follows [docs/ROADMAP.md](docs/ROADMAP.md): a branch and PR per item (or per batch of related items), test-first, merged into `develop`. Releases are a PR from `develop` into `main`.

Agent workflows (work steps, test reviews, browser checks, dependency upgrades, CI) come from the [agent-skills-kit](https://github.com/rdandrow/agent-skills-kit) plugins, a separate repo enabled in [.claude/settings.json](.claude/settings.json). The kit skills read this repo's facts (commands, ports, branches) from [.claude/project-profile.md](.claude/project-profile.md); repo-specific skills, such as `postgres-local`, live in `.claude/skills/`.
