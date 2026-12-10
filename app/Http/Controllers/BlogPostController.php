<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreBlogPostRequest;
use App\Http\Requests\UpdateBlogPostRequest;
use App\Models\BlogPost;
use App\Services\BlogImageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;
use Inertia\Response;

class BlogPostController extends Controller
{
    public function __construct(
        private readonly BlogImageService $imageService
    ) {}

    /**
     * Display a listing of the resource.
     */
    public function index(): Response
    {
        $this->authorize('viewAny', BlogPost::class);

        $posts = BlogPost::with('author:id,name')
            ->where('user_id', Auth::id())
            ->published()
            ->orderBy('created_at', 'desc')
            ->paginate(10);

        return Inertia::render('Admin/BlogPosts/Index', [
            'posts' => $posts,
        ]);
    }

    /**
     * Display a listing of posts that aren't live (drafts and scheduled posts): the
     * user's own, or every author's for a master admin.
     */
    public function drafts(Request $request): Response
    {
        $this->authorize('viewAny', BlogPost::class);

        $user = $request->user();

        $drafts = BlogPost::with('author:id,name')
            ->when(! $user->isMasterAdmin(), fn ($query) => $query->where('user_id', $user->id))
            ->notLive()
            ->orderBy('updated_at', 'desc')
            ->paginate(10)
            ->through(fn (BlogPost $post) => [
                ...$post->toArray(),
                'can' => ['delete' => $user->can('delete', $post)],
            ]);

        return Inertia::render('Admin/BlogPosts/Drafts', [
            'posts' => $drafts,
            'showsAllAuthors' => $user->isMasterAdmin(),
        ]);
    }

    /**
     * Show the form for creating a new resource.
     */
    public function create(): Response
    {
        $this->authorize('create', BlogPost::class);

        return Inertia::render('Admin/BlogPosts/Create');
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(StoreBlogPostRequest $request): RedirectResponse
    {
        $validated = $request->validated();

        // Handle featured image upload or URL using service
        $validated['featured_image'] = $this->imageService->handleCreate(
            $request->file('featured_image_file'),
            $validated['featured_image'] ?? null
        );

        $post = BlogPost::create([
            ...$validated,
            'user_id' => Auth::id(),
            'published_at' => $validated['is_published']
                ? ($validated['published_at'] ?? now())
                : null,
        ]);

        return redirect()
            ->route('admin.blog-posts.show', $post)
            ->with('success', 'Blog post created successfully!');
    }

    /**
     * Display the specified resource (Admin).
     */
    public function show(Request $request, BlogPost $blogPost): Response
    {
        $this->authorize('view', $blogPost);

        $blogPost->load('author:id,name');

        return Inertia::render('Admin/BlogPosts/Show', [
            'post' => $blogPost,
            'can' => ['update' => $request->user()->can('update', $blogPost)],
            'isLive' => $blogPost->isLive(),
        ]);
    }

    /**
     * Display a blog post by slug (Public).
     */
    public function showBySlug(string $slug): Response
    {
        $post = BlogPost::with('author')
            ->where('slug', $slug)
            ->where('is_published', true)
            ->firstOrFail();

        return Inertia::render('BlogPost', [
            'post' => $post,
        ]);
    }

    /**
     * Show the form for editing the specified resource.
     */
    public function edit(Request $request, BlogPost $blogPost): Response
    {
        $this->authorize('update', $blogPost);

        return Inertia::render('Admin/BlogPosts/Edit', [
            'post' => $blogPost->withoutRelations(),
            'otherAuthorName' => $blogPost->user_id === $request->user()->id
                ? null
                : $blogPost->author?->name,
        ]);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(UpdateBlogPostRequest $request, BlogPost $blogPost): RedirectResponse
    {
        $validated = $request->validated();

        // Handle image updates
        $validated['featured_image'] = $this->imageService->handleUpdate(
            newFile: $request->file('featured_image_file'),
            newUrl: $validated['featured_image'] ?? null,
            removeCurrentImage: $validated['remove_current_image'] ?? false,
            currentImagePath: $blogPost->featured_image
        );

        // Remove the fields that only steer the update from the data to be saved
        unset($validated['remove_current_image'], $validated['updated_at']);

        $blogPost->update([
            ...$validated,
            'published_at' => $validated['is_published']
                ? ($validated['published_at'] ?? $blogPost->published_at ?? now())
                : null,
        ]);

        return redirect()
            ->route('admin.blog-posts.show', $blogPost)
            ->with('success', 'Blog post updated successfully!');
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(BlogPost $blogPost): RedirectResponse
    {
        $this->authorize('delete', $blogPost);

        // Delete associated image if it exists
        $this->imageService->delete($blogPost->featured_image);

        $blogPost->delete();

        return redirect()
            ->route('admin.blog-posts.index')
            ->with('success', 'Blog post deleted successfully!');
    }

    /**
     * Upload an image for markdown content
     */
    public function uploadImage(Request $request): JsonResponse
    {
        $this->authorize('create', BlogPost::class);

        $request->validate([
            'image' => 'required|image|mimes:jpeg,png,gif,webp|max:2048',
        ]);

        try {
            $fullPath = $this->imageService->upload($request->file('image'));
            $url = asset($fullPath);

            return response()->json([
                'success' => true,
                'url' => $url,
                'path' => $fullPath,
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to upload blog post image', [
                'exception' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return response()->json([
                'success' => false,
                'error' => config('app.debug')
                    ? 'Failed to upload image: '.$e->getMessage()
                    : 'Failed to upload image. Please try again.',
            ], 500);
        }
    }
}
