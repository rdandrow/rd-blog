<?php

use App\Http\Middleware\EndStaleTwoFactorChallenge;
use App\Http\Middleware\EnsureTwoFactorEnabled;
use App\Http\Middleware\EnsureUserIsAdmin;
use App\Http\Middleware\EnsureUserIsMasterAdmin;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\TrackLastActiveAt;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Routing\Middleware\ThrottleRequests;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state']);

        $middleware->web(append: [
            HandleAppearance::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
            TrackLastActiveAt::class,
        ]);

        // A login that has ended mustn't count towards its account's two-factor limit.
        $middleware->prependToPriorityList(
            before: ThrottleRequests::class,
            prepend: EndStaleTwoFactorChallenge::class,
        );

        $middleware->alias([
            'ensure.2fa' => EnsureTwoFactorEnabled::class,
            'admin' => EnsureUserIsAdmin::class,
            'master.admin' => EnsureUserIsMasterAdmin::class,
        ]);
    })
    ->withSchedule(function (Schedule $schedule): void {
        // Cleanup expired invitations daily at 2am
        $schedule->command('invitations:cleanup --force')->dailyAt('02:00');

        // Warm dashboard metrics cache for admin scopes every 5 minutes.
        $schedule->command('dashboard:warm-metrics-cache')
            ->everyFiveMinutes()
            ->withoutOverlapping()
            ->when(fn (): bool => config('dashboard.warm.enabled', true));

        // Prune old blog post views daily, only when a retention window is configured.
        $schedule->command('dashboard:prune-views')
            ->dailyAt('03:00')
            ->withoutOverlapping()
            ->when(fn (): bool => (int) config('dashboard.views.retention_days') > 0);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
