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
     * Indexes no query the app runs ever chose, even with sequential scans turned off
     * (see docs/architecture.md): the per-tag partial indexes (the GIN index on tags
     * serves every tag filter), covering indexes that duplicate a smaller index with
     * the same key, and comments_thread_index, whose queries comments_blog_post_id_index
     * serves. Name => definition after "CREATE INDEX <name>", so down() restores each
     * exactly as 2026_02_16_000000, 2026_02_17_230335, and 2026_02_17_232335 built it.
     *
     * @var array<string, string>
     */
    private const INDEXES = [
        'blog_post_likes_covering_index' => 'ON blog_post_likes USING btree (blog_post_id, user_id) INCLUDE (id, created_at)',
        'blog_posts_featured_covering_index' => 'ON blog_posts USING btree (published_at DESC, id) INCLUDE (title, slug, excerpt, featured_image, tags, reading_time, user_id, created_at, updated_at) WHERE ((is_published = true) AND (is_featured = true))',
        'blog_posts_published_covering_index' => 'ON blog_posts USING btree (published_at DESC, id) INCLUDE (title, slug, excerpt, featured_image, tags, is_featured, reading_time, user_id, created_at, updated_at) WHERE (is_published = true)',
        'blog_posts_published_tags_index' => 'ON blog_posts USING btree (id) INCLUDE (tags) WHERE ((is_published = true) AND (tags IS NOT NULL))',
        'blog_posts_tag_api_index' => 'ON blog_posts USING gin (((tags)::jsonb) jsonb_path_ops) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["API"]\'::jsonb))',
        'blog_posts_tag_backend_index' => 'ON blog_posts USING gin (((tags)::jsonb) jsonb_path_ops) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["Backend"]\'::jsonb))',
        'blog_posts_tag_database_index' => 'ON blog_posts USING gin (((tags)::jsonb) jsonb_path_ops) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["Database"]\'::jsonb))',
        'blog_posts_tag_frontend_index' => 'ON blog_posts USING gin (((tags)::jsonb) jsonb_path_ops) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["Frontend"]\'::jsonb))',
        'blog_posts_tag_javascript_date_index' => 'ON blog_posts USING btree (published_at DESC) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["JavaScript"]\'::jsonb))',
        'blog_posts_tag_javascript_index' => 'ON blog_posts USING gin (((tags)::jsonb) jsonb_path_ops) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["JavaScript"]\'::jsonb))',
        'blog_posts_tag_laravel_date_index' => 'ON blog_posts USING btree (published_at DESC) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["Laravel"]\'::jsonb))',
        'blog_posts_tag_laravel_index' => 'ON blog_posts USING gin (((tags)::jsonb) jsonb_path_ops) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["Laravel"]\'::jsonb))',
        'blog_posts_tag_performance_index' => 'ON blog_posts USING gin (((tags)::jsonb) jsonb_path_ops) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["Performance"]\'::jsonb))',
        'blog_posts_tag_php_date_index' => 'ON blog_posts USING btree (published_at DESC) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["PHP"]\'::jsonb))',
        'blog_posts_tag_php_index' => 'ON blog_posts USING gin (((tags)::jsonb) jsonb_path_ops) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["PHP"]\'::jsonb))',
        'blog_posts_tag_tips_index' => 'ON blog_posts USING gin (((tags)::jsonb) jsonb_path_ops) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["Tips"]\'::jsonb))',
        'blog_posts_tag_tutorial_date_index' => 'ON blog_posts USING btree (published_at DESC) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["Tutorial"]\'::jsonb))',
        'blog_posts_tag_tutorial_index' => 'ON blog_posts USING gin (((tags)::jsonb) jsonb_path_ops) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["Tutorial"]\'::jsonb))',
        'blog_posts_tag_vue_js_date_index' => 'ON blog_posts USING btree (published_at DESC) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["Vue.js"]\'::jsonb))',
        'blog_posts_tag_vue_js_index' => 'ON blog_posts USING gin (((tags)::jsonb) jsonb_path_ops) WHERE ((is_published = true) AND ((tags)::jsonb @> \'["Vue.js"]\'::jsonb))',
        'comments_thread_covering_index' => 'ON comments USING btree (blog_post_id, parent_id, created_at DESC) INCLUDE (id, user_id, content, updated_at)',
        'comments_thread_index' => 'ON comments USING btree (blog_post_id, parent_id, created_at DESC)',
    ];

    public function up(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return;
        }

        foreach (array_keys(self::INDEXES) as $name) {
            DB::statement("DROP INDEX CONCURRENTLY IF EXISTS {$name}");
        }
    }

    public function down(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return;
        }

        foreach (self::INDEXES as $name => $definition) {
            DB::statement("CREATE INDEX CONCURRENTLY IF NOT EXISTS {$name} {$definition}");
        }
    }
};
