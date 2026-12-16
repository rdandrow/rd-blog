// Comments as the post page receives them, and the rules its parts share.

export interface Comment {
    id: number;
    content: string;
    created_at: string;
    user: {
        id: number;
        name: string;
    };
    replies?: Comment[];
}

/**
 * Whether to offer Delete. The server decides for real (CommentController::destroy);
 * this only hides a button that would be refused.
 */
export const canDeleteComment = (
    user: { id: number; role: string } | null | undefined,
    comment: Comment,
) => {
    if (!user) return false;

    // User can delete their own comments, or admins can delete any comment
    return (
        comment.user.id === user.id ||
        user.role === 'admin' ||
        user.role === 'master_admin'
    );
};

export const formatCommentDate = (dateString: string): string => {
    const date = new Date(dateString);
    const dateStr = date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    });
    const timeStr = date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
    });
    return `${dateStr} at ${timeStr}`;
};
