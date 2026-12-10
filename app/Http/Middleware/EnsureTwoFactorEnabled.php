<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class EnsureTwoFactorEnabled
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = Auth::user();

        // Skip if user is not authenticated
        if (! $user) {
            return $next($request);
        }

        // The settings page where 2FA is turned on. Nothing else needs an exception: the
        // login, registration, and setup routes don't use this middleware.
        if ($request->is('settings/two-factor')) {
            return $next($request);
        }

        // If user is authenticated but doesn't have 2FA enabled
        if (! $user->hasEnabledTwoFactorAuthentication()) {
            // Redirect to 2FA setup route
            return redirect()->route('register.setup-two-factor');
        }

        return $next($request);
    }
}
