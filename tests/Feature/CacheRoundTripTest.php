<?php

use App\Models\BlogPost;
use App\Models\BlogPostLike;
use App\Models\Comment;
use App\Models\User;
use App\Services\BlogPostService;
use App\Services\DashboardMetricsService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/*
 * The suite's array cache hands back the very object it was given, so it can't see a value
 * that doesn't survive being serialized. The app runs on the database store, which only
 * reads back the classes `cache.serializable_classes` lists.
 */
beforeEach(function () {
    config(['cache.default' => 'database', 'dashboard.cache.enabled' => true]);

    $author = createTestAdmin(['name' => 'Cached Author']);
    $featured = BlogPost::factory()->create([
        'user_id' => $author->id,
        'is_published' => true,
        'is_featured' => true,
        'published_at' => now()->subDays(2),
        'tags' => ['laravel', 'vue'],
    ]);
    BlogPost::factory()->create([
        'user_id' => $author->id,
        'is_published' => true,
        'is_featured' => false,
        'published_at' => now()->subDay(),
        'tags' => ['postgres'],
    ]);
    Comment::factory()->create(['blog_post_id' => $featured->id, 'user_id' => $author->id]);
    BlogPostLike::factory()->create(['blog_post_id' => $featured->id, 'user_id' => $author->id]);

    $this->author = $author;
});

/** Runs $read twice, and requires the second run to come from the cache alone. */
function readTwice(Closure $read): array
{
    $built = $read();

    DB::enableQueryLog();
    $cached = $read();
    $queries = array_column(DB::getQueryLog(), 'query');
    DB::disableQueryLog();

    $outsideCache = array_filter($queries, fn (string $sql) => ! str_contains($sql, '"cache"'));

    expect($queries)->not->toBeEmpty()
        ->and($outsideCache)->toBe([]);

    return [$built, $cached];
}

it('reads cached blog data back from the database store unchanged', function (string $method) {
    [$built, $cached] = readTwice(fn () => app(BlogPostService::class)->{$method}());

    expect($built)->not->toBeEmpty()
        ->and($cached)->toEqual($built);
})->with([
    'getFeaturedPosts',
    'getRecentPosts',
    'getPopularPosts',
    'getAvailableTags',
    'getAvailableAuthors',
    'getPostStats',
]);

it('reads cached posts back as models with their author and dates', function () {
    [, $cached] = readTwice(fn () => app(BlogPostService::class)->getPopularPosts());

    expect($cached->first())->toBeInstanceOf(BlogPost::class)
        ->and($cached->first()->author)->toBeInstanceOf(User::class)
        ->and($cached->first()->author->name)->toBe('Cached Author')
        ->and($cached->first()->published_at->isPast())->toBeTrue();
});

it('reads cached dashboard metrics back from the database store unchanged', function (bool $global) {
    $scope = $global ? createTestMasterAdmin() : $this->author;
    $service = app(DashboardMetricsService::class);
    $service->isViewsTrackingEnabled();

    $built = $service->getScopedMetricsForUser($scope);
    expect(DB::table('cache')->where('key', 'like', '%dashboard:metrics:v%')->count())->toBeGreaterThan(0);

    expect($service->getScopedMetricsForUser($scope))->toEqual($built);
})->with(['one author' => false, 'whole site' => true]);

it('serves the public pages and the dashboard from a warm cache', function () {
    foreach (['/', '/blog'] as $path) {
        $this->get($path)->assertOk();
        $this->get($path)->assertOk()->assertSee('Cached Author');
    }

    $this->actingAs($this->author)->get(route('dashboard'))->assertOk();
    $this->actingAs($this->author)->get(route('dashboard'))->assertOk();
});

it('refuses to read a class it was never meant to cache', function () {
    Cache::put('planted', new ArrayObject(['x']));

    expect(Cache::get('planted'))->toBeInstanceOf(__PHP_Incomplete_Class::class);
});

it('never copies authors\' credentials or email into the cache', function () {
    $this->author->setRememberToken(Str::random(60));
    $this->author->save();

    $service = app(BlogPostService::class);
    $service->getFeaturedPosts();
    $service->getRecentPosts();
    $service->getPopularPosts();
    $service->getAvailableAuthors();

    $stored = DB::table('cache')->pluck('value')
        ->map(fn (string $value) => base64_decode($value, true) ?: $value)
        ->implode("\n");

    // `$hidden` only covers arrays and JSON: the cache stores every loaded column.
    $private = array_filter($this->author->fresh()->only([
        'email', 'password', 'remember_token', 'two_factor_secret', 'two_factor_recovery_codes',
    ]));

    expect($stored)->toContain('Cached Author')
        ->and($private)->toHaveCount(5);
    foreach ($private as $value) {
        expect($stored)->not->toContain($value);
    }
});
