<?php

namespace App\Services;

use App\Models\BlogPost;
use App\Services\Concerns\CachesBlogData;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;

class BlogPostService
{
    use CachesBlogData;

    /**
     * The per-page choices on the blog listing. The first is the default.
     */
    public const PER_PAGE_OPTIONS = [10, 25, 50];

    /**
     * Apply search and filter conditions to a query.
     *
     * @param  Builder<BlogPost>  $query
     * @param  array<string, mixed>  $filters
     * @return Builder<BlogPost>
     */
    public function applyFilters(Builder $query, array $filters): Builder
    {
        // Apply search filter
        if (! empty($filters['search'])) {
            $search = $filters['search'];

            // Use PostgreSQL full-text search for better performance
            if ($this->isPostgreSqlConnection($query)) {
                $language = config('database.full_text_search.language', 'english');
                $query->whereRaw(
                    "to_tsvector(?, coalesce(title, '') || ' ' || coalesce(excerpt, '') || ' ' || coalesce(content, '')) @@ plainto_tsquery(?, ?)",
                    [$language, $language, $search]
                );
            } else {
                // Fallback for other databases (portable case-insensitive pattern matching)
                $searchLower = strtolower($search);
                $query->where(function (Builder $q) use ($searchLower) {
                    $q->whereRaw('LOWER(title) LIKE ?', ["%{$searchLower}%"])
                        ->orWhereRaw('LOWER(excerpt) LIKE ?', ["%{$searchLower}%"])
                        ->orWhereRaw('LOWER(content) LIKE ?', ["%{$searchLower}%"]);
                });
            }
        }

        // Apply tag filter
        if (! empty($filters['tag'])) {
            $query->whereJsonContains('tags', $filters['tag']);
        }

        // Apply author filter
        if (! empty($filters['author'])) {
            $query->where('user_id', $filters['author']);
        }

        return $query;
    }

    /**
     * Determine whether the query is using a PostgreSQL connection.
     */
    protected function isPostgreSqlConnection(Builder $query): bool
    {
        return $query->getModel()->getConnection()->getDriverName() === 'pgsql';
    }

    /**
     * Get featured blog posts.
     */
    public function getFeaturedPosts(int $limit = 2, array $filters = []): Collection
    {
        // Use cache if no filters or only common filters
        if (empty($filters) || $this->isCacheable($filters)) {
            return $this->cacheFeaturedPosts($limit, $filters);
        }

        // Bypass cache for complex filters
        $query = BlogPost::with('author')
            ->published()
            ->where('is_featured', true);

        $query = $this->applyFilters($query, $filters);

        return $query->orderBy('published_at', 'desc')
            ->take($limit)
            ->get();
    }

    /**
     * Get recent blog posts (non-featured).
     */
    public function getRecentPosts(int $limit = 6, array $filters = []): Collection
    {
        // Use cache if no filters or only common filters
        if (empty($filters) || $this->isCacheable($filters)) {
            return $this->cacheRecentPosts($limit, $filters);
        }

        // Bypass cache for complex filters
        $query = BlogPost::with('author')
            ->published()
            ->where('is_featured', false);

        $query = $this->applyFilters($query, $filters);

        return $query->orderBy('published_at', 'desc')
            ->take($limit)
            ->get();
    }

    /**
     * Get a page of published posts, newest first, without their full content.
     *
     * @param  array<string, mixed>  $filters
     * @param  list<int>  $exceptIds
     * @return LengthAwarePaginator<int, BlogPost>
     */
    public function getPublishedPosts(array $filters = [], int $perPage = self::PER_PAGE_OPTIONS[0], array $exceptIds = []): LengthAwarePaginator
    {
        return $this->publishedPostsQuery($filters)
            ->whereNotIn('id', $exceptIds)
            // Capped because a huge page number overflows the database's offset
            ->paginate($perPage, page: min(LengthAwarePaginator::resolveCurrentPage(), 1_000_000));
    }

    /**
     * Published posts for a listing. The id breaks ties between equal publish times,
     * so a post can't repeat on, or go missing between, two pages.
     *
     * @param  array<string, mixed>  $filters
     * @return Builder<BlogPost>
     */
    private function publishedPostsQuery(array $filters): Builder
    {
        $query = BlogPost::with('author')
            ->select([
                'id', 'title', 'slug', 'excerpt', 'featured_image', 'user_id',
                'published_at', 'reading_time', 'tags', 'is_featured',
            ])
            ->published();

        return $this->applyFilters($query, $filters)
            ->orderBy('published_at', 'desc')
            ->orderBy('id', 'desc');
    }

    /**
     * Get all available tags from published posts.
     */
    public function getAvailableTags(): Collection
    {
        return $this->cacheAvailableTags();
    }

    /**
     * Get all authors who have published posts.
     */
    public function getAvailableAuthors(): Collection
    {
        return $this->cacheAvailableAuthors();
    }

    /**
     * Get data for the landing page.
     */
    public function getLandingPageData(array $filters = []): array
    {
        return [
            'featured_posts' => $this->getFeaturedPosts(2, $filters),
            'recent_posts' => $this->getRecentPosts(6, $filters),
            'available_tags' => $this->getAvailableTags(),
            'available_authors' => $this->getAvailableAuthors(),
        ];
    }

    /**
     * Get data for the blog listing page: the newest four featured posts lead page 1,
     * and the paginated list holds every other post.
     *
     * @param  array<string, mixed>  $filters
     */
    public function getBlogListingData(array $filters = [], int $perPage = self::PER_PAGE_OPTIONS[0]): array
    {
        $featured = $this->publishedPostsQuery($filters)->featured()->take(4)->get();
        $posts = $this->getPublishedPosts($filters, $perPage, $featured->modelKeys());

        return [
            'featured_posts' => $posts->onFirstPage() ? $featured : $featured->take(0),
            'posts' => $posts,
            'available_tags' => $this->getAvailableTags(),
            'available_authors' => $this->getAvailableAuthors(),
        ];
    }

    /**
     * Get the most recently published blog posts.
     *
     * Named "popular" for API intent, but ordered by published_at because
     * view/engagement tracking is not yet implemented. Replace the ordering
     * in cachePopularPosts() once real popularity metrics are available.
     */
    public function getPopularPosts(int $limit = 10): Collection
    {
        return $this->cachePopularPosts($limit);
    }

    /**
     * Get blog post statistics.
     */
    public function getPostStats(): array
    {
        return $this->cachePostStats();
    }

    /**
     * Check if filters are cacheable.
     *
     * Only cache common filter combinations to avoid cache pollution.
     */
    protected function isCacheable(array $filters): bool
    {
        // Only cache tag and author filters (most common)
        $allowedKeys = ['tag', 'author'];

        foreach (array_keys($filters) as $key) {
            if (! in_array($key, $allowedKeys)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Invalidate all blog caches.
     *
     * Call this after creating/updating/deleting posts.
     * This delegates to the model's cache invalidation logic.
     */
    public function invalidateCache(): void
    {
        BlogPost::invalidateBlogCache();
    }
}
