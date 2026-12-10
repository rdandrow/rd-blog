<?php

/**
 * Blog Post Management Test Suite
 *
 * Tests all CRUD operations for blog posts including creation, editing, publishing,
 * and deletion. Verifies admin and master admin access controls.
 */

use App\Http\Middleware\EnsureUserIsAdmin;
use App\Models\BlogPost;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    Storage::fake('public');
});

afterEach(function () {
    Storage::fake(); // Clean up storage between tests
});

describe('Blog Post Listing', function () {
    it('allows admin users to view their published blog posts', function () {
        $admin = createTestAdmin();
        $otherAdmin = createTestAdmin(['email' => 'other@test.com']);

        BlogPost::factory()->published()->count(3)->create(['user_id' => $admin->id]);
        BlogPost::factory()->published()->count(2)->create(['user_id' => $otherAdmin->id]);

        $response = authenticatedGet($admin, route('admin.blog-posts.index'));

        expect($response)->toBeSuccessfulInertiaResponse('Admin/BlogPosts/Index')
            ->and($response)->assertInertia(fn ($page) => $page->has('posts.data', 3));
    })->group('blog-posts', 'listing', 'authorized');

    it('denies member users from accessing blog post index', function () {
        $member = createTestMember();

        $response = authenticatedGet($member, route('admin.blog-posts.index'));

        expect($response)->toBeForbidden();
    })->group('blog-posts', 'listing', 'unauthorized');

    it('redirects unauthenticated users from blog post index', function () {
        $response = $this->get(route('admin.blog-posts.index'));

        expect($response)->toRedirectToLogin();
    })->group('blog-posts', 'listing', 'guest');
});

describe('Draft Posts Management', function () {
    it('allows admin users to view their draft posts', function () {
        $admin = createTestAdmin();

        BlogPost::factory()->draft()->count(2)->create(['user_id' => $admin->id]);
        BlogPost::factory()->published()->create(['user_id' => $admin->id]);

        $response = authenticatedGet($admin, route('admin.blog-posts.drafts'));

        expect($response)->toBeSuccessfulInertiaResponse('Admin/BlogPosts/Drafts')
            ->and($response)->assertInertia(fn ($page) => $page->has('posts.data', 2));
    })->group('blog-posts', 'drafts', 'authorized');

    it('excludes draft posts from published index', function () {
        $admin = createTestAdmin();

        BlogPost::factory()->draft()->count(3)->create(['user_id' => $admin->id]);
        BlogPost::factory()->published()->count(2)->create(['user_id' => $admin->id]);

        $response = authenticatedGet($admin, route('admin.blog-posts.index'));

        $response->assertInertia(fn ($page) => $page->has('posts.data', 2));
    })->group('blog-posts', 'drafts', 'filtering');

    it('lists every post in exactly one admin list, scheduled ones with the drafts', function () {
        $admin = createTestAdmin();
        $live = createPublishedPost(['user_id' => $admin->id]);
        $draft = createDraftPost(['user_id' => $admin->id, 'updated_at' => now()]);
        $scheduled = createPublishedPost([
            'user_id' => $admin->id,
            'published_at' => now()->addDay(),
            'updated_at' => now()->subHour(),
        ]);
        $publishedWithoutDate = createPublishedPost([
            'user_id' => $admin->id,
            'published_at' => null,
            'updated_at' => now()->subHours(2),
        ]);

        authenticatedGet($admin, route('admin.blog-posts.index'))
            ->assertInertia(fn ($page) => $page->where('posts.data', fn ($posts) => $posts->pluck('id')->all() === [$live->id]));
        authenticatedGet($admin, route('admin.blog-posts.drafts'))
            ->assertInertia(fn ($page) => $page->where('posts.data', fn ($posts) => $posts->pluck('id')->all() === [
                $draft->id, $scheduled->id, $publishedWithoutDate->id,
            ]));
    })->group('blog-posts', 'drafts', 'scheduled');

    it('hides other admins drafts and scheduled posts from regular admins', function () {
        $admin = createTestAdmin();
        $own = createDraftPost(['user_id' => $admin->id]);
        createDraftPost(['user_id' => createTestAdmin()->id]);
        createPublishedPost(['user_id' => createTestAdmin()->id, 'published_at' => now()->addDay()]);

        authenticatedGet($admin, route('admin.blog-posts.drafts'))
            ->assertInertia(fn ($page) => $page
                ->has('posts.data', 1)
                ->where('posts.data.0.id', $own->id)
                ->where('posts.data.0.can.delete', true)
                ->where('showsAllAuthors', false));
    })->group('blog-posts', 'drafts', 'authorization');

    it('lists every admins drafts for master admins, deletable only when their own', function () {
        $masterAdmin = createTestMasterAdmin();
        $author = createTestAdmin();
        $own = createDraftPost(['user_id' => $masterAdmin->id, 'updated_at' => now()->subHour()]);
        $other = createDraftPost(['user_id' => $author->id, 'updated_at' => now()]);
        createPublishedPost(['user_id' => $author->id]);

        authenticatedGet($masterAdmin, route('admin.blog-posts.drafts'))
            ->assertInertia(fn ($page) => $page
                ->has('posts.data', 2)
                ->where('posts.data.0.id', $other->id)
                ->where('posts.data.0.author.name', $author->name)
                ->where('posts.data.0.can.delete', false)
                ->where('posts.data.1.id', $own->id)
                ->where('posts.data.1.can.delete', true)
                ->where('showsAllAuthors', true));
    })->group('blog-posts', 'drafts', 'authorization');

    it('keeps the published list to their own posts for master admins', function () {
        $masterAdmin = createTestMasterAdmin();
        $own = createPublishedPost(['user_id' => $masterAdmin->id]);
        createPublishedPost(['user_id' => createTestAdmin()->id]);

        authenticatedGet($masterAdmin, route('admin.blog-posts.index'))
            ->assertInertia(fn ($page) => $page
                ->has('posts.data', 1)
                ->where('posts.data.0.id', $own->id));
    })->group('blog-posts', 'listing', 'authorization');
});

describe('Blog Post Creation', function () {
    it('allows admin users to view create blog post form', function () {
        $admin = createTestAdmin();

        $response = authenticatedGet($admin, route('admin.blog-posts.create'));

        expect($response)->toBeSuccessfulInertiaResponse('Admin/BlogPosts/Create');
    })->group('blog-posts', 'creation', 'authorized');

    it('allows admin users to create a published blog post', function () {
        $admin = createTestAdmin();

        $postData = [
            'title' => 'Test Blog Post',
            'excerpt' => 'This is a test excerpt',
            'content' => 'This is the test content for the blog post.',
            'tags' => ['Laravel', 'Testing'],
            'is_featured' => true,
            'is_published' => true,
        ];

        $response = authenticatedPost($admin, route('admin.blog-posts.store'), $postData);

        $response->assertRedirect();
        $this->assertDatabaseHas('blog_posts', [
            'title' => 'Test Blog Post',
            'slug' => 'test-blog-post',
            'excerpt' => 'This is a test excerpt',
            'user_id' => $admin->id,
            'is_published' => true,
            'is_featured' => true,
        ]);

        $post = BlogPost::where('title', 'Test Blog Post')->first();
        expect($post->published_at)->not->toBeNull()
            ->and($post->reading_time)->toBeGreaterThan(0);
    })->group('blog-posts', 'creation', 'authorized');

    it('allows admin users to create a draft blog post', function () {
        $admin = createTestAdmin();

        $postData = [
            'title' => 'Draft Blog Post',
            'excerpt' => 'This is a draft excerpt',
            'content' => 'This is the draft content.',
            'is_featured' => false,
            'is_published' => false,
        ];

        $response = authenticatedPost($admin, route('admin.blog-posts.store'), $postData);

        $response->assertRedirect();
        $this->assertDatabaseHas('blog_posts', [
            'title' => 'Draft Blog Post',
            'is_published' => false,
            'published_at' => null,
        ]);
    })->group('blog-posts', 'creation', 'authorized', 'drafts');

    it('generates slug automatically from title', function () {
        $admin = createTestAdmin();

        $postData = [
            'title' => 'My Awesome Blog Post!',
            'excerpt' => 'Test excerpt',
            'content' => 'Test content',
            'is_published' => false,
        ];

        authenticatedPost($admin, route('admin.blog-posts.store'), $postData);

        $this->assertDatabaseHas('blog_posts', [
            'title' => 'My Awesome Blog Post!',
            'slug' => 'my-awesome-blog-post',
        ]);
    })->group('blog-posts', 'creation', 'slug-generation');

    it('generates unique slugs for duplicate titles', function () {
        $admin = createTestAdmin();

        $postData = [
            'title' => 'Duplicate Title',
            'excerpt' => 'First post',
            'content' => 'First content',
            'is_published' => true,
        ];

        authenticatedPost($admin, route('admin.blog-posts.store'), $postData);

        $postData['excerpt'] = 'Second post';
        $postData['content'] = 'Second content';

        authenticatedPost($admin, route('admin.blog-posts.store'), $postData);

        $posts = BlogPost::where('title', 'Duplicate Title')->orderBy('id')->get();
        expect($posts)->toHaveCount(2)
            ->and($posts[0]->slug)->not->toBe($posts[1]->slug)
            ->and($posts[1]->slug)->toContain('duplicate-title-');
    })->group('blog-posts', 'creation', 'slug-generation', 'edge-cases');

    it('denies member users from creating blog posts', function () {
        $member = createTestMember();

        $postData = [
            'title' => 'Test Post',
            'excerpt' => 'Test excerpt',
            'content' => 'Test content',
            'is_published' => false,
        ];

        $response = authenticatedPost($member, route('admin.blog-posts.store'), $postData);

        expect($response)->toBeForbidden();
    })->group('blog-posts', 'creation', 'unauthorized');
});

describe('Blog Post Creation Validation', function () {
    beforeEach(function () {
        $this->admin = createTestAdmin();
    });

    it('requires required fields', function (string $missingField, array $validData) {
        unset($validData[$missingField]);

        $response = authenticatedPost($this->admin, route('admin.blog-posts.store'), $validData);

        expect($response)->toHaveValidationError($missingField);
    })->with([
        'title is required' => [
            'missingField' => 'title',
            'validData' => [
                'title' => 'Test Post',
                'excerpt' => 'Test excerpt',
                'content' => 'Test content',
                'is_published' => false,
            ],
        ],
        'excerpt is required' => [
            'missingField' => 'excerpt',
            'validData' => [
                'title' => 'Test Post',
                'excerpt' => 'Test excerpt',
                'content' => 'Test content',
                'is_published' => false,
            ],
        ],
        'content is required' => [
            'missingField' => 'content',
            'validData' => [
                'title' => 'Test Post',
                'excerpt' => 'Test excerpt',
                'content' => 'Test content',
                'is_published' => false,
            ],
        ],
    ])->group('blog-posts', 'creation', 'validation');
});

describe('Blog Post Editing', function () {
    it('allows admin users to view edit form for their own posts', function () {
        $admin = createTestAdmin();
        $post = BlogPost::factory()->create(['user_id' => $admin->id]);

        $response = authenticatedGet($admin, route('admin.blog-posts.edit', $post));

        expect($response)->toBeSuccessfulInertiaResponse('Admin/BlogPosts/Edit')
            ->and($response)->assertInertia(fn ($page) => $page->has('post'));
    })->group('blog-posts', 'editing', 'authorized');

    it('denies admin users from editing other admins posts', function () {
        $admin1 = createTestAdmin();
        $admin2 = createTestAdmin(['email' => 'admin2@test.com']);
        $post = BlogPost::factory()->create(['user_id' => $admin2->id]);

        $response = authenticatedGet($admin1, route('admin.blog-posts.edit', $post));

        expect($response)->toBeForbidden();
    })->group('blog-posts', 'editing', 'unauthorized');

    it('allows admin users to update their own blog post', function () {
        $admin = createTestAdmin();
        $post = BlogPost::factory()->create(['user_id' => $admin->id]);

        $updateData = [
            'title' => 'Updated Title',
            'excerpt' => 'Updated excerpt',
            'content' => 'Updated content',
            'is_featured' => true,
            'is_published' => true,
        ];

        $response = authenticatedPut($admin, route('admin.blog-posts.update', $post), $updateData);

        $response->assertRedirect();
        $this->assertDatabaseHas('blog_posts', [
            'id' => $post->id,
            'title' => 'Updated Title',
            'is_featured' => true,
            'is_published' => true,
        ]);
    })->group('blog-posts', 'editing', 'authorized');

    it('allows admin users to publish a draft post', function () {
        $admin = createTestAdmin();
        $post = BlogPost::factory()->draft()->create(['user_id' => $admin->id]);

        expect($post->is_published)->toBeFalse()
            ->and($post->published_at)->toBeNull();

        $updateData = [
            'title' => $post->title,
            'excerpt' => $post->excerpt,
            'content' => $post->content,
            'is_published' => true,
        ];

        authenticatedPut($admin, route('admin.blog-posts.update', $post), $updateData);

        $post->refresh();
        expect($post->is_published)->toBeTrue()
            ->and($post->published_at)->not->toBeNull();
    })->group('blog-posts', 'editing', 'publishing');

    it('allows admin users to unpublish a published post', function () {
        $admin = createTestAdmin();
        $post = BlogPost::factory()->published()->create(['user_id' => $admin->id]);

        expect($post->is_published)->toBeTrue();

        $updateData = [
            'title' => $post->title,
            'excerpt' => $post->excerpt,
            'content' => $post->content,
            'is_published' => false,
        ];

        $this->actingAs($admin)->put(route('admin.blog-posts.update', $post), $updateData);

        $post->refresh();
        expect($post->is_published)->toBeFalse()
            ->and($post->published_at)->toBeNull();
    })->group('blog-posts', 'editing', 'publishing');

    it('denies admin users from updating other admins posts', function () {
        $admin1 = createTestAdmin();
        $admin2 = createTestAdmin(['email' => 'admin2@test.com']);
        $post = BlogPost::factory()->create(['user_id' => $admin2->id]);

        $updateData = [
            'title' => 'Hacked Title',
            'excerpt' => $post->excerpt,
            'content' => $post->content,
            'is_published' => $post->is_published,
        ];

        $response = $this->actingAs($admin1)->put(route('admin.blog-posts.update', $post), $updateData);

        expect($response)->toBeForbidden();
        $this->assertDatabaseMissing('blog_posts', [
            'id' => $post->id,
            'title' => 'Hacked Title',
        ]);
    })->group('blog-posts', 'editing', 'unauthorized');

    it('rejects a save from a form loaded before the post changed', function () {
        $admin = createTestAdmin();
        Storage::disk('public')->put('blog-images/new.png', 'x');
        $post = createDraftPost([
            'user_id' => $admin->id,
            'title' => 'Edited by a master admin',
            'featured_image' => '/storage/blog-images/new.png',
            'updated_at' => now(),
        ]);

        $response = authenticatedPut($admin, route('admin.blog-posts.update', $post), [
            'title' => 'Stale title',
            'excerpt' => $post->excerpt,
            'content' => $post->content,
            'featured_image' => '/storage/blog-images/old.png',
            'is_published' => true,
            'updated_at' => now()->subMinute()->toJSON(),
        ]);

        $response->assertSessionHasErrors('updated_at');
        $post->refresh();
        expect($post->title)->toBe('Edited by a master admin')
            ->and($post->is_published)->toBeFalse()
            ->and($post->featured_image)->toBe('/storage/blog-images/new.png');
        Storage::disk('public')->assertExists('blog-images/new.png');
    })->group('blog-posts', 'editing', 'conflict');

    it('rejects a featured image that is not a web address', function (string $image) {
        $admin = createTestAdmin();
        Storage::disk('public')->put('blog-images/theirs.png', 'x');
        createPublishedPost(['featured_image' => '/storage/blog-images/theirs.png']);
        $post = createDraftPost(['user_id' => $admin->id, 'featured_image' => null]);
        $data = ['title' => 'T', 'excerpt' => 'E', 'content' => 'C', 'is_published' => false, 'featured_image' => $image];

        authenticatedPost($admin, route('admin.blog-posts.store'), $data)
            ->assertSessionHasErrors('featured_image');
        authenticatedPut($admin, route('admin.blog-posts.update', $post), $data)
            ->assertSessionHasErrors('featured_image');

        expect($post->refresh()->featured_image)->toBeNull()
            ->and(BlogPost::where('title', 'T')->exists())->toBeFalse();
    })->with([
        'another posts upload' => '/storage/blog-images/theirs.png',
        'script' => 'javascript:alert(1)',
        'not a url' => 'picture.png',
        'longer than the column' => 'https://example.com/'.str_repeat('a', 250),
    ])->group('blog-posts', 'editing', 'images');

    it('keeps the posts own uploaded image on save, and accepts a new web address', function () {
        $admin = createTestAdmin();
        Storage::disk('public')->put('blog-images/mine.png', 'x');
        $post = createDraftPost(['user_id' => $admin->id, 'featured_image' => '/storage/blog-images/mine.png']);
        $save = fn (string $image) => authenticatedPut($admin, route('admin.blog-posts.update', $post), [
            'title' => 'T', 'excerpt' => 'E', 'content' => 'C', 'is_published' => false, 'featured_image' => $image,
        ])->assertSessionHasNoErrors();

        $save('/storage/blog-images/mine.png');
        expect($post->refresh()->featured_image)->toBe('/storage/blog-images/mine.png');
        Storage::disk('public')->assertExists('blog-images/mine.png');

        $save('https://example.com/new.png');
        expect($post->refresh()->featured_image)->toBe('https://example.com/new.png');
        Storage::disk('public')->assertMissing('blog-images/mine.png');
    })->group('blog-posts', 'editing', 'images');

    it('requires is_published, before touching the image', function () {
        $admin = createTestAdmin();
        Storage::disk('public')->put('blog-images/mine.png', 'x');
        $post = createDraftPost(['user_id' => $admin->id, 'featured_image' => '/storage/blog-images/mine.png']);
        $data = ['title' => 'T', 'excerpt' => 'E', 'content' => 'C'];

        authenticatedPost($admin, route('admin.blog-posts.store'), $data)
            ->assertSessionHasErrors('is_published');
        authenticatedPut($admin, route('admin.blog-posts.update', $post), [...$data, 'remove_current_image' => true])
            ->assertSessionHasErrors('is_published');

        Storage::disk('public')->assertExists('blog-images/mine.png');
    })->group('blog-posts', 'editing', 'validation');

    it('accepts a save from a form that has the current version', function () {
        $this->travelTo(now()->startOfSecond());
        $admin = createTestAdmin();
        $post = createDraftPost(['user_id' => $admin->id, 'updated_at' => now()->subHour()]);

        authenticatedPut($admin, route('admin.blog-posts.update', $post), [
            'title' => 'Fresh title',
            'excerpt' => $post->excerpt,
            'content' => $post->content,
            'is_published' => false,
            'updated_at' => $post->toArray()['updated_at'],
        ])->assertSessionHasNoErrors();

        $post->refresh();
        expect($post->title)->toBe('Fresh title')
            ->and($post->updated_at->equalTo(now()))->toBeTrue();
    })->group('blog-posts', 'editing', 'conflict');

    it('lets master admins unpublish another admins post without taking it over', function () {
        $author = createTestAdmin();
        $post = createPublishedPost(['user_id' => $author->id]);

        authenticatedPut(createTestMasterAdmin(), route('admin.blog-posts.update', $post), [
            'title' => 'Edited by a master admin',
            'excerpt' => $post->excerpt,
            'content' => $post->content,
            'is_published' => false,
        ])->assertRedirect(route('admin.blog-posts.show', $post));

        $post->refresh();
        expect($post->title)->toBe('Edited by a master admin')
            ->and($post->is_published)->toBeFalse()
            ->and($post->user_id)->toBe($author->id);
    })->group('blog-posts', 'editing', 'authorization');
});

describe('Blog Post Viewing', function () {
    it('allows admin users to view their own blog post details', function () {
        $admin = createTestAdmin();
        $post = BlogPost::factory()->create(['user_id' => $admin->id]);

        $response = $this->actingAs($admin)->get(route('admin.blog-posts.show', $post));

        expect($response)->toBeSuccessfulInertiaResponse('Admin/BlogPosts/Show')
            ->and($response)->assertInertia(fn ($page) => $page->has('post')->where('can.update', true));
    })->group('blog-posts', 'viewing', 'authorized');

    it('denies admins viewing another admins post before it is live', function (array $state) {
        $post = BlogPost::factory()->create(['user_id' => createTestAdmin()->id, ...$state]);

        $response = authenticatedGet(createTestAdmin(), route('admin.blog-posts.show', $post));

        expect($response)->toBeForbidden();
    })->with([
        'draft' => [['is_published' => false, 'published_at' => null]],
        'scheduled' => [['is_published' => true, 'published_at' => '2999-01-01 00:00:00']],
    ])->group('blog-posts', 'viewing', 'unauthorized');

    it('sends only the authors id and name to admin pages', function () {
        $admin = createTestAdmin();
        $live = createPublishedPost(['user_id' => $admin->id]);
        createDraftPost(['user_id' => $admin->id]);
        $author = ['id' => $admin->id, 'name' => $admin->name];

        authenticatedGet($admin, route('admin.blog-posts.show', $live))
            ->assertInertia(fn ($page) => $page->where('post.author', $author));
        authenticatedGet($admin, route('admin.blog-posts.index'))
            ->assertInertia(fn ($page) => $page->where('posts.data.0.author', $author));
        authenticatedGet($admin, route('admin.blog-posts.drafts'))
            ->assertInertia(fn ($page) => $page->where('posts.data.0.author', $author));
    })->group('blog-posts', 'viewing', 'privacy');

    it('tells the show page whether the post is live', function (string $publishedAt, bool $isLive) {
        $admin = createTestAdmin();
        $post = createPublishedPost(['user_id' => $admin->id, 'published_at' => $publishedAt]);

        authenticatedGet($admin, route('admin.blog-posts.show', $post))
            ->assertInertia(fn ($page) => $page->where('isLive', $isLive));
    })->with([
        'live' => ['2020-01-01 00:00:00', true],
        'scheduled' => ['2999-01-01 00:00:00', false],
    ])->group('blog-posts', 'viewing', 'scheduled');

    it('names the author on the edit page only when editing someone elses post', function () {
        $author = createTestAdmin(['name' => 'Ada Author']);
        $post = createPublishedPost(['user_id' => $author->id]);

        authenticatedGet($author, route('admin.blog-posts.edit', $post))
            ->assertInertia(fn ($page) => $page->where('otherAuthorName', null));
        authenticatedGet(createTestMasterAdmin(), route('admin.blog-posts.edit', $post))
            ->assertInertia(fn ($page) => $page->where('otherAuthorName', 'Ada Author')->missing('post.author'));
    })->group('blog-posts', 'editing', 'authorization');

    it('stores a publish date sent with a time zone as that exact moment', function () {
        $admin = createTestAdmin();

        authenticatedPost($admin, route('admin.blog-posts.store'), [
            'title' => 'Scheduled from New York',
            'excerpt' => 'Excerpt',
            'content' => 'Content',
            'is_published' => true,
            'published_at' => '2999-01-15T20:00:00.000Z',
        ])->assertSessionHasNoErrors();

        expect(BlogPost::sole()->published_at->toIso8601ZuluString())->toBe('2999-01-15T20:00:00Z');
    })->group('blog-posts', 'creation', 'scheduled');

    it('lets admins view but not edit another admins live post', function () {
        $post = createPublishedPost(['user_id' => createTestAdmin()->id]);

        authenticatedGet(createTestAdmin(), route('admin.blog-posts.show', $post))
            ->assertOk()
            ->assertInertia(fn ($page) => $page->where('can.update', false));
    })->group('blog-posts', 'viewing', 'authorized');

    it('lets master admins view and edit another admins draft', function () {
        $post = createDraftPost(['user_id' => createTestAdmin()->id]);

        authenticatedGet(createTestMasterAdmin(), route('admin.blog-posts.show', $post))
            ->assertOk()
            ->assertInertia(fn ($page) => $page->where('can.update', true));
    })->group('blog-posts', 'viewing', 'authorized');
});

describe('Blog Post Deletion', function () {
    it('allows admin users to delete their own blog post', function () {
        $admin = createTestAdmin();
        $post = BlogPost::factory()->create(['user_id' => $admin->id]);

        $response = $this->actingAs($admin)->delete(route('admin.blog-posts.destroy', $post));

        $response->assertRedirect(route('admin.blog-posts.index'));
        $this->assertDatabaseMissing('blog_posts', ['id' => $post->id]);
    })->group('blog-posts', 'deletion', 'authorized');

    it('denies admin users from deleting other admins posts', function () {
        $admin1 = createTestAdmin();
        $admin2 = createTestAdmin(['email' => 'admin2@test.com']);
        $post = BlogPost::factory()->create(['user_id' => $admin2->id]);

        $response = $this->actingAs($admin1)->delete(route('admin.blog-posts.destroy', $post));

        expect($response)->toBeForbidden();
        $this->assertDatabaseHas('blog_posts', ['id' => $post->id]);
    })->group('blog-posts', 'deletion', 'unauthorized');

    it('denies master admins from deleting other admins posts', function () {
        $post = createDraftPost(['user_id' => createTestAdmin()->id]);

        $response = authenticatedDelete(createTestMasterAdmin(), route('admin.blog-posts.destroy', $post));

        expect($response)->toBeForbidden();
        $this->assertDatabaseHas('blog_posts', ['id' => $post->id]);
    })->group('blog-posts', 'deletion', 'unauthorized');

    it('denies member users from deleting blog posts', function () {
        $member = createTestMember();
        $admin = createTestAdmin();
        $post = BlogPost::factory()->create(['user_id' => $admin->id]);

        $response = $this->actingAs($member)->delete(route('admin.blog-posts.destroy', $post));

        expect($response)->toBeForbidden();
        $this->assertDatabaseHas('blog_posts', ['id' => $post->id]);
    })->group('blog-posts', 'deletion', 'unauthorized');
});

describe('Policy checks behind the admin middleware', function () {
    it('denies members by policy even when the admin middleware is skipped', function (string $method, string $route) {
        $this->withoutMiddleware(EnsureUserIsAdmin::class);

        $response = $this->actingAs(createTestMember())->call($method, route($route));

        expect($response)->toBeForbidden();
    })->with([
        'published list' => ['GET', 'admin.blog-posts.index'],
        'drafts list' => ['GET', 'admin.blog-posts.drafts'],
        'create form' => ['GET', 'admin.blog-posts.create'],
        'store' => ['POST', 'admin.blog-posts.store'],
        'image upload' => ['POST', 'admin.blog-posts.upload-image'],
    ])->group('blog-posts', 'authorization');

    it('denies an author demoted to member managing their old post', function (string $method, string $route) {
        $this->withoutMiddleware(EnsureUserIsAdmin::class);
        $member = createTestMember();
        $post = createPublishedPost(['user_id' => $member->id]);

        $response = $this->actingAs($member)->call($method, route($route, $post));

        expect($response)->toBeForbidden();
        $this->assertModelExists($post);
    })->with([
        'edit form' => ['GET', 'admin.blog-posts.edit'],
        'update' => ['PUT', 'admin.blog-posts.update'],
        'delete' => ['DELETE', 'admin.blog-posts.destroy'],
    ])->group('blog-posts', 'authorization');
});

describe('Featured Posts', function () {
    it('allows marking blog post as featured', function () {
        $admin = createTestAdmin();
        $post = BlogPost::factory()->create([
            'user_id' => $admin->id,
            'is_featured' => false,
        ]);

        $updateData = [
            'title' => $post->title,
            'excerpt' => $post->excerpt,
            'content' => $post->content,
            'is_featured' => true,
            'is_published' => $post->is_published,
        ];

        $this->actingAs($admin)->put(route('admin.blog-posts.update', $post), $updateData);

        expect($post->fresh()->is_featured)->toBeTrue();
    })->group('blog-posts', 'featured');
});

describe('Blog Post Tags', function () {
    it('allows adding tags to blog post', function () {
        $admin = createTestAdmin();

        $postData = [
            'title' => 'Tagged Post',
            'excerpt' => 'Post with tags',
            'content' => 'Content with tags',
            'tags' => ['PHP', 'Laravel', 'Testing'],
            'is_published' => true,
        ];

        $this->actingAs($admin)->post(route('admin.blog-posts.store'), $postData);

        $post = BlogPost::where('title', 'Tagged Post')->first();
        expect($post->tags)->toBe(['PHP', 'Laravel', 'Testing']);
    })->group('blog-posts', 'tags');

    it('allows updating tags on existing post', function () {
        $admin = createTestAdmin();
        $post = BlogPost::factory()->create([
            'user_id' => $admin->id,
            'tags' => ['Old', 'Tags'],
        ]);

        $updateData = [
            'title' => $post->title,
            'excerpt' => $post->excerpt,
            'content' => $post->content,
            'tags' => ['New', 'Updated', 'Tags'],
            'is_published' => $post->is_published,
        ];

        $this->actingAs($admin)->put(route('admin.blog-posts.update', $post), $updateData);

        expect($post->fresh()->tags)->toBe(['New', 'Updated', 'Tags']);
    })->group('blog-posts', 'tags');
});

describe('Reading Time Calculation', function () {
    it('calculates reading time automatically on creation', function () {
        $admin = createTestAdmin();

        $postData = [
            'title' => 'Test Post',
            'excerpt' => 'Test excerpt',
            'content' => str_repeat('word ', 500), // ~500 words
            'is_published' => true,
        ];

        $this->actingAs($admin)->post(route('admin.blog-posts.store'), $postData);

        $post = BlogPost::where('title', 'Test Post')->first();
        expect($post->reading_time)->toBeGreaterThan(0)
            ->and($post->reading_time)->toBeLessThanOrEqual(5); // ~500 words should be 2-3 min
    })->group('blog-posts', 'reading-time');
});
