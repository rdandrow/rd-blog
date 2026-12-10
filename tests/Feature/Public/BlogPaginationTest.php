<?php

/**
 * The /blog listing: 10 posts per page by default, with a choice of 25 or 50. The
 * newest four featured posts lead page 1, and every other post is in the list once.
 */

use App\Models\BlogPost;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;

/** @return array<string, mixed> */
function blogPageProps(array $query = []): array
{
    $props = [];

    test()->get(route('blog', $query))->assertOk()
        ->assertInertia(function (Assert $page) use (&$props) {
            $props = $page->component('BlogSimple')->toArray()['props'];
        });

    return $props;
}

function createListedPosts(int $count, array $attributes = []): void
{
    BlogPost::factory()->count($count)->published()->create([
        'user_id' => createTestAdmin()->id,
        'is_featured' => false,
        ...$attributes,
    ]);
}

it('shows the number of posts the visitor chose, and 10 otherwise', function (mixed $perPage, int $expected) {
    createListedPosts(51);

    $posts = blogPageProps(['per_page' => $perPage])['posts'];

    expect($posts['data'])->toHaveCount($expected)
        ->and($posts['per_page'])->toBe($expected)
        ->and($posts['total'])->toBe(51);
})->with([
    'no choice' => [null, 10],
    '10' => ['10', 10],
    '25' => ['25', 25],
    '50' => ['50', 50],
    'a number that is not offered' => ['1000', 10],
    'zero' => ['0', 10],
    'text' => ['25abc', 10],
    'an array' => [['25'], 10],
]);

it('offers 10, 25, and 50 posts per page', function () {
    expect(blogPageProps()['perPageOptions'])->toBe([10, 25, 50]);
});

it('keeps the filters and the per-page choice in the page links', function () {
    createListedPosts(26, ['tags' => ['Laravel']]);

    $posts = blogPageProps(['tag' => 'Laravel', 'per_page' => '25', 'junk' => 'x'])['posts'];
    parse_str(parse_url($posts['next_page_url'], PHP_URL_QUERY), $query);

    expect($query)->toBe(['tag' => 'Laravel', 'per_page' => '25', 'page' => '2']);
});

it('leaves a rejected per-page choice out of the page links', function () {
    createListedPosts(11);

    $posts = blogPageProps(['per_page' => '1000'])['posts'];
    parse_str(parse_url($posts['next_page_url'], PHP_URL_QUERY), $query);

    expect($query)->toBe(['page' => '2']);
});

it('shows every post once across the pages, even when publish times match', function () {
    $publishedAt = now()->subDay();
    createListedPosts(25, ['published_at' => $publishedAt]);
    createListedPosts(6, ['published_at' => $publishedAt, 'is_featured' => true]);

    $pages = collect([1, 2, 3])->map(fn (int $page) => blogPageProps(['page' => $page]));
    $seen = $pages->flatMap(fn (array $props) => [...$props['featured_posts'], ...$props['posts']['data']])
        ->pluck('id');

    expect($seen->sort()->values()->all())
        ->toBe(BlogPost::orderBy('id')->pluck('id')->all());
    // Equal publish times fall back to newest id first. Without that, the database may
    // order them differently for each page, and this only shows up some of the time.
    expect($pages->flatMap(fn (array $props) => array_column($props['posts']['data'], 'id'))->all())
        ->toBe(BlogPost::whereNotIn('id', array_column($pages[0]['featured_posts'], 'id'))
            ->orderByDesc('id')->pluck('id')->all());
});

it('leads page 1 with the newest four featured posts and lists the rest by date', function () {
    $author = createTestAdmin();
    $featured = collect(range(1, 5))->map(fn (int $daysAgo) => createPublishedPost([
        'user_id' => $author->id,
        'is_featured' => true,
        'published_at' => now()->subDays($daysAgo),
    ]));
    $older = createPublishedPost([
        'user_id' => $author->id,
        'is_featured' => false,
        'published_at' => now()->subDays(6),
    ]);

    $props = blogPageProps();

    expect(array_column($props['featured_posts'], 'id'))->toBe($featured->take(4)->pluck('id')->all())
        ->and(array_column($props['posts']['data'], 'id'))->toBe([$featured[4]->id, $older->id]);
});

it('leaves the featured posts off later pages', function () {
    createListedPosts(11);
    createListedPosts(1, ['is_featured' => true]);

    expect(blogPageProps()['featured_posts'])->toHaveCount(1)
        ->and(blogPageProps(['page' => 2])['featured_posts'])->toBe([]);
});

it("does not load the posts' full content", function () {
    createListedPosts(2);
    createListedPosts(1, ['is_featured' => true]);

    DB::enableQueryLog();
    $props = blogPageProps();
    $postQueries = collect(DB::getQueryLog())->pluck('query')
        ->filter(fn (string $sql) => str_contains($sql, 'from "blog_posts"'));

    expect($props['posts']['data'][0])->not->toHaveKey('content')
        ->and($postQueries)->not->toBeEmpty()
        ->and($postQueries->filter(fn (string $sql) => preg_match('/^select \*|"content"/', $sql)))->toBeEmpty();
});

it('redirects a page past the end to the last page, keeping the query', function (string $page) {
    createListedPosts(26, ['tags' => ['Laravel']]);

    $response = $this->get(route('blog', ['tag' => 'Laravel', 'per_page' => '25', 'page' => $page]));

    $response->assertRedirect(route('blog', ['tag' => 'Laravel', 'per_page' => '25', 'page' => 2]));
})->with(['3', (string) PHP_INT_MAX]);

it('ignores malformed filters', function (string $route, array $query) {
    createListedPosts(2);

    $this->get(route($route, $query))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters', [])
            ->has($route === 'blog' ? 'posts.data' : 'posts', 2));
})->with(['blog', 'home'])->with([
    'an author that is not a number' => [['author' => 'abc']],
    'an author too large for an id' => [['author' => '99999999999999999999']],
    'a list of authors' => [['author' => ['1']]],
    'a list of searches' => [['search' => ['x']]],
    'a list of tags' => [['tag' => ['x']]],
    'a search that is not valid text' => [['search' => "\xFF"]],
    'a tag that is not valid text' => [['tag' => "\xFF"]],
    'a null byte' => [['tag' => "a\0b"]],
]);
