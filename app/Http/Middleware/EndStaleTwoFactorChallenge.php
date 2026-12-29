<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Ends a login that is waiting for its two-factor code once the account's password has
 * changed. Fortify's code step looks the user up by the session's `login.id` alone, so
 * without this the password that started the login keeps working after it is replaced.
 *
 * It must run before the `two-factor` throttle (see the priority in bootstrap/app.php):
 * a login that has ended mustn't use up the account's attempts.
 */
class EndStaleTwoFactorChallenge
{
    /** The session key holding the password's fingerprint from when the login started. */
    public const SESSION_KEY = 'login.password_hash';

    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $session = $request->session();

        if (! $session->has('login.id')) {
            return $next($request);
        }

        $user = User::find($session->get('login.id'));

        if ($user && hash_equals(self::fingerprint($user), (string) $session->get(self::SESSION_KEY))) {
            return $next($request);
        }

        $session->forget(['login.id', 'login.remember', self::SESSION_KEY]);

        return redirect()->route('login');
    }

    /**
     * A value that changes with the user's password, and is safe to keep in a session.
     */
    public static function fingerprint(User $user): string
    {
        return hash_hmac('sha256', $user->getAuthPassword(), (string) config('app.key'));
    }
}
