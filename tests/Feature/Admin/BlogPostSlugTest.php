<?php

/**
 * A post's link follows its title until the post goes live, then never changes, so
 * shared links, bookmarks, and search results keep working.
 */

use App\Models\BlogPost;

function retitle(BlogPost $post, string $title, array $overrides = []): BlogPost
{
    $post->refresh();

    test()->actingAs($post->author)->put(route('admin.blog-posts.update', $post), [
        'title' => $title,
        'excerpt' => $post->excerpt,
        'content' => $post->content,
        'is_published' => $post->is_published,
        'published_at' => $post->published_at?->toISOString(),
        'updated_at' => $post->updated_at->toISOString(),
        ...$overrides,
    ])->assertSessionHasNoErrors()->assertRedirect();

    return $post->refresh();
}

it('keeps the link of a live post when its title changes', function () {
    $post = createPublishedPost(['title' => 'First Title', 'slug' => 'first-title']);

    retitle($post, 'Second Title');

    expect($post->title)->toBe('Second Title')
        ->and($post->slug)->toBe('first-title');
    $this->get('/blog/first-title')->assertOk();
});

it('keeps the link of a post that was live, after it is unpublished', function () {
    $post = createPublishedPost(['title' => 'First Title', 'slug' => 'first-title']);

    retitle($post, 'First Title', ['is_published' => false, 'published_at' => null]);
    retitle($post, 'Second Title');
    expect($post->isLive())->toBeFalse()
        ->and($post->slug)->toBe('first-title');

    retitle($post, 'Third Title', ['is_published' => true]);
    expect($post->isLive())->toBeTrue()
        ->and($post->slug)->toBe('first-title');
});

it('keeps the link when one save both retitles and unpublishes a live post', function () {
    $post = createPublishedPost(['title' => 'First Title', 'slug' => 'first-title']);

    retitle($post, 'Second Title', ['is_published' => false, 'published_at' => null]);

    expect($post->slug)->toBe('first-title');
});

it('updates the link of a draft when its title changes', function () {
    $post = createDraftPost(['title' => 'First Title', 'slug' => 'first-title']);

    expect(retitle($post, 'Second Title')->slug)->toBe('second-title');
});

it('uses the new title when one save both retitles and publishes a draft', function () {
    $post = createDraftPost(['title' => 'First Title', 'slug' => 'first-title']);

    expect(retitle($post, 'Second Title', ['is_published' => true])->slug)->toBe('second-title');
});

it('updates the link of a scheduled post only until its publish time', function () {
    $this->freezeSecond();
    $post = createPublishedPost([
        'title' => 'First Title',
        'slug' => 'first-title',
        'published_at' => now()->addHour(),
    ]);

    expect(retitle($post, 'Second Title')->slug)->toBe('second-title');

    $this->travel(1)->hours();

    expect(retitle($post, 'Third Title')->slug)->toBe('second-title');
});

it('gives a post a working link when its title has no letters or digits to use', function () {
    $author = createTestAdmin();

    foreach (['🎉🎉', '🚀'] as $title) {
        $this->actingAs($author)->post(route('admin.blog-posts.store'), [
            'title' => $title,
            'excerpt' => 'Excerpt',
            'content' => 'Content',
            'is_published' => true,
        ])->assertSessionHasNoErrors();
    }

    expect(BlogPost::orderBy('id')->pluck('slug')->all())->toBe(['post', 'post-1']);
    $this->get('/blog/post-1')->assertOk();
});

it('replaces an empty link even after the post has been live', function () {
    $post = createPublishedPost(['title' => '🎉🎉']);
    BlogPost::whereKey($post->id)->update(['slug' => '']);

    expect(retitle($post, 'Second Title')->slug)->toBe('second-title');
});

it('replaces an empty link on the next save, even when the title stays the same', function () {
    $post = createDraftPost(['title' => '🎉🎉']);
    BlogPost::whereKey($post->id)->update(['slug' => '']);

    expect(retitle($post, '🎉🎉', ['is_published' => true])->slug)->toBe('post');
});

it('uses a title of "0" as the link', function () {
    expect(BlogPost::generateUniqueSlug('0'))->toBe('0');
});
