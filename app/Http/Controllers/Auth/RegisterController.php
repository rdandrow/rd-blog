<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Laravel\Fortify\Actions\ConfirmTwoFactorAuthentication;
use Laravel\Fortify\Actions\EnableTwoFactorAuthentication;
use Laravel\Fortify\Fortify;

/**
 * Mandatory 2FA setup for new users. Registration itself is handled by Fortify;
 * RegisterResponse, LoginResponse, and EnsureTwoFactorEnabled send users here
 * until they confirm 2FA.
 */
class RegisterController extends Controller
{
    /**
     * Session flash keys set by a successful confirmation, read on the next page load.
     */
    private const JUST_CONFIRMED = 'two_factor_just_confirmed';

    private const CONTINUE_URL = 'two_factor_continue_url';

    /**
     * Show the 2FA setup page. Read-only: a GET can be triggered cross-site.
     *
     * - begin:    no usable secret yet; the page offers a button that POSTs to start().
     * - scan:     a pending secret; the QR code and key are shown unchanged on every
     *             visit, so a refresh doesn't invalidate a half-scanned code.
     * - recovery: only on the load right after confirmation, to show the recovery
     *             codes once. Settings shows them again behind a password check.
     *
     * Inertia keeps each page's props in browser history, where Back would show them
     * without asking the server. So the steps with a secret encrypt their history
     * entries, and the visit after the recovery step clears the key.
     */
    public function showTwoFactorSetup(Request $request): Response|RedirectResponse
    {
        $user = $request->user();

        if ($user->hasEnabledTwoFactorAuthentication()) {
            if ($request->session()->get(self::JUST_CONFIRMED)) {
                Inertia::encryptHistory();
                $response = Inertia::render('auth/SetupTwoFactor', [
                    'step' => 'recovery',
                    'recoveryCodes' => $user->recoveryCodes(),
                    'continueUrl' => $request->session()->get(self::CONTINUE_URL, $this->homeFor($user)),
                ]);

                // Set after rendering, so it applies to the next page, not this one.
                Inertia::clearHistory();

                return $response;
            }

            return redirect()->intended($this->homeFor($user));
        }

        if (! $this->hasUsablePendingSecret($user)) {
            return Inertia::render('auth/SetupTwoFactor', ['step' => 'begin']);
        }

        Inertia::encryptHistory();

        return Inertia::render('auth/SetupTwoFactor', [
            'step' => 'scan',
            'qrCode' => $user->twoFactorQrCodeSvg(),
            'secretKey' => Fortify::currentEncrypter()->decrypt($user->two_factor_secret),
        ]);
    }

    /**
     * Create the pending secret and recovery codes, then show them on the setup page.
     *
     * Never replaces a usable pending secret, so a second tab can't invalidate a QR
     * code the user already scanned, and never touches a confirmed user's secret.
     */
    public function startTwoFactorSetup(Request $request, EnableTwoFactorAuthentication $enable): RedirectResponse
    {
        $user = $request->user();

        if ($user->hasEnabledTwoFactorAuthentication()) {
            return redirect()->intended($this->homeFor($user));
        }

        if (! $this->hasUsablePendingSecret($user)) {
            $enable($user, force: true);

            // A stale confirmation must not carry over to a secret the user hasn't scanned.
            $user->forceFill(['two_factor_confirmed_at' => null])->save();
        }

        return redirect()->route('register.setup-two-factor');
    }

    /**
     * Confirm the pending 2FA secret with a code from the user's authenticator app,
     * then show the recovery codes once before continuing where the user was going.
     *
     * Validation errors use Fortify's `confirmTwoFactorAuthentication` error bag.
     */
    public function confirmTwoFactorAuthentication(Request $request, ConfirmTwoFactorAuthentication $confirm): RedirectResponse
    {
        $user = $request->user();

        if ($user->hasEnabledTwoFactorAuthentication()) {
            return redirect()->intended($this->homeFor($user));
        }

        if (empty($user->two_factor_secret)) {
            return redirect()->route('register.setup-two-factor');
        }

        $confirm($user, $request->input('code'));

        return redirect()->route('register.setup-two-factor')
            ->with(self::JUST_CONFIRMED, true)
            ->with(self::CONTINUE_URL, $request->session()->pull('url.intended', $this->homeFor($user)));
    }

    /**
     * A pending secret is usable when both it and the recovery codes decrypt.
     * Rows written outside Fortify (missing codes, plain-text seed data) are not.
     */
    private function hasUsablePendingSecret(User $user): bool
    {
        if (empty($user->two_factor_secret) || empty($user->two_factor_recovery_codes)) {
            return false;
        }

        try {
            Fortify::currentEncrypter()->decrypt($user->two_factor_secret);
            Fortify::currentEncrypter()->decrypt($user->two_factor_recovery_codes);
        } catch (DecryptException) {
            return false;
        }

        return true;
    }

    private function homeFor(User $user): string
    {
        return $user->isAdmin() ? route('dashboard') : route('home');
    }
}
