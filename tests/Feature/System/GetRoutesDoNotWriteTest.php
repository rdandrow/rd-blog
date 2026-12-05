<?php

use App\Models\BlogPost;
use App\Models\User;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Routing\Route as RouteDefinition;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;

/**
 * Every GET route must be safe to repeat: browsers prefetch, crawlers follow links,
 * and a cross-site <img> can trigger one. So no GET may write to the database,
 * except the writes allowed below, each tied to the routes that make it.
 *
 * This sweeps every GET route the app registers, as each kind of visitor, instead of
 * relying on per-route tests that a new route can miss. It exists because the 2FA
 * setup page once rotated a confirmed user's secret on GET and locked them out.
 *
 * A route that errors fails the sweep too: an error can stop a request before its
 * write, and on Postgres it aborts the test transaction, which would hide every
 * later route's queries. A new route with a parameter this test can't fill fails
 * with a message: add a fixture.
 *
 * Helpers are closures, not global functions, so they can't collide with other
 * test files.
 */
dataset('visitors', [
    'guest' => [fn () => null],
    'member who has not started 2FA setup' => [fn () => User::factory()->withoutTwoFactor()->create(['role' => 'member'])],
    // After POST /register/setup-two-factor: a pending secret, not yet confirmed.
    'member with 2FA setup pending' => [fn () => User::factory()->withTwoFactor()->create(['role' => 'member', 'two_factor_confirmed_at' => null])],
    'member' => [fn () => User::factory()->withTwoFactor()->create(['role' => 'member'])],
    'admin' => [fn () => User::factory()->admin()->withTwoFactor()->create()],
    'master admin' => [fn () => User::factory()->masterAdmin()->withTwoFactor()->create()],
]);

it('makes no unexpected database writes on any GET route', function (?User $visitor) {
    // Writes a GET may make on purpose: route name (or '*' for middleware that runs
    // everywhere) => SQL patterns.
    $allowedWrites = [
        // Best-effort analytics on public post pages (PublicBlogController::show).
        'blog.show' => ['/^insert into "blog_post_views"/i'],
        // TrackLastActiveAt middleware: at most once per 5 minutes per user.
        '*' => ['/^update "users" set "last_active_at" = \? where "id" = \?$/i'],
    ];

    // GET routes this sweep can't meaningfully request, with the reason.
    $skipped = [
        // Laravel's signed email-verification link: a GET that marks the email
        // verified by design. Its signature protects it from cross-site requests.
        'verification.verify',
        // Serves files from disk; no database involved.
        'storage.local',
    ];

    $isWrite = fn (string $sql): bool => (bool) preg_match(
        '/^\s*(insert|update|delete|truncate|alter|create|drop|merge|copy)\b'
        .'|^\s*with\b.*\b(insert|update|delete)\b'
        .'|\bfor\s+(no\s+key\s+)?update\b/is',
        $sql,
    );

    $isAllowed = function (string $sql, ?string $routeName) use ($allowedWrites): bool {
        foreach ([$routeName, '*'] as $key) {
            foreach ($allowedWrites[$key] ?? [] as $pattern) {
                if (preg_match($pattern, trim($sql))) {
                    return true;
                }
            }
        }

        return false;
    };

    // Real records for every route parameter, so routes run their main path. An
    // admin visitor owns the post, so owner-only pages run instead of a 403.
    $author = $visitor?->isAdmin() ? $visitor : User::factory()->admin()->withTwoFactor()->create();
    $published = BlogPost::factory()->published()->create(['user_id' => $author->id]);
    $inviteToken = Str::random(64);
    User::factory()->create([
        'invitation_token' => hash('sha256', $inviteToken),
        'invitation_sent_at' => now(),
        'invitation_accepted_at' => null,
    ]);
    $fixtures = [
        'blog_post' => $published->id,
        'slug' => $published->slug,
        'id' => $author->id,
        'token' => $inviteToken,
    ];

    $current = null;
    $writes = [];
    DB::listen(function (QueryExecuted $query) use (&$writes, &$current, $isWrite, $isAllowed) {
        if ($isWrite($query->sql) && ! $isAllowed($query->sql, $current['name'])) {
            $writes[] = "{$current['label']}: {$query->sql}";
        }
    });

    $routes = collect(Route::getRoutes()->getRoutes())
        ->filter(fn (RouteDefinition $route) => in_array('GET', $route->methods(), true))
        ->reject(fn (RouteDefinition $route) => in_array($route->getName(), $skipped, true));

    $errors = [];
    foreach ($routes as $route) {
        $uri = $route->uri();
        foreach ($route->parameterNames() as $name) {
            expect(array_key_exists($name, $fixtures))
                ->toBeTrue("Route [{$route->uri()}] needs a fixture for {{$name}}");
            $uri = str_replace("{{$name}}", (string) $fixtures[$name], $uri);
        }

        $current = ['name' => $route->getName(), 'label' => 'GET /'.ltrim($route->uri(), '/')];
        $request = $visitor ? $this->actingAs($visitor) : $this;
        // Past password.confirm, so the 2FA settings routes run their real code.
        $response = $request->withSession(['auth.password_confirmed_at' => time()])->get(url($uri));

        if ($response->status() >= 500) {
            $errors[] = "{$current['label']}: {$response->status()} "
                .Str::limit((string) $response->exception?->getMessage(), 160);
        }
    }

    expect($routes)->not->toBeEmpty()
        ->and($errors)->toBe([])
        ->and($writes)->toBe([]);
})->with('visitors');
