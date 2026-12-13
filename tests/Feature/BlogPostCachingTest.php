<?php

use App\Models\BlogPost;
use App\Models\User;
use App\Services\BlogPostService;
use App\Services\Concerns\CachesBlogData;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;

beforeEach(function () {
    // Clear cache before each test
    Cache::flush();

    $this->service = new BlogPostService;
});

describe('BlogPostService Caching', function () {
    describe('Popular Posts Caching', function () {
        it('caches popular posts by published date', function () {
            $author = User::factory()->create();

            BlogPost::factory()->count(15)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
            ]);

            // First call - should hit database
            $posts = $this->service->getPopularPosts(10);
            expect($posts)->toHaveCount(10);

            // Second call - should hit cache (verify by comparing results)
            $cachedPosts = $this->service->getPopularPosts(10);
            expect($cachedPosts)->toHaveCount(10)
                ->and($cachedPosts->pluck('id')->toArray())
                ->toBe($posts->pluck('id')->toArray());
        });

        it('caches different limits separately', function () {
            $author = User::factory()->create();

            BlogPost::factory()->count(20)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
            ]);

            $posts5 = $this->service->getPopularPosts(5);
            $posts10 = $this->service->getPopularPosts(10);

            // Verify different limits are cached separately
            expect($posts5)->toHaveCount(5)
                ->and($posts10)->toHaveCount(10);

            // Call again to verify caching works for both
            $cached5 = $this->service->getPopularPosts(5);
            $cached10 = $this->service->getPopularPosts(10);

            expect($cached5->pluck('id')->toArray())->toBe($posts5->pluck('id')->toArray())
                ->and($cached10->pluck('id')->toArray())->toBe($posts10->pluck('id')->toArray());
        });
    });

    describe('Cache Resilience', function () {
        it('falls back to callback when tagged cache read-through throws', function () {
            config(['cache.default' => 'redis']);

            $service = new class
            {
                use CachesBlogData;

                public function rememberProxy(string $key, callable $callback, ?int $ttl = null): mixed
                {
                    return $this->remember($key, $callback, $ttl);
                }
            };

            Cache::shouldReceive('supportsTags')
                ->once()
                ->andReturn(true);

            Cache::shouldReceive('tags')
                ->once()
                ->with(['blog_posts'])
                ->andReturn(new class
                {
                    public function remember(string $key, mixed $ttl, callable $callback): mixed
                    {
                        throw new RuntimeException('Redis unavailable');
                    }
                });

            Log::shouldReceive('warning')
                ->once()
                ->withArgs(function (string $message, array $context): bool {
                    return str_contains($message, 'Blog cache read-through failed')
                        && ($context['driver'] ?? null) === 'redis'
                        && ($context['key'] ?? null) === 'blog:test-key'
                        && ($context['exception'] ?? null) === RuntimeException::class;
                });

            $executed = 0;

            $value = $service->rememberProxy('test-key', function () use (&$executed): string {
                $executed++;

                return 'fallback-value';
            });

            expect($value)->toBe('fallback-value')
                ->and($executed)->toBe(1);
        });

        it('does not fail model writes when cache invalidation throws in hooks', function () {
            Cache::shouldReceive('supportsTags')
                ->andReturn(true);

            Cache::shouldReceive('tags')
                ->andReturn(new class
                {
                    public function flush(): void
                    {
                        throw new RuntimeException('Cache unavailable during invalidation');
                    }
                });

            Log::shouldReceive('warning')
                ->atLeast()
                ->once()
                ->withArgs(fn (string $message, array $context): bool => str_contains($message, 'Failed to invalidate blog cache')
                    && ($context['exception'] ?? null) === RuntimeException::class
                );

            $author = User::factory()->create();

            // create
            $post = BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
            ]);
            expect($post->exists)->toBeTrue();

            // update
            $updated = $post->update(['title' => 'Cache Outage Safe Update']);
            expect($updated)->toBeTrue();

            // delete
            $post->delete();
            expect(BlogPost::whereKey($post->id)->exists())->toBeFalse();
        });
    });

    describe('Available Tags Caching', function () {
        it('caches available tags from published posts', function () {
            $author = User::factory()->create();

            BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'tags' => ['Laravel', 'PHP'],
            ]);

            BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'tags' => ['Vue', 'Laravel'],
            ]);

            // First call
            $tags = $this->service->getAvailableTags();

            expect($tags)->toContain('Laravel', 'PHP', 'Vue');

            // Second call should hit cache
            $cachedTags = $this->service->getAvailableTags();
            expect($cachedTags->toArray())->toBe($tags->toArray());
        });

        it('excludes tags from unpublished posts', function () {
            $author = User::factory()->create();

            BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'tags' => ['Published'],
            ]);

            BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => false,
                'tags' => ['Draft'],
            ]);

            $tags = $this->service->getAvailableTags();

            expect($tags)->toContain('Published')
                ->and($tags)->not->toContain('Draft');
        });
    });

    describe('Available Authors Caching', function () {
        it('caches authors with published posts', function () {
            $author1 = User::factory()->create(['name' => 'Author One']);
            $author2 = User::factory()->create(['name' => 'Author Two']);
            $author3 = User::factory()->create(['name' => 'No Posts']);

            BlogPost::factory()->create([
                'user_id' => $author1->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
            ]);

            BlogPost::factory()->create([
                'user_id' => $author2->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
            ]);

            $authors = $this->service->getAvailableAuthors();

            expect($authors)->toHaveCount(2)
                ->and($authors->pluck('name'))->toContain('Author One', 'Author Two')
                ->and($authors->pluck('name'))->not->toContain('No Posts');
        });
    });

    describe('Featured and Recent Posts Caching', function () {
        it('caches featured posts without filters', function () {
            $author = User::factory()->create();

            BlogPost::factory()->count(5)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'is_featured' => true,
            ]);

            $posts = $this->service->getFeaturedPosts(2);

            expect($posts)->toHaveCount(2);

            // Second call hits cache
            $cachedPosts = $this->service->getFeaturedPosts(2);
            expect($cachedPosts->pluck('id')->toArray())
                ->toBe($posts->pluck('id')->toArray());
        });

        it('caches recent posts without filters', function () {
            $author = User::factory()->create();

            BlogPost::factory()->count(10)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'is_featured' => false,
            ]);

            $posts = $this->service->getRecentPosts(6);

            expect($posts)->toHaveCount(6);
        });

        it('shows a scheduled post as soon as its publish time arrives', function () {
            $this->travelTo('2026-01-15 14:59:00');
            $author = User::factory()->create(['name' => 'New Author']);
            $scheduled = fn (array $attributes) => BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => '2026-01-15 15:00:00',
                'tags' => ['Fresh'],
                ...$attributes,
            ]);
            $recent = $scheduled(['is_featured' => false]);
            $featured = $scheduled(['is_featured' => true]);
            $later = $scheduled(['is_featured' => false, 'published_at' => '2026-01-15 15:30:00']);

            $before = $this->service->getLandingPageData();
            expect($before['recent_posts'])->toBeEmpty()
                ->and($before['featured_posts'])->toBeEmpty()
                ->and($before['available_tags'])->toBeEmpty()
                ->and($before['available_authors'])->toBeEmpty();

            $this->travelTo('2026-01-15 15:00:01');
            $after = $this->service->getLandingPageData();
            expect($after['recent_posts']->modelKeys())->toBe([$recent->id])
                ->and($after['featured_posts']->modelKeys())->toBe([$featured->id])
                ->and($after['available_tags']->all())->toBe(['Fresh'])
                ->and($after['available_authors']->pluck('name')->all())->toBe(['New Author']);

            $this->travelTo('2026-01-15 15:30:01');
            expect($this->service->getRecentPosts()->modelKeys())->toBe([$later->id, $recent->id]);
        });

        it('keeps the cache for its full hour when nothing is scheduled sooner', function () {
            $this->travelTo('2026-01-15 12:00:00');
            BlogPost::factory()->create([
                'is_published' => true, 'is_featured' => false, 'published_at' => '2026-01-15 18:00:00',
            ]);
            BlogPost::factory()->draft()->create(['published_at' => '2026-01-15 12:10:00']);
            $this->service->getRecentPosts();

            $countQueries = function (): int {
                DB::flushQueryLog();
                DB::enableQueryLog();
                $this->service->getRecentPosts();

                // Not the cache store's own queries, when it's the database
                return collect(DB::getQueryLog())
                    ->filter(fn ($query) => str_contains($query['query'], '"blog_posts"'))
                    ->count();
            };

            $this->travelTo('2026-01-15 12:59:00');
            expect($countQueries())->toBe(0);
            $this->travelTo('2026-01-15 13:00:01');
            expect($countQueries())->toBeGreaterThan(0);
        });

        it('caches posts with tag filters', function () {
            $author = User::factory()->create();

            BlogPost::factory()->count(5)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'is_featured' => true,
                'tags' => ['Laravel'],
            ]);

            BlogPost::factory()->count(3)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'is_featured' => true,
                'tags' => ['Vue'],
            ]);

            $posts = $this->service->getFeaturedPosts(10, ['tag' => 'Laravel']);

            expect($posts)->toHaveCount(5);

            // Verify all posts have the Laravel tag
            foreach ($posts as $post) {
                expect($post->tags)->toContain('Laravel');
            }
        });

        it('bypasses cache for search filters', function () {
            $author = User::factory()->create();

            BlogPost::factory()->count(5)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'is_featured' => true,
            ]);

            // Search filter should bypass cache - verify by checking DB queries
            DB::enableQueryLog();

            // First call with search filter
            $posts1 = $this->service->getFeaturedPosts(10, ['search' => 'test']);
            $firstCallQueries = count(DB::getQueryLog());
            DB::flushQueryLog();

            // Second identical call - should still hit DB (not cached)
            $posts2 = $this->service->getFeaturedPosts(10, ['search' => 'test']);
            $secondCallQueries = count(DB::getQueryLog());
            DB::disableQueryLog();

            expect($posts1)->toBeInstanceOf(Collection::class)
                ->and($firstCallQueries)->toBeGreaterThan(0)
                ->and($secondCallQueries)->toBeGreaterThan(0)
                ->and($secondCallQueries)->toBe($firstCallQueries); // Same queries = not cached
        });
    });

    describe('Post Statistics Caching', function () {
        it('caches post statistics', function () {
            $author = User::factory()->create();

            // Create 10 non-featured posts
            BlogPost::factory()->count(10)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'is_featured' => false,  // Explicitly set to false
            ]);

            // Create 3 featured posts
            BlogPost::factory()->count(3)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'is_featured' => true,
            ]);

            $stats = $this->service->getPostStats();

            expect($stats)->toHaveKeys(['total_posts', 'featured_count', 'total_comments', 'total_likes'])
                ->and($stats['total_posts'])->toBe(13)
                ->and($stats['featured_count'])->toBe(3);
        });
    });

    describe('Cache Invalidation', function () {
        it('invalidates cache when blog post is created', function () {
            $author = User::factory()->create();

            BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'tags' => ['Laravel', 'PHP'],
            ]);

            // Prime the cache
            $tagsBefore = $this->service->getAvailableTags();
            expect($tagsBefore)->toContain('Laravel', 'PHP');

            // Create new post with a new tag
            BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'tags' => ['NewTag'],
            ]);

            // Cache should be invalidated - verify new tag appears
            $tagsAfter = $this->service->getAvailableTags();
            expect($tagsAfter)->toContain('NewTag');
        });

        it('invalidates cache when blog post is updated', function () {
            $author = User::factory()->create();

            $post = BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
            ]);

            // Prime the cache
            $postsBefore = $this->service->getPopularPosts(10);
            $originalTitle = $postsBefore->first()->title;

            // Update post
            $post->update(['title' => 'Updated Title']);

            // Cache should be invalidated - verify new title appears
            $postsAfter = $this->service->getPopularPosts(10);
            expect($postsAfter->first()->title)->not->toBe($originalTitle)
                ->and($postsAfter->first()->title)->toBe('Updated Title');
        });

        it('invalidates cache when blog post is deleted', function () {
            $author = User::factory()->create();

            $post = BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
            ]);

            // Prime the cache
            $authorsBefore = $this->service->getAvailableAuthors();
            expect($authorsBefore)->toHaveCount(1);

            // Delete post
            $post->delete();

            // Cache should be invalidated - author should no longer appear
            $authorsAfter = $this->service->getAvailableAuthors();
            expect($authorsAfter)->toHaveCount(0);
        });

        it('can manually invalidate cache', function () {
            $author = User::factory()->create();

            BlogPost::factory()->count(10)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
                'tags' => ['Laravel', 'PHP'],
            ]);

            // Prime multiple caches
            $tagsBefore = $this->service->getAvailableTags();
            $authorsBefore = $this->service->getAvailableAuthors();
            $postsBefore = $this->service->getPopularPosts(10);

            expect($tagsBefore)->toHaveCount(2)
                ->and($authorsBefore)->toHaveCount(1)
                ->and($postsBefore)->toHaveCount(10);

            // Manual invalidation
            $this->service->invalidateCache();

            // After manual invalidation, data should still be accessible (gets re-cached)
            $tagsAfter = $this->service->getAvailableTags();
            $authorsAfter = $this->service->getAvailableAuthors();
            $postsAfter = $this->service->getPopularPosts(10);

            expect($tagsAfter)->toHaveCount(2)
                ->and($authorsAfter)->toHaveCount(1)
                ->and($postsAfter)->toHaveCount(10);
        });
    });

    describe('User changes', function () {
        // Both invalidation paths: tags (array) and versioned keys (file). The file store
        // gets a directory of its own; see Versioned Cache Keys.
        beforeEach(function () {
            $this->fileCachePath = sys_get_temp_dir().'/blog-cache-'.uniqid();
            config(['cache.stores.file.path' => $this->fileCachePath]);
        });

        afterEach(function () {
            File::deleteDirectory($this->fileCachePath);
        });

        dataset('cache stores', ['array', 'file']);

        function primeAuthorCache(BlogPostService $service, string $store): User
        {
            config(['cache.default' => $store]);
            Cache::flush();

            $author = User::factory()->create(['name' => 'Old Name']);
            BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'is_featured' => false,
                'published_at' => now()->subDay(),
            ]);

            expect($service->getRecentPosts()->first()->author->name)->toBe('Old Name')
                ->and($service->getAvailableAuthors()->pluck('name')->all())->toBe(['Old Name']);

            return $author;
        }

        it('shows an author\'s new name as soon as they are renamed', function (string $store) {
            $author = primeAuthorCache($this->service, $store);

            $author->update(['name' => 'New Name']);

            expect($this->service->getRecentPosts()->first()->author->name)->toBe('New Name')
                ->and($this->service->getAvailableAuthors()->pluck('name')->all())->toBe(['New Name']);
        })->with('cache stores');

        it('drops a deleted author and their posts at once', function (string $store) {
            $author = primeAuthorCache($this->service, $store);

            $author->delete();

            expect($this->service->getRecentPosts())->toBeEmpty()
                ->and($this->service->getAvailableAuthors())->toBeEmpty();
        })->with('cache stores');

        it('keeps the cache when a user save leaves the name alone', function (string $store) {
            $author = primeAuthorCache($this->service, $store);

            // Change the name behind the model's back, then save something else, as
            // TrackLastActiveAt does on every throttled request. The cached name stays.
            DB::table('users')->where('id', $author->id)->update(['name' => 'Changed In DB']);
            $author->last_active_at = now();
            $author->save();

            expect($this->service->getRecentPosts()->first()->author->name)->toBe('Old Name');
        })->with('cache stores');
    });

    describe('Cache Performance', function () {
        it('reduces database queries with caching', function () {
            $author = User::factory()->create();

            BlogPost::factory()->count(20)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
            ]);

            // Clear any existing cache
            Cache::flush();

            // First call - hits database
            DB::enableQueryLog();
            $this->service->getPopularPosts(10);
            $firstCallQueries = count(DB::getQueryLog());
            DB::flushQueryLog();

            // Second call - hits cache (should be 0 or minimal queries)
            $this->service->getPopularPosts(10);
            $secondCallQueries = count(DB::getQueryLog());
            DB::disableQueryLog();

            expect($firstCallQueries)->toBeGreaterThan(0)
                ->and($secondCallQueries)->toBeLessThan($firstCallQueries);
        });
    });

    describe('Versioned Cache Keys', function () {
        // A directory of their own for the file-store tests: the file store ignores the
        // per-worker cache prefix, so a flush in another parallel worker would empty a
        // shared one mid-test.
        beforeEach(function () {
            $this->fileCachePath = sys_get_temp_dir().'/blog-cache-'.uniqid();
            config(['cache.stores.file.path' => $this->fileCachePath]);
        });

        afterEach(function () {
            File::deleteDirectory($this->fileCachePath);
        });

        it('uses versioned cache keys for non-tagged stores', function () {
            // The file store has no tags, so the versioned keys are used. (The array
            // store supports tags and would take the tagged path instead.)
            config(['cache.default' => 'file']);
            Cache::flush();

            $author = User::factory()->create();
            BlogPost::factory()->count(5)->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now()->subDay(),
            ]);

            // Get initial cache version
            $initialVersion = BlogPost::getCacheVersion();
            expect($initialVersion)->toBeInt()->toBeGreaterThan(0);

            // Fetch data (should cache with version)
            $posts1 = $this->service->getPopularPosts(10);
            expect($posts1)->toHaveCount(5);

            // Verify data is cached by fetching again
            $posts2 = $this->service->getPopularPosts(10);
            expect($posts2->pluck('id')->toArray())->toBe($posts1->pluck('id')->toArray());

            // Creating a post bumps the version
            BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'published_at' => now(),
            ]);
            expect(BlogPost::getCacheVersion())->toBe($initialVersion + 1);

            // Fetching data should now use new version key and return updated results
            $posts3 = $this->service->getPopularPosts(10);
            expect($posts3)->toHaveCount(6); // Now includes the new post
        });

        it('bumps cache version on model events for non-tagged stores', function () {
            config(['cache.default' => 'file']);
            Cache::flush();

            $author = User::factory()->create();

            // Manually set initial version
            Cache::forever('blog:cache_version', 10);
            expect(BlogPost::getCacheVersion())->toBe(10);

            // Create - should bump version
            $post = BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
            ]);
            expect(BlogPost::getCacheVersion())->toBe(11);

            // Update - should bump version
            $post->update(['title' => 'Updated Title']);
            expect(BlogPost::getCacheVersion())->toBe(12);

            // Delete - should bump version
            $post->delete();
            expect(BlogPost::getCacheVersion())->toBe(13);
        });

        it('handles filtered cache keys with versions', function () {
            config(['cache.default' => 'file']);
            Cache::flush();

            $author = User::factory()->create();

            BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'is_featured' => true,
                'published_at' => now(),
                'tags' => ['Laravel', 'PHP'],
            ]);

            // Fetch with filters (should cache with version + filter hash)
            $filtered1 = $this->service->getFeaturedPosts(10, ['tag' => 'Laravel']);
            expect($filtered1)->toHaveCount(1);

            $versionBefore = BlogPost::getCacheVersion();

            // Creating a post bumps the version
            BlogPost::factory()->create([
                'user_id' => $author->id,
                'is_published' => true,
                'is_featured' => true,
                'published_at' => now(),
                'tags' => ['Laravel', 'Vue'],
            ]);
            expect(BlogPost::getCacheVersion())->toBe($versionBefore + 1);

            // Same filter query should now return updated results (new version key)
            $filtered2 = $this->service->getFeaturedPosts(10, ['tag' => 'Laravel']);
            expect($filtered2)->toHaveCount(2);
        });

        it('maintains separate versions for different cache stores', function () {
            // This test verifies that cache version is stored in cache,
            // so different cache stores can have different versions
            config(['cache.default' => 'array']);
            Cache::flush();

            $version1 = BlogPost::getCacheVersion();
            expect($version1)->toBe(1); // Initial version

            BlogPost::bumpCacheVersion();
            $version2 = BlogPost::getCacheVersion();
            expect($version2)->toBe(2);

            BlogPost::bumpCacheVersion();
            $version3 = BlogPost::getCacheVersion();
            expect($version3)->toBe(3);
        });
    });
});
