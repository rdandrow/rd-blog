<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * CREATE and DROP INDEX CONCURRENTLY can't run inside a transaction.
     */
    public $withinTransaction = false;

    /**
     * No query uses this index: the drafts lists also include scheduled posts, so they
     * never filter on is_published = false alone. blog_posts_user_drafts_covering_index
     * finds one author's posts.
     */
    public function up(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return;
        }

        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS blog_posts_drafts_by_author_index');
    }

    /**
     * Restores the index as 2026_02_16_000000 built it.
     */
    public function down(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return;
        }

        DB::statement('
            CREATE INDEX CONCURRENTLY IF NOT EXISTS blog_posts_drafts_by_author_index
            ON blog_posts (user_id, updated_at DESC)
            WHERE is_published = false
        ');
    }
};
