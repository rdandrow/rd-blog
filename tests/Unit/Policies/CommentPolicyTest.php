<?php

use App\Models\Comment;
use App\Models\User;
use App\Policies\CommentPolicy;

/**
 * A comment by user 1, and a user with the given id and role, without touching the database.
 *
 * @return array{User, Comment}
 */
function commentAndUser(int $userId, string $role): array
{
    $user = new User(['role' => $role]);
    $user->id = $userId;

    $comment = new Comment(['content' => 'A comment']);
    $comment->user_id = 1;

    return [$user, $comment];
}

describe('CommentPolicy', function () {
    it('lets a comment be deleted by its author and by admins, and by no one else', function (int $userId, string $role, bool $allowed) {
        [$user, $comment] = commentAndUser($userId, $role);

        expect((new CommentPolicy)->delete($user, $comment))->toBe($allowed);
    })->with([
        'its author' => [1, 'member', true],
        'another member' => [2, 'member', false],
        'an admin' => [2, 'admin', true],
        'a master admin' => [2, 'master_admin', true],
    ])->group('policies', 'comments');
});
