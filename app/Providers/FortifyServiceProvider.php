<?php

namespace App\Providers;

use App\Actions\Fortify\CreateNewUser;
use App\Actions\Fortify\ResetUserPassword;
use App\Http\Middleware\EndStaleTwoFactorChallenge;
use Illuminate\Auth\Events\Login;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use Inertia\Inertia;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\RegisterResponse;
use Laravel\Fortify\Contracts\TwoFactorLoginResponse;
use Laravel\Fortify\Events\TwoFactorAuthenticationChallenged;
use Laravel\Fortify\Events\ValidTwoFactorAuthenticationCodeProvided;
use Laravel\Fortify\Features;
use Laravel\Fortify\Fortify;
use Laravel\Fortify\LoginRateLimiter;

class FortifyServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Register custom login response for role-based redirects
        $this->app->singleton(LoginResponse::class, \App\Http\Responses\LoginResponse::class);
        $this->app->singleton(TwoFactorLoginResponse::class, \App\Http\Responses\LoginResponse::class);

        // Register custom register response for role-based redirects
        $this->app->singleton(RegisterResponse::class, \App\Http\Responses\RegisterResponse::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureActions();
        $this->configureViews();
        $this->configureRateLimiting();
    }

    /**
     * Configure Fortify actions.
     */
    private function configureActions(): void
    {
        Fortify::resetUserPasswordsUsing(ResetUserPassword::class);
        Fortify::createUsersUsing(CreateNewUser::class);
    }

    /**
     * Configure Fortify views.
     */
    private function configureViews(): void
    {
        Fortify::loginView(fn (Request $request) => Inertia::render('auth/Login', [
            'canResetPassword' => Features::enabled(Features::resetPasswords()),
            'canRegister' => Features::enabled(Features::registration()),
            'status' => $request->session()->get('status'),
        ]));

        Fortify::resetPasswordView(fn (Request $request) => Inertia::render('auth/ResetPassword', [
            'email' => $request->email,
            'token' => $request->route('token'),
        ]));

        Fortify::requestPasswordResetLinkView(fn (Request $request) => Inertia::render('auth/ForgotPassword', [
            'status' => $request->session()->get('status'),
        ]));

        Fortify::verifyEmailView(fn (Request $request) => Inertia::render('auth/VerifyEmail', [
            'status' => $request->session()->get('status'),
        ]));

        Fortify::registerView(fn () => Inertia::render('auth/Register'));

        Fortify::twoFactorChallengeView(fn () => Inertia::render('auth/TwoFactorChallenge'));

        Fortify::confirmPasswordView(fn () => Inertia::render('auth/ConfirmPassword'));
    }

    /**
     * The keys the `two-factor` limiter counts a login's codes under.
     *
     * @return array{address: string, account: string}
     */
    private static function twoFactorKeys(Request $request, mixed $userId = null): array
    {
        $userId ??= $request->session()->get('login.id');

        return ['address' => $userId.'|'.self::network($request->ip()), 'account' => (string) $userId];
    }

    /**
     * What counts as one address: a connection is given at least a whole IPv6 /64, and can
     * use any address in it. An IPv4 address stays itself, however it is written: mapped
     * into IPv6 (::ffff:a.b.c.d), or translated by NAT64's well-known prefix (64:ff9b::/96).
     */
    private static function network(?string $ip): string
    {
        $packed = filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) ? inet_pton($ip) : false;

        return match (true) {
            $packed === false => (string) $ip,
            str_starts_with($packed, str_repeat("\0", 10)."\xff\xff") => inet_ntop(substr($packed, 12)),
            str_starts_with($packed, "\x00\x64\xff\x9b".str_repeat("\0", 8)) => inet_ntop($packed),
            default => inet_ntop(substr($packed, 0, 8).str_repeat("\0", 8)).'/64',
        };
    }

    /**
     * Configure rate limiting.
     */
    private function configureRateLimiting(): void
    {
        // Two counts, so that wrong codes from one address can't use up the owner's attempts
        // from another, and guessing from many addresses still has a limit.
        RateLimiter::for('two-factor', function (Request $request) {
            $keys = self::twoFactorKeys($request);

            // With no login waiting there's no account, and Fortify sends the request back.
            return $keys['account'] === ''
                ? Limit::perMinute(5)->by($keys['address'])
                : [Limit::perMinute(5)->by($keys['address']), Limit::perMinute(10)->by($keys['account'])];
        });

        RateLimiter::for('login', function (Request $request) {
            // Counts per account, not per spelling of its email (GHSA-j2hx-42rj-gx4f).
            return Limit::perMinute(5)->by(app(LoginRateLimiter::class)->throttleKeyFor($request));
        });

        // Logging in starts that count again. Fortify clears its own key for this, but the
        // throttle middleware counts under a hash of the limiter's name and that key.
        // Coming back on a remember-me cookie is a Login too, but proves no password. Only then
        // is the user already set; viaRemember() alone is also true for a cookie that was refused.
        Event::listen(function (Login $event) {
            $guard = Auth::guard($event->guard);

            if (! ($guard->viaRemember() && $guard->hasUser())) {
                RateLimiter::clear(md5('login'.'user:'.$event->user->getAuthIdentifier().'|'.request()->ip()));
            }
        });

        // An accepted code or recovery code doesn't count as a guess. Take back only that one,
        // from both counts: the wrong ones may be someone else's.
        Event::listen(function (ValidTwoFactorAuthenticationCodeProvided $event) {
            foreach (self::twoFactorKeys(request(), $event->user->getAuthIdentifier()) as $key) {
                RateLimiter::decrement(md5('two-factor'.$key));
            }
        });

        // Remember which password started a login that's waiting for its code, so that
        // changing the password ends it (EndStaleTwoFactorChallenge).
        Event::listen(function (TwoFactorAuthenticationChallenged $event) {
            session()->put(
                EndStaleTwoFactorChallenge::SESSION_KEY,
                EndStaleTwoFactorChallenge::fingerprint($event->user),
            );
        });

        // Per route, so resending the email can't block the link inside it.
        RateLimiter::for('verification', function (Request $request) {
            return Limit::perMinute(6)->by($request->user()?->id.'|'.$request->route()?->getName());
        });

        // Each registration emails an address the visitor typed.
        RateLimiter::for('register', function (Request $request) {
            return Limit::perMinute(10)->by($request->ip());
        });

        // Fortify has no setting for these routes' middleware, so add it once the routes are
        // loaded. A numeric limit counts per user, or per IP address for a guest.
        $this->app->booted(function () {
            $middleware = [
                'register.store' => 'throttle:register',
                'password.email' => 'throttle:6,1,password-email',
                'password.update' => 'throttle:6,1,password-reset',
                // Shared with /two-factor-challenge/confirm, which checks the same secret.
                'two-factor.confirm' => 'throttle:6,1,two-factor-confirm',
                'two-factor.login' => EndStaleTwoFactorChallenge::class,
                'two-factor.login.store' => EndStaleTwoFactorChallenge::class,
            ];

            foreach (Route::getRoutes()->getRoutes() as $route) {
                if (isset($middleware[$route->getName()])) {
                    $route->middleware($middleware[$route->getName()]);
                }
            }
        });
    }
}
