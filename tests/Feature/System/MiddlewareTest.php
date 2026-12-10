<?php

/**
 * Middleware Test Suite: who each group of routes lets in, and what the framework's
 * middleware does to a request before it reaches a controller.
 */

use App\Models\BlogPost;
use App\Models\User;
use Illuminate\Support\Facades\Route;

describe('Middleware Execution Order', function () {
    it('executes authentication middleware before authorization', function () {
        $admin = createTestAdmin();
        $post = createPublishedPost(['user_id' => $admin->id]);

        $response = $this->get(route('admin.blog-posts.edit', $post));

        expect($response)->toRedirectToLogin();
    })->group('middleware', 'authentication', 'authorization');

    it('executes role authorization middleware after authentication', function () {
        $member = createTestMember();

        $response = $this->actingAs($member)->get(route('admin.blog-posts.index'));

        expect($response)->toBeForbidden();
    })->group('middleware', 'authentication', 'authorization', 'roles');

    it('redirects authenticated users from guest-only routes', function () {
        $user = createTestMember();

        $response = $this->actingAs($user)->get(route('login'));

        expect($response->isRedirection())->toBeTrue();
    })->group('middleware', 'authentication');

});

describe('Role-Based Middleware', function () {
    it('allows master admin through admin middleware', function () {
        $masterAdmin = createTestMasterAdmin();

        $response = $this->actingAs($masterAdmin)->get(route('admin.blog-posts.index'));

        expect($response->status())->toBe(HTTP_OK);
    })->group('middleware', 'roles', 'authorization');

    it('allows regular admin through admin middleware', function () {
        $admin = createTestAdmin();

        $response = $this->actingAs($admin)->get(route('admin.blog-posts.index'));

        expect($response->status())->toBe(HTTP_OK);
    })->group('middleware', 'roles', 'authorization');

    it('blocks member users from admin routes', function () {
        $member = createTestMember();

        $response = $this->actingAs($member)->get(route('admin.blog-posts.index'));

        expect($response)->toBeForbidden();
    })->group('middleware', 'roles', 'authorization');

    it('blocks regular admins from master admin routes', function () {
        $admin = createTestAdmin();

        $response = $this->actingAs($admin)->get(route('admin.users.admins'));

        expect($response)->toBeForbidden();
    })->group('middleware', 'roles', 'authorization');

    it('allows master admins through master admin middleware', function () {
        $masterAdmin = createTestMasterAdmin();

        $response = $this->actingAs($masterAdmin)->get(route('admin.users.admins'));

        expect($response->status())->toBe(HTTP_OK);
    })->group('middleware', 'roles', 'authorization');
});

describe('Every protected route', function () {
    /** Request each route under the middleware, with its first method (GET, POST, ...). */
    function requestEachRouteWith(string $middleware, callable $check): void
    {
        // Real records: route model binding runs before our middleware, and answers 404
        // for a missing one.
        $post = createPublishedPost();
        $parameters = ['{blog_post}' => $post->id, '{user}' => $post->user_id];

        $routes = collect(Route::getRoutes()->getRoutes())
            ->filter(fn ($route) => in_array($middleware, $route->gatherMiddleware(), true));
        expect($routes)->not->toBeEmpty();

        foreach ($routes as $route) {
            $url = '/'.strtr($route->uri(), $parameters);
            expect($url)->not->toContain('{');
            $check(test()->call($route->methods()[0], $url), $route);
        }
    }

    it('sends a user without 2FA to set it up, except on the 2FA settings page', function () {
        $this->actingAs(User::factory()->masterAdmin()->create());
        $open = [];

        requestEachRouteWith('ensure.2fa', function ($response, $route) use (&$open) {
            if ($response->headers->get('Location') !== route('register.setup-two-factor')) {
                $open[] = $route->getName();
            }
        });

        expect($open)->toBe(['two-factor.show']);
    })->group('middleware', '2fa');

    it('is closed to the roles below it', function (string $middleware, ?string $role) {
        if ($role) {
            $this->actingAs(createTestMember(['role' => $role]));
        }

        requestEachRouteWith($middleware, function ($response, $route) use ($role) {
            $role
                ? expect($response->status())->toBe(403, $route->uri())
                : expect($response->headers->get('Location'))->toBe(route('login'), $route->uri());
        });
    })->with([
        'admin routes, guest' => ['admin', null],
        'admin routes, member' => ['admin', 'member'],
        'master admin routes, guest' => ['master.admin', null],
        'master admin routes, member' => ['master.admin', 'member'],
        'master admin routes, admin' => ['master.admin', 'admin'],
    ])->group('middleware', 'roles', 'authorization');

    it('has the middleware its address calls for', function (string $prefix, array $oneOf) {
        $routes = collect(Route::getRoutes()->getRoutes())
            ->filter(fn ($route) => str($route->uri())->is([$prefix, $prefix.'/*']));
        $missing = $routes
            ->reject(fn ($route) => array_intersect($oneOf, $route->gatherMiddleware()))
            ->map(fn ($route) => $route->uri());

        expect($routes)->not->toBeEmpty()
            ->and($missing)->toBeEmpty();
    })->with([
        'admin pages: a role' => ['admin', ['admin', 'master.admin']],
        'admin pages: 2FA' => ['admin', ['ensure.2fa']],
        'user management: master admin' => ['admin/users', ['master.admin']],
        'settings: 2FA' => ['settings', ['ensure.2fa']],
    ])->group('middleware', 'roles', 'authorization');
});

describe('Request Transformation Middleware', function () {
    it('rejects POST requests without a CSRF token', function () {
        // Query first: that migrates the database, which asks for confirmation in production.
        User::count();
        // Laravel skips the check while the environment is "testing".
        $this->app['env'] = 'production';

        $this->post(route('login.store'), ['email' => 'a@example.com', 'password' => 'x'])
            ->assertStatus(419);
        $this->withSession(['_token' => 'token'])
            ->post(route('login.store'), ['_token' => 'token', 'email' => 'a@example.com', 'password' => 'x'])
            ->assertSessionHasErrors('email');
    })->group('middleware', 'csrf');

    it('trims string inputs', function () {
        $admin = createTestAdmin();

        $response = $this->actingAs($admin)->post(route('admin.blog-posts.store'), [
            'title' => '  Test Post  ',
            'excerpt' => '  Test excerpt  ',
            'content' => '  Test content  ',
            'is_published' => true,
        ]);

        expect($response->isRedirection())->toBeTrue();

        $post = BlogPost::latest()->first();
        expect($post->title)->toBe('Test Post')
            ->and($post->excerpt)->toBe('Test excerpt');
    })->group('middleware', 'transformation');

    it('converts empty strings to null', function () {
        $admin = createTestAdmin();

        $response = $this->actingAs($admin)->post(route('admin.blog-posts.store'), [
            'title' => 'Test Post',
            'excerpt' => 'Test excerpt',
            'content' => 'Test content',
            'featured_image' => '',
            'is_published' => false,
        ]);

        $post = BlogPost::latest()->first();
        expect($post->featured_image)->toBeNull();
    })->group('middleware', 'transformation');
});

describe('Authorization Middleware', function () {
    it('allows access to own resources with proper authorization', function () {
        $admin = createTestAdmin();
        $post = createPublishedPost(['user_id' => $admin->id]);

        $response = $this->actingAs($admin)->get(route('admin.blog-posts.edit', $post));

        expect($response->status())->toBe(HTTP_OK);
    })->group('middleware', 'authorization');

    it('prevents access to other users resources', function () {
        $admin1 = createTestAdmin();
        $admin2 = createTestAdmin();
        $post = createPublishedPost(['user_id' => $admin1->id]);

        $response = $this->actingAs($admin2)->get(route('admin.blog-posts.edit', $post));

        expect($response)->toBeForbidden();
    })->group('middleware', 'authorization');

    it('allows public routes without authentication', function () {
        $post = createPublishedPost();

        $response = $this->get(route('blog.show', $post->slug));

        expect($response->status())->toBe(HTTP_OK);
    })->group('middleware', 'authorization');

});
