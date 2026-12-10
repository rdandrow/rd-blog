<?php

namespace App\Services\Concerns;

use App\Models\BlogPost;
use App\Models\BlogPostLike;
use App\Models\Comment;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * Trait for caching blog-related data with automatic cache invalidation.
 *
 * Provides methods for caching expensive queries like popular posts,
 * tag lists, author lists, and post statistics.
 */
trait CachesBlogData
{
    /**
     * Cache TTL in seconds (default: 1 hour).
     */
    protected int $cacheTtl = 3600;

    /**
     * Cache key prefix for blog data.
     */
    protected string $cachePrefix = 'blog:';

    /**
     * Remember a cached value with the blog prefix.
     *
     * Uses cache tags for efficient invalidation when supported (Redis/Memcached).
     * For other drivers, includes a version number in the key for instant invalidation.
     *
     * @param  string  $key  Cache key (will be prefixed)
     * @param  callable  $callback  Callback to execute if cache miss
     * @param  int|null  $ttl  Time to live in seconds (null = use default)
     */
    protected function remember(string $key, callable $callback, ?int $ttl = null): mixed
    {
        $expiresAt = $this->expiryBeforeNextPublish($ttl ?? $this->cacheTtl);
        $driver = config('cache.default');

        try {
            // Use tags only when the active cache store reports support.
            if (Cache::supportsTags()) {
                $fullKey = $this->cachePrefix.$key;

                return Cache::tags(['blog_posts'])->remember($fullKey, $expiresAt, $callback);
            }

            // Fallback: Use versioned cache keys for instant invalidation
            // When cache is invalidated, the version bumps and old keys become stale
            $version = BlogPost::getCacheVersion();
            $versionedKey = $this->cachePrefix."v{$version}:".$key;

            return Cache::remember($versionedKey, $expiresAt, $callback);
        } catch (\Throwable $exception) {
            // Keep request paths alive when cache infrastructure is unavailable.
            Log::warning('Blog cache read-through failed; falling back to direct callback execution.', [
                'driver' => $driver,
                'key' => $this->cachePrefix.$key,
                'exception' => $exception::class,
                'message' => $exception->getMessage(),
            ]);

            return $callback();
        }
    }

    /**
     * When a value cached now must expire: after $ttl seconds, or when the next scheduled
     * post goes live if that's sooner. Nothing is saved at that moment, so no model event
     * clears the cache.
     *
     * Returned as a closure because the cache only calls it on a miss, so a hit costs no
     * query. $now is taken first, so a post that goes live while the value is being built
     * still counts as upcoming, and the value isn't kept.
     */
    private function expiryBeforeNextPublish(int $ttl): \Closure
    {
        $now = now();

        return function () use ($now, $ttl) {
            $expiresAt = $now->copy()->addSeconds($ttl);
            $nextPublish = BlogPost::where('is_published', true)
                ->where('published_at', '>', $now)
                ->min('published_at');

            return $nextPublish ? $expiresAt->min($nextPublish) : $expiresAt;
        };
    }

    /**
     * Forget a cached value.
     *
     * Uses the same driver-detection logic as remember() to delete the correct key.
     * For tagged stores (Redis/Memcached) it forgets within the 'blog_posts' tag.
     * For versioned stores it forgets the current versioned key (blog:v{n}:{key}).
     *
     * Note: For versioned stores, bumping the cache version via
     * BlogPost::invalidateBlogCache() (or BlogPost::bumpCacheVersion())
     * is the preferred way to invalidate all blog cache keys at once. Use forget() only
     * when you need to invalidate a single key without a full cache bust.
     *
     * @param  string  $key  Cache key (will be prefixed)
     */
    protected function forget(string $key): bool
    {
        if (Cache::supportsTags()) {
            return Cache::tags(['blog_posts'])->forget($this->cachePrefix.$key);
        }

        $version = BlogPost::getCacheVersion();
        $versionedKey = $this->cachePrefix."v{$version}:".$key;

        return Cache::forget($versionedKey);
    }

    /**
     * Get cache key for filtered data.
     *
     * @param  string  $baseKey  Base cache key
     * @param  array  $filters  Filters to include in key
     */
    protected function getFilteredCacheKey(string $baseKey, array $filters): string
    {
        if (empty($filters)) {
            return $baseKey;
        }

        // Sort filters for consistent cache keys
        ksort($filters);

        // Create hash of filters
        $filterHash = md5(json_encode($filters));

        return "{$baseKey}:{$filterHash}";
    }

    /**
     * Cache popular posts (by most recent published date).
     * Note: This uses published_at as a proxy for "popular" since views
     * tracking is not implemented. In production, use views or engagement metrics.
     *
     * @param  int  $limit  Number of posts
     */
    protected function cachePopularPosts(int $limit = 10): Collection
    {
        return $this->remember("popular_posts:{$limit}", function () use ($limit) {
            return BlogPost::with('author')
                ->published()
                ->orderBy('published_at', 'desc')
                ->take($limit)
                ->get();
        });
    }

    /**
     * Cache available tags.
     */
    protected function cacheAvailableTags(): Collection
    {
        return $this->remember('available_tags', function () {
            return BlogPost::published()
                ->select('tags')
                ->whereNotNull('tags')
                ->get()
                ->pluck('tags')
                ->flatten()
                ->unique()
                ->sort()
                ->values();
        });
    }

    /**
     * Cache available authors.
     */
    protected function cacheAvailableAuthors(): Collection
    {
        return $this->remember('available_authors', function () {
            return User::whereHas('blogPosts', function ($query) {
                $query->published();
            })->get(['id', 'name']);
        });
    }

    /**
     * Cache post statistics.
     */
    protected function cachePostStats(): array
    {
        return $this->remember('post_stats', function () {
            return [
                'total_posts' => BlogPost::published()->count(),
                'featured_count' => BlogPost::published()->where('is_featured', true)->count(),
                'total_comments' => Comment::whereHas('blogPost', function ($query) {
                    $query->published();
                })->count(),
                'total_likes' => BlogPostLike::whereHas('blogPost', function ($query) {
                    $query->published();
                })->count(),
            ];
        }, 1800); // 30 minutes for stats
    }

    /**
     * Cache featured posts with optional filters.
     *
     * @param  int  $limit  Number of posts
     * @param  array  $filters  Optional filters
     */
    protected function cacheFeaturedPosts(int $limit = 2, array $filters = []): Collection
    {
        $cacheKey = $this->getFilteredCacheKey("featured_posts:{$limit}", $filters);

        return $this->remember($cacheKey, function () use ($limit, $filters) {
            $query = BlogPost::with('author')
                ->published()
                ->where('is_featured', true);

            // Apply filters if provided
            if (! empty($filters) && method_exists($this, 'applyFilters')) {
                $query = $this->applyFilters($query, $filters);
            }

            return $query->orderBy('published_at', 'desc')
                ->take($limit)
                ->get();
        });
    }

    /**
     * Cache recent posts with optional filters.
     *
     * @param  int  $limit  Number of posts
     * @param  array  $filters  Optional filters
     */
    protected function cacheRecentPosts(int $limit = 6, array $filters = []): Collection
    {
        $cacheKey = $this->getFilteredCacheKey("recent_posts:{$limit}", $filters);

        return $this->remember($cacheKey, function () use ($limit, $filters) {
            $query = BlogPost::with('author')
                ->published()
                ->where('is_featured', false);

            // Apply filters if provided
            if (! empty($filters) && method_exists($this, 'applyFilters')) {
                $query = $this->applyFilters($query, $filters);
            }

            return $query->orderBy('published_at', 'desc')
                ->take($limit)
                ->get();
        });
    }
}
