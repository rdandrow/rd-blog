<?php

namespace App\Policies;

use App\Models\Comment;
use App\Models\User;

class CommentPolicy
{
    /**
     * Determine whether the user can delete the comment: its author, or any admin.
     */
    public function delete(User $user, Comment $comment): bool
    {
        return $user->isAdmin()
            || ($comment->user_id !== null && $comment->user_id === $user->id);
    }
}
