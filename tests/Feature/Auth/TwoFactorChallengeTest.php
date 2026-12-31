<?php

/**
 * Two-Factor Authentication Challenge Test Suite
 *
 * Tests two-factor authentication challenge process including
 * code validation, recovery codes, and security enforcement.
 */

use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Fortify\Features;

describe('Two-Factor Challenge', function () {
    it('redirects to login when not authenticated', function () {
        $response = $this->get(route('two-factor.login'));

        expect($response)->toRedirectToLogin();
    })->group('auth', 'two-factor', 'guest');

    it('renders two factor challenge screen', function () {
        Features::twoFactorAuthentication([
            'confirm' => true,
            'confirmPassword' => true,
        ]);

        $user = User::factory()->create();

        $user->forceFill([
            'two_factor_secret' => encrypt('test-secret'),
            'two_factor_recovery_codes' => encrypt(json_encode(['code1', 'code2'])),
            'two_factor_confirmed_at' => now(),
        ])->save();

        $this->post(route('login'), [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $this->get(route('two-factor.login'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('auth/TwoFactorChallenge')
            );
    })->group('auth', 'two-factor', 'challenge');

    it("doesn't keep the password's hash in the session while it waits for a code", function () {
        $user = createTestMember(['password' => bcrypt('correct-password')]);

        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'correct-password']);

        // Sessions are stored unencrypted, and a password's hash can be guessed at offline.
        $this->assertNotEmpty(session('login.password_hash'));
        expect(json_encode(session()->all(), JSON_UNESCAPED_SLASHES))->not->toContain($user->fresh()->password);
    })->group('auth', 'two-factor', 'challenge');

    it("ends a half-finished login when the account's password changes", function () {
        $user = createTestMember(['password' => bcrypt('old-password-123')]);
        $code = $user->recoveryCodes()[0];

        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'old-password-123'])
            ->assertRedirect(route('two-factor.login'));
        $this->get(route('two-factor.login'))->assertOk();

        $user->fresh()->update(['password' => 'new-password-123']);

        $this->post(route('two-factor.login.store'), ['recovery_code' => $code])
            ->assertRedirect(route('login'))
            ->assertSessionMissing('login.id')
            ->assertSessionMissing('login.remember')
            ->assertSessionMissing('login.password_hash');
        $this->assertGuest();
        expect($user->fresh()->recoveryCodes())->toContain($code);
    })->group('auth', 'two-factor', 'challenge');

    it('shows the login page, not the code page, once the password has changed', function () {
        $user = createTestMember(['password' => bcrypt('old-password-123')]);
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'old-password-123']);

        $user->fresh()->update(['password' => 'new-password-123']);

        $this->get(route('two-factor.login'))->assertRedirect(route('login'));
    })->group('auth', 'two-factor', 'challenge');

    it("ends a half-finished login that doesn't say which password started it", function () {
        // A session from before the app kept that, or one that was tampered with.
        $user = createTestMember();

        $this->withSession(['login.id' => $user->id])
            ->post(route('two-factor.login.store'), ['recovery_code' => $user->recoveryCodes()[0]])
            ->assertRedirect(route('login'));
        $this->assertGuest();
    })->group('auth', 'two-factor', 'challenge');

    it('ends a half-finished login when the account is deleted', function () {
        $user = createTestMember(['password' => bcrypt('old-password-123')]);
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'old-password-123']);

        $user->delete();

        $this->post(route('two-factor.login.store'), ['code' => '000000'])
            ->assertRedirect(route('login'))
            ->assertSessionMissing('login.id');
    })->group('auth', 'two-factor', 'challenge');

    it("doesn't count a login from before a password change against the account", function () {
        $user = createTestMember(['password' => bcrypt('old-password-123')]);
        $guess = fn () => $this->post(route('two-factor.login.store'), ['code' => '000000']);

        // Nine of the ten guesses a minute the account allows, from two addresses.
        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.66']);
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'old-password-123']);
        foreach (range(1, 5) as $attempt) {
            $guess()->assertSessionHasErrors('code');
        }
        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.67']);
        foreach (range(1, 4) as $attempt) {
            $guess()->assertSessionHasErrors('code');
        }

        $user->fresh()->update(['password' => 'new-password-123']);
        $guess()->assertRedirect(route('login'));

        $this->flushSession();
        Auth::forgetGuards();
        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.7']);
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'new-password-123']);
        $this->post(route('two-factor.login.store'), ['recovery_code' => $user->recoveryCodes()[0]]);
        $this->assertAuthenticatedAs($user);
    })->group('auth', 'two-factor', 'challenge', 'rate-limiting');
});
