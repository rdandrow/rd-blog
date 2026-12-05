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
 * except the writes listed below, each with its reason.
 *
 * This sweeps every GET route the app registers, as each kind of visitor, instead of
 * relying on per-route tests that a new route can miss. It exists because the 2FA
 * setup page once rotated a confirmed user's secret on GET and locked them out.
 *
 * A new route with a parameter this test can't fill fails here: add a fixture.
 */

/** Writes a GET may make on purpose, by SQL pattern. */
const ALLOWED_GET_WRITES = [
    // Best-effort analytics on public post pages (PublicBlogController::show).
    '/^insert into "blog_post_views"/i',
    // TrackLastActiveAt: at most once per 5 minutes per user.
    '/^update "users" set "last_active_at" = \? where "id" = \?$/i',
];

/** GET routes this sweep can't meaningfully request, by route name, with the reason. */
const SKIPPED_GET_ROUTES = [
    // Laravel's signed email-verification link: a GET that marks the email verified
    // by design. Its signature is the protection against cross-site requests.
    'verification.verify',
    // Serves files from disk; no database involved.
    'storage.local',
];

function isWrite(string $sql): bool
{
    return (bool) preg_match('/^\s*(insert|update|delete|truncate|alter|create|drop|upsert|merge)\b/i', $sql);
}

function isAllowedWrite(string $sql): bool
{
    foreach (ALLOWED_GET_WRITES as $pattern) {
        if (preg_match($pattern, trim($sql))) {
            return true;
        }
    }

    return false;
}

/** @return list<RouteDefinition> */
function getRoutesToSweep(): array
{
    return collect(Route::getRoutes()->getRoutes())
        ->filter(fn (RouteDefinition $route) => in_array('GET', $route->methods(), true))
        ->reject(fn (RouteDefinition $route) => in_array($route->getName(), SKIPPED_GET_ROUTES, true))
        ->values()
        ->all();
}

/**
 * Real records for every route parameter, so each route runs its main path rather
 * than a 404.
 *
 * @return array<string, string|int>
 */
function getRouteFixtures(User $author): array
{
    $published = BlogPost::factory()->published()->create(['user_id' => $author->id]);
    $inviteToken = Str::random(64);
    User::factory()->create([
        'invitation_token' => hash('sha256', $inviteToken),
        'invitation_sent_at' => now(),
        'invitation_accepted_at' => null,
    ]);

    return [
        'blog_post' => $published->id,
        'slug' => $published->slug,
        'id' => $author->id,
        'token' => $inviteToken,
    ];
}

dataset('visitors', [
    'guest' => [fn () => null],
    'member mid-setup, no 2FA yet' => [fn () => User::factory()->withoutTwoFactor()->create(['role' => 'member'])],
    'member' => [fn () => User::factory()->withTwoFactor()->create(['role' => 'member'])],
    'admin' => [fn () => User::factory()->admin()->withTwoFactor()->create()],
    'master admin' => [fn () => User::factory()->masterAdmin()->withTwoFactor()->create()],
]);

it('makes no unexpected database writes on any GET route', function (?User $visitor) {
    $fixtures = getRouteFixtures(User::factory()->admin()->withTwoFactor()->create());

    $writes = [];
    DB::listen(function (QueryExecuted $query) use (&$writes, &$current) {
        if (isWrite($query->sql) && ! isAllowedWrite($query->sql)) {
            $writes[] = "{$current}: {$query->sql}";
        }
    });

    $swept = 0;
    foreach (getRoutesToSweep() as $route) {
        $parameters = [];
        foreach ($route->parameterNames() as $name) {
            expect(array_key_exists($name, $fixtures))
                ->toBeTrue("Route [{$route->uri()}] needs a fixture for {{$name}}");
            $parameters[$name] = $fixtures[$name];
        }

        $current = 'GET /'.ltrim($route->uri(), '/');
        $request = $visitor ? $this->actingAs($visitor) : $this;
        // Past password.confirm, so the 2FA settings routes run their real code.
        $request->withSession(['auth.password_confirmed_at' => time()])
            ->get(url(strtr($route->uri(), collect($parameters)->mapWithKeys(
                fn ($value, $name) => ["{{$name}}" => $value]
            )->all())));
        $swept++;
    }

    expect($swept)->toBeGreaterThan(20)
        ->and($writes)->toBe([]);
})->with('visitors');
