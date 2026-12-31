// Comments as the post page receives them, and the formatting its parts share.

export interface Comment {
    id: number;
    content: string;
    created_at: string;
    user: {
        id: number;
        name: string;
    };
    /** What this visitor may do with the comment, decided by the server (CommentPolicy). */
    can: { delete: boolean };
    replies?: Comment[];
}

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
