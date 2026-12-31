<?php

namespace App\Http\Controllers;

use App\Models\BlogPost;
use App\Models\Comment;
use App\Services\DashboardMetricsService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class CommentController extends Controller
{
    public function __construct(
        private DashboardMetricsService $dashboardMetricsService,
    ) {}

    /**
     * Store a newly created comment.
     */
    public function store(Request $request, string $slug): RedirectResponse
    {
        $blogPost = BlogPost::published()->where('slug', $slug)->firstOrFail();

        $validated = $request->validate([
            'content' => ['required', 'string', 'max:1000'],
            'parent_id' => ['nullable', 'exists:comments,id'],
        ], [
            // The reader sees this: the comment can go while they type a reply to it.
            'parent_id.exists' => 'The comment you replied to has been deleted.',
        ]);

        // If parent_id is provided, verify it belongs to the same blog post
        if (isset($validated['parent_id'])) {
            $parentComment = Comment::findOrFail($validated['parent_id']);
            if ($parentComment->blog_post_id !== $blogPost->id) {
                return back()->withErrors(['parent_id' => 'This reply does not belong to the current post.']);
            }
        }

        Comment::create([
            'blog_post_id' => $blogPost->id,
            'user_id' => $request->user()->id,
            'parent_id' => $validated['parent_id'] ?? null,
            'content' => $validated['content'],
        ]);

        $this->dashboardMetricsService->invalidateDashboardCache();

        return back()->with('success', isset($validated['parent_id']) ? 'Reply added successfully!' : 'Comment added successfully!');
    }

    /**
     * Remove the specified comment.
     */
    public function destroy(Comment $comment): RedirectResponse
    {
        $this->authorize('delete', $comment);

        $comment->delete();

        $this->dashboardMetricsService->invalidateDashboardCache();

        return back()->with('success', 'Comment deleted successfully!');
    }
}
