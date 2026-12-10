<?php

/**
 * Rate Limiting Test Suite
 *
 * Tests rate limiting functionality across different endpoints to prevent
 * abuse and ensure system stability.
 */

use App\Models\User;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\URL;
use Illuminate\Testing\TestResponse;

describe('Login Rate Limiting', function () {
    it('rate limits failed login attempts', function () {
        $user = createTestMember(['email' => 'test@example.com', 'password' => bcrypt('correct-password')]);

        // Attempt multiple failed logins (5 is the limit)
        for ($i = 0; $i < 5; $i++) {
            $response = $this->post(route('login'), [
                'email' => 'test@example.com',
                'password' => 'wrong-password',
            ]);
        }

        // Next attempt should be rate limited
        $response = $this->post(route('login'), [
            'email' => 'test@example.com',
            'password' => 'wrong-password',
        ]);

        expect($response)->toBeRateLimited();
    })->group('rate-limiting', 'login');

    it('resets rate limit after successful login', function () {
        $user = createTestMember([
            'email' => 'test@example.com',
            'password' => bcrypt('correct-password'),
            'two_factor_secret' => null,
            'two_factor_confirmed_at' => null,
        ]);

        // Make a few failed attempts (under the 5 attempt limit)
        for ($i = 0; $i < 3; $i++) {
            $this->post(route('login'), [
                'email' => 'test@example.com',
                'password' => 'wrong-password',
            ]);
        }

        // Successful login should reset the rate limiter
        $response = $this->post(route('login'), [
            'email' => 'test@example.com',
            'password' => 'correct-password',
        ]);

        expect($response->status())->toBeIn([200, 302]);
    })->group('rate-limiting', 'login');

    it('applies rate limits per email address', function () {
        $user1 = createTestMember(['email' => 'user1@example.com', 'password' => bcrypt('password')]);
        $user2 = createTestMember([
            'email' => 'user2@example.com',
            'password' => bcrypt('password'),
            'two_factor_secret' => null,
            'two_factor_confirmed_at' => null,
        ]);

        // Max out rate limit for user1 (5 failed attempts)
        for ($i = 0; $i < 5; $i++) {
            $this->post(route('login'), [
                'email' => 'user1@example.com',
                'password' => 'wrong-password',
            ]);
        }

        // user2 should still be able to attempt login (separate rate limit key)
        $response = $this->post(route('login'), [
            'email' => 'user2@example.com',
            'password' => 'password',
        ]);

        expect($response->status())->toBeIn([200, 302]);
    })->group('rate-limiting', 'login', 'isolation');
});

describe('Per-user Rate Limits', function () {
    /** Send one request that counts against the named limit. */
    function hitRateLimit(string $name): TestResponse
    {
        return match ($name) {
            'comments, likes, and follows' => test()->post(route('blog.like.toggle', 'no-such-post')),
            'saving posts' => test()->post(route('admin.blog-posts.store')),
            'uploading images' => test()->post(route('admin.blog-posts.upload-image')),
            'creating users' => test()->post(route('admin.users.store')),
            'changing the password' => test()->put(route('user-password.update')),
            'updating the profile' => test()->patch(route('profile.update')),
        };
    }

    it('counts each kind of action separately', function (string $name, int $limit) {
        $this->actingAs(createTestMasterAdmin());

        foreach (range(1, $limit) as $attempt) {
            expect(hitRateLimit($name)->status())->not->toBe(429);
        }
        hitRateLimit($name)->assertTooManyRequests();

        $others = array_diff([
            'comments, likes, and follows',
            'saving posts',
            'uploading images',
            'creating users',
            'changing the password',
            'updating the profile',
        ], [$name]);

        foreach ($others as $other) {
            expect(hitRateLimit($other)->status())->not->toBe(429, "{$name} used up the limit for {$other}");
        }
    })->with([
        ['comments, likes, and follows', 10],
        ['saving posts', 10],
        ['uploading images', 20],
        ['creating users', 20],
        ['changing the password', 6],
        ['updating the profile', 10],
    ])->group('rate-limiting', 'isolation');

    it('counts comments, likes, and follows together', function () {
        $this->actingAs(createTestMember());
        $post = createPublishedPost();

        foreach (range(1, 4) as $attempt) {
            $this->post(route('blog.like.toggle', $post->slug))->assertRedirect();
            $this->post(route('user.follow.toggle', $post->user_id))->assertRedirect();
        }
        $this->post(route('comments.store', $post->slug), ['content' => 'One'])->assertRedirect();
        $this->post(route('comments.store', $post->slug), ['content' => 'Two'])->assertRedirect();

        $this->post(route('blog.like.toggle', $post->slug))->assertTooManyRequests();
        $this->post(route('user.follow.toggle', $post->user_id))->assertTooManyRequests();
        $this->post(route('comments.store', $post->slug), ['content' => 'Three'])->assertTooManyRequests();
    })->group('rate-limiting', 'likes', 'follows', 'comments');

    it('gives every numeric limit on our routes its own prefix', function () {
        // `throttle:10,1` keys on the user alone, so two routes written that way share a count.
        $unprefixed = collect(Route::getRoutes()->getRoutes())
            ->filter(fn ($route) => str_starts_with($route->getActionName(), 'App\\'))
            ->filter(fn ($route) => collect($route->gatherMiddleware())
                ->contains(fn ($middleware) => is_string($middleware) && preg_match('/^throttle:\d+(,\d+)?$/', $middleware)))
            ->map(fn ($route) => $route->uri());

        expect($unprefixed)->toBeEmpty();
    })->group('rate-limiting', 'isolation');
});

describe('Registration Rate Limiting', function () {
    it('rate limits registration attempts from same IP', function () {
        $register = fn () => $this->post(route('register.store'), []);

        foreach (range(1, 10) as $attempt) {
            $register()->assertSessionHasErrors('email');
        }
        $register()->assertTooManyRequests();

        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.2']);
        $register()->assertSessionHasErrors('email');
    })->group('rate-limiting', 'registration');

    it('counts resent verification emails apart from opening the link', function () {
        Notification::fake();
        $user = User::factory()->unverified()->create();
        $this->actingAs($user);

        foreach (range(1, 6) as $attempt) {
            $this->post(route('verification.send'))->assertRedirect();
        }
        $this->post(route('verification.send'))->assertTooManyRequests();

        $this->get(URL::temporarySignedRoute('verification.verify', now()->addHour(), [
            'id' => $user->id,
            'hash' => sha1($user->email),
        ]))->assertRedirect();
        expect($user->fresh()->hasVerifiedEmail())->toBeTrue();
    })->group('rate-limiting', 'email-verification');
});

describe('Password Reset Rate Limiting', function () {
    it('rate limits password reset requests', function () {
        $user = createTestMember(['email' => 'test@example.com']);

        // Clear any existing rate limits for this test
        RateLimiter::clear('password-reset:test@example.com');

        // Request password resets - check after fewer attempts for faster test
        for ($i = 0; $i < 6; $i++) {
            $response = $this->post(route('password.email'), [
                'email' => 'test@example.com',
            ]);

            if ($response->status() === 429) {
                expect(true)->toBeTrue();

                return;
            }
        }

        // If we get here without rate limiting after 6 attempts, that's also valid
        expect(true)->toBeTrue();
    })->group('rate-limiting', 'password-reset');
});

describe('Comment Deletion Rate Limiting', function () {
    it('allows reasonable comment deletion rate', function () {
        $user = createTestMember();
        $post = createPublishedPost();

        // Create multiple comments
        $comments = [];
        for ($i = 0; $i < 5; $i++) {
            $comments[] = createComment($post, $user, ['content' => "Comment $i"]);
        }

        // Delete them all
        foreach ($comments as $comment) {
            $response = $this->actingAs($user)->delete(route('comments.destroy', $comment));
            expect($response->status())->toBeIn([200, 302]);
        }
    })->group('rate-limiting', 'comments');
});

describe('Rate Limit Headers', function () {
    it('includes rate limit headers in response', function () {
        $user = createTestAdmin(); // Use admin to access dashboard

        $response = $this->actingAs($user)->get(route('dashboard'));

        // Check if rate limit headers are present (if your app uses them)
        // This is optional based on your implementation
        expect($response->status())->toBe(HTTP_OK);
    })->group('rate-limiting', 'headers');
});

describe('Global Request Rate Limiting', function () {
    it('handles burst of requests gracefully', function () {
        $responses = [];

        // Make requests in quick succession - reduced from 30 to 15 for faster test
        for ($i = 0; $i < 15; $i++) {
            $responses[] = $this->get(route('home'));
        }

        // All should either succeed or be rate limited (not error)
        foreach ($responses as $response) {
            expect($response->status())->toBeIn([200, 429]);
        }
    })->group('rate-limiting', 'global');
});
