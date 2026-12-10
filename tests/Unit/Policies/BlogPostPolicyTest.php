<?php

use App\Models\BlogPost;
use App\Models\User;
use App\Policies\BlogPostPolicy;
use Tests\TestCase;

uses(TestCase::class);

/**
 * @group policies
 * @group authorization
 * @group blog-post-policy
 * @group unit
 */
/**
 * A user with an id and a role, without touching the database.
 */
function policyUser(int $id, string $role): User
{
    $user = new User(['role' => $role]);
    $user->id = $id;

    return $user;
}

/**
 * A post by user 1 in the given publishing state.
 */
function policyPost(string $state): BlogPost
{
    $post = new BlogPost(match ($state) {
        'published' => ['is_published' => true, 'published_at' => now()->subDay()],
        'scheduled' => ['is_published' => true, 'published_at' => now()->addDay()],
        'draft' => ['is_published' => false, 'published_at' => null],
        'draft with a past date' => ['is_published' => false, 'published_at' => now()->subDay()],
    });
    $post->user_id = 1;

    return $post;
}

describe('viewAny method', function () {
    it('allows only admins to list posts in the admin area', function (string $role, bool $allowed) {
        expect((new BlogPostPolicy)->viewAny(policyUser(1, $role)))->toBe($allowed);
    })->with([
        'master admin' => ['master_admin', true],
        'admin' => ['admin', true],
        'member' => ['member', false],
    ]);
});

describe('view method', function () {
    it('lets everyone view a post that is live', function (string $role) {
        expect((new BlogPostPolicy)->view(policyUser(2, $role), policyPost('published')))->toBeTrue();
    })->with(['master_admin', 'admin', 'member']);

    it('shows a post that is not live only to its author and master admins', function (string $state) {
        $policy = new BlogPostPolicy;
        $post = policyPost($state);

        expect($policy->view(policyUser(1, 'admin'), $post))->toBeTrue()
            ->and($policy->view(policyUser(2, 'master_admin'), $post))->toBeTrue()
            ->and($policy->view(policyUser(2, 'admin'), $post))->toBeFalse()
            ->and($policy->view(policyUser(2, 'member'), $post))->toBeFalse();
    })->with(['draft', 'scheduled', 'draft with a past date']);
});

describe('create method', function () {
    it('allows only admins and master admins to create posts', function (string $role, bool $allowed) {
        expect((new BlogPostPolicy)->create(policyUser(1, $role)))->toBe($allowed);
    })->with([
        'master admin' => ['master_admin', true],
        'admin' => ['admin', true],
        'member' => ['member', false],
    ]);
});

describe('update method', function () {
    it('allows post author to update their own post', function () {
        // Arrange: Create user and their post
        $user = new User;
        $user->id = 1;
        $post = new BlogPost;
        $post->user_id = 1;
        $policy = new BlogPostPolicy;

        // Act: Check update authorization
        $result = $policy->update($user, $post);

        // Assert: Author can update their post
        expect($result)->toBeTrue();
    });

    it('denies non-authors from updating posts', function () {
        // Arrange: Create user and post owned by different user
        $user = new User;
        $user->id = 2;
        $post = new BlogPost;
        $post->user_id = 1;
        $policy = new BlogPostPolicy;

        // Act: Check update authorization
        $result = $policy->update($user, $post);

        // Assert: Non-author cannot update the post
        expect($result)->toBeFalse();
    });

    it('denies admins from updating posts they do not own', function () {
        // Arrange: Create admin user and post owned by someone else
        $admin = new User(['role' => 'admin']);
        $admin->id = 2;
        $post = new BlogPost;
        $post->user_id = 1;
        $policy = new BlogPostPolicy;

        // Act: Check update authorization
        $result = $policy->update($admin, $post);

        // Assert: Even admins cannot update posts they don't own
        expect($result)->toBeFalse();
    });

    it('allows master admins to update posts they do not own', function (string $state) {
        expect((new BlogPostPolicy)->update(policyUser(2, 'master_admin'), policyPost($state)))->toBeTrue();
    })->with(['draft', 'scheduled', 'published']);
});

describe('delete method', function () {
    it('allows post author to delete their own post', function () {
        // Arrange: Create user and their post
        $user = new User;
        $user->id = 1;
        $post = new BlogPost;
        $post->user_id = 1;
        $policy = new BlogPostPolicy;

        // Act: Check delete authorization
        $result = $policy->delete($user, $post);

        // Assert: Author can delete their post
        expect($result)->toBeTrue();
    });

    it('denies non-authors from deleting posts', function () {
        // Arrange: Create user and post owned by different user
        $user = new User;
        $user->id = 2;
        $post = new BlogPost;
        $post->user_id = 1;
        $policy = new BlogPostPolicy;

        // Act: Check delete authorization
        $result = $policy->delete($user, $post);

        // Assert: Non-author cannot delete the post
        expect($result)->toBeFalse();
    });

    it('denies admins from deleting posts they do not own', function () {
        // Arrange: Create admin user and post owned by someone else
        $admin = new User(['role' => 'admin']);
        $admin->id = 2;
        $post = new BlogPost;
        $post->user_id = 1;
        $policy = new BlogPostPolicy;

        // Act: Check delete authorization
        $result = $policy->delete($admin, $post);

        // Assert: Even admins cannot delete posts they don't own
        expect($result)->toBeFalse();
    });

    it('denies master admins from deleting posts they do not own', function () {
        // Arrange: Create master admin user and post owned by someone else
        $masterAdmin = new User(['role' => 'master_admin']);
        $masterAdmin->id = 2;
        $post = new BlogPost;
        $post->user_id = 1;
        $policy = new BlogPostPolicy;

        // Act: Check delete authorization
        $result = $policy->delete($masterAdmin, $post);

        // Assert: Even master admins cannot delete posts they don't own
        expect($result)->toBeFalse();
    });
});

describe('restore method', function () {
    it('denies all users from restoring posts', function () {
        // Arrange: Create user and post
        $user = new User(['id' => 1]);
        $post = new BlogPost(['user_id' => 1]);
        $policy = new BlogPostPolicy;

        // Act: Check restore authorization
        $result = $policy->restore($user, $post);

        // Assert: No users can restore posts (even post owner)
        expect($result)->toBeFalse();
    });

    it('denies post author from restoring their own post', function () {
        // Arrange: Create user and their post
        $user = new User;
        $user->id = 1;
        $post = new BlogPost;
        $post->user_id = 1;
        $policy = new BlogPostPolicy;

        // Act: Check restore authorization
        $result = $policy->restore($user, $post);

        // Assert: Even author cannot restore
        expect($result)->toBeFalse();
    });

    it('denies admins from restoring posts', function () {
        // Arrange: Create admin user and post
        $admin = new User(['role' => 'admin']);
        $post = new BlogPost;
        $policy = new BlogPostPolicy;

        // Act: Check restore authorization
        $result = $policy->restore($admin, $post);

        // Assert: Admins cannot restore posts
        expect($result)->toBeFalse();
    });

    it('denies master admins from restoring posts', function () {
        // Arrange: Create master admin user and post
        $masterAdmin = new User(['role' => 'master_admin']);
        $post = new BlogPost;
        $policy = new BlogPostPolicy;

        // Act: Check restore authorization
        $result = $policy->restore($masterAdmin, $post);

        // Assert: Master admins cannot restore posts
        expect($result)->toBeFalse();
    });
});

describe('forceDelete method', function () {
    it('denies all users from force deleting posts', function () {
        // Arrange: Create user and post
        $user = new User;
        $user->id = 1;
        $post = new BlogPost;
        $post->user_id = 1;
        $policy = new BlogPostPolicy;

        // Act: Check forceDelete authorization
        $result = $policy->forceDelete($user, $post);

        // Assert: No users can force delete posts (even post owner)
        expect($result)->toBeFalse();
    });

    it('denies post author from force deleting their own post', function () {
        // Arrange: Create user and their post
        $user = new User;
        $user->id = 1;
        $post = new BlogPost;
        $post->user_id = 1;
        $policy = new BlogPostPolicy;

        // Act: Check forceDelete authorization
        $result = $policy->forceDelete($user, $post);

        // Assert: Even author cannot force delete
        expect($result)->toBeFalse();
    });

    it('denies admins from force deleting posts', function () {
        // Arrange: Create admin user and post
        $admin = new User(['role' => 'admin']);
        $post = new BlogPost;
        $policy = new BlogPostPolicy;

        // Act: Check forceDelete authorization
        $result = $policy->forceDelete($admin, $post);

        // Assert: Admins cannot force delete posts
        expect($result)->toBeFalse();
    });

    it('denies master admins from force deleting posts', function () {
        // Arrange: Create master admin user and post
        $masterAdmin = new User(['role' => 'master_admin']);
        $post = new BlogPost;
        $policy = new BlogPostPolicy;

        // Act: Check forceDelete authorization
        $result = $policy->forceDelete($masterAdmin, $post);

        // Assert: Master admins cannot force delete posts
        expect($result)->toBeFalse();
    });
});
