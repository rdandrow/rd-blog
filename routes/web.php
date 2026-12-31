<?php

use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\UserManagementController;
use App\Http\Controllers\Auth\InvitationController;
use App\Http\Controllers\Auth\RegisterController;
use App\Http\Controllers\AuthorProfileController;
use App\Http\Controllers\BlogPostController;
use App\Http\Controllers\BlogPostLikeController;
use App\Http\Controllers\CommentController;
use App\Http\Controllers\PublicBlogController;
use App\Http\Controllers\UserFollowController;
use Illuminate\Support\Facades\Route;

Route::get('/', [PublicBlogController::class, 'index'])->name('home');

// Admin Dashboard. On admin routes 'verified' comes last: it remembers the page to return
// to, which must be one the user may open.
Route::get('admin/dashboard', [DashboardController::class, 'index'])
    ->middleware(['auth', 'ensure.2fa', 'admin', 'verified'])
    ->name('dashboard');

Route::get('blog', [PublicBlogController::class, 'list'])->name('blog');

// Invitation acceptance routes (public, guest-only)
Route::get('/invitation/accept/{token}', [InvitationController::class, 'show'])
    ->middleware(['guest', 'throttle:invitation-show'])
    ->name('invitation.show');
Route::post('/invitation/accept/{token}', [InvitationController::class, 'accept'])
    ->middleware(['guest', 'throttle:invitation-accept'])
    ->name('invitation.accept');

// Blog Post Management Routes (Admin)
Route::middleware(['auth', 'ensure.2fa', 'admin', 'verified'])->prefix('admin')->name('admin.')->group(function () {
    Route::get('blog-posts/drafts', [BlogPostController::class, 'drafts'])->name('blog-posts.drafts');

    // Every numeric throttle needs its own prefix (the third value): without one it
    // counts per user across all such routes, so likes could block a password change.

    // Image upload for markdown content
    Route::post('blog-posts/upload-image', [BlogPostController::class, 'uploadImage'])
        ->middleware('throttle:20,1,post-image-upload')
        ->name('blog-posts.upload-image');

    // Blog post resource routes (store and update have custom rate limiting below)
    Route::resource('blog-posts', BlogPostController::class)
        ->except(['store', 'update']);

    // Store and update routes with stricter rate limiting (10 requests per minute)
    Route::post('blog-posts', [BlogPostController::class, 'store'])
        ->middleware('throttle:10,1,post-save')
        ->name('blog-posts.store');

    Route::match(['put', 'patch'], 'blog-posts/{blog_post}', [BlogPostController::class, 'update'])
        ->middleware('throttle:10,1,post-save')
        ->name('blog-posts.update');
});

// User Management Routes (Master Admin Only)
Route::middleware(['auth', 'ensure.2fa', 'master.admin', 'verified'])->prefix('admin/users')->name('admin.users.')->group(function () {
    Route::get('admins', [UserManagementController::class, 'indexAdmins'])->name('admins');
    Route::get('members', [UserManagementController::class, 'indexMembers'])->name('members');
    Route::patch('{user}/role', [UserManagementController::class, 'updateRole'])->name('updateRole');
    Route::delete('{user}', [UserManagementController::class, 'destroy'])->name('destroy');

    // User creation and invitation routes with rate limiting (email-sending operations)
    Route::post('/', [UserManagementController::class, 'store'])
        ->middleware('throttle:20,1,user-create')
        ->name('store');
    Route::post('{user}/resend-invitation', [UserManagementController::class, 'resendInvitation'])
        ->middleware('throttle:admin-invitation-resend')
        ->name('resendInvitation');
});

// Public blog post route (individual post viewing by slug)
Route::get('blog/{slug}', [PublicBlogController::class, 'show'])->name('blog.show');

// Where an unverified reader goes to be able to comment: 'verified' sends them to verify,
// and brings them back to the post afterwards.
Route::get('blog/{slug}/verify-email', fn (string $slug) => to_route('blog.show', $slug))
    ->middleware(['auth', 'verified'])
    ->name('blog.verify-email');

// Author profile route
Route::get('author/{id}', [AuthorProfileController::class, 'show'])->name('author.profile');

// Comment, like, and follow routes (a verified email, with rate limiting)
Route::middleware(['auth', 'verified', 'throttle:10,1,social'])->group(function () {
    Route::post('blog/{slug}/comments', [CommentController::class, 'store'])->name('comments.store');
    Route::post('blog/{slug}/like', [BlogPostLikeController::class, 'toggle'])->name('blog.like.toggle');
    Route::post('user/{userId}/follow', [UserFollowController::class, 'toggle'])->name('user.follow.toggle');
});

// Delete comment route (no verified email needed, so you can always remove your own)
Route::middleware(['auth'])->group(function () {
    Route::delete('comments/{comment}', [CommentController::class, 'destroy'])->name('comments.destroy');
});

// Two-factor authentication setup routes (for new users during registration)
Route::middleware(['auth'])->group(function () {
    Route::get('/register/setup-two-factor', [RegisterController::class, 'showTwoFactorSetup'])
        ->name('register.setup-two-factor');
    // Separate prefixes, so starting setup doesn't use up confirmation attempts.
    Route::post('/register/setup-two-factor', [RegisterController::class, 'startTwoFactorSetup'])
        ->middleware('throttle:6,1,two-factor-setup')
        ->name('register.setup-two-factor.start');

    // Not Fortify's 'two-factor' limiter: it keys on login.id, which is unset for
    // authenticated users, so everyone at one address would share one count.
    Route::post('/two-factor-challenge/confirm', [RegisterController::class, 'confirmTwoFactorAuthentication'])
        ->middleware('throttle:6,1,two-factor-confirm');
});

require __DIR__.'/settings.php';
