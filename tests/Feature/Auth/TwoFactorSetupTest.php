<?php

use App\Models\User;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use PragmaRX\Google2FA\Google2FA;

/**
 * The mandatory 2FA setup flow for new users:
 * GET  /register/setup-two-factor     (register.setup-two-factor)        read-only page
 * POST /register/setup-two-factor     (register.setup-two-factor.start)  creates the secret
 * POST /two-factor-challenge/confirm                                      confirms it
 *
 * The page is a GET, so a cross-site request can trigger it: it must never write.
 * Above all it must never change the secret of a user who already confirmed 2FA,
 * which locks them out (Fortify still treats 2FA as enabled, but their
 * authenticator app no longer matches).
 *
 * Recovery codes are shown once, on the page load right after confirmation.
 */
function userWithConfirmedTwoFactor(array $attributes = []): User
{
    return User::factory()->create([
        'two_factor_secret' => encrypt((new Google2FA)->generateSecretKey()),
        'two_factor_recovery_codes' => encrypt(json_encode(['code-one', 'code-two'])),
        'two_factor_confirmed_at' => now(),
        ...$attributes,
    ]);
}

function userWithPendingTwoFactor(array $attributes = []): User
{
    return User::factory()->create([
        'two_factor_secret' => encrypt((new Google2FA)->generateSecretKey()),
        'two_factor_recovery_codes' => encrypt(json_encode(['code-one', 'code-two'])),
        'two_factor_confirmed_at' => null,
        ...$attributes,
    ]);
}

function twoFactorColumns(User $user): array
{
    return $user->fresh()->only('two_factor_secret', 'two_factor_recovery_codes', 'two_factor_confirmed_at');
}

describe('2FA setup page', function () {
    it('redirects guests to login', function () {
        $this->get(route('register.setup-two-factor'))->assertRedirect(route('login'));
    });

    it('does not change the secret of a member who already confirmed 2FA', function () {
        $user = userWithConfirmedTwoFactor(['role' => 'member']);
        $before = twoFactorColumns($user);

        $response = $this->actingAs($user)->get(route('register.setup-two-factor'));

        $response->assertRedirect(route('home'));
        expect(twoFactorColumns($user))->toEqual($before);
    });

    it('sends an admin who already confirmed 2FA to the dashboard without changing the secret', function () {
        $user = userWithConfirmedTwoFactor(['role' => 'admin']);
        $before = twoFactorColumns($user);

        $response = $this->actingAs($user)->get(route('register.setup-two-factor'));

        $response->assertRedirect(route('dashboard'));
        expect(twoFactorColumns($user))->toEqual($before);
    });

    it('sends a master admin who already confirmed 2FA to the dashboard', function () {
        $user = userWithConfirmedTwoFactor(['role' => 'master_admin']);

        $this->actingAs($user)->get(route('register.setup-two-factor'))->assertRedirect(route('dashboard'));
    });

    it('shows a begin step without creating a secret for a user without 2FA', function () {
        $user = User::factory()->withoutTwoFactor()->create();
        $before = twoFactorColumns($user);

        $response = $this->actingAs($user)->get(route('register.setup-two-factor'));

        $response->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('auth/SetupTwoFactor')
            ->where('step', 'begin')
            ->missing('qrCode')
            ->missing('secretKey')
            ->missing('recoveryCodes')
        );
        expect(twoFactorColumns($user))->toEqual($before);
    });

    it('shows a begin step without writing when only a stale confirmation is stored', function () {
        $user = User::factory()->withoutTwoFactor()->create(['two_factor_confirmed_at' => now()->subDay()]);
        $before = twoFactorColumns($user);

        $response = $this->actingAs($user)->get(route('register.setup-two-factor'));

        $response->assertOk()->assertInertia(fn (Assert $page) => $page->where('step', 'begin'));
        expect(twoFactorColumns($user))->toEqual($before);
    });

    it('shows a begin step without writing when the stored secret cannot be decrypted', function () {
        $user = User::factory()->create([
            'two_factor_secret' => 'plain-text-seed-value',
            'two_factor_recovery_codes' => 'plain-text-seed-value',
            'two_factor_confirmed_at' => null,
        ]);
        $before = twoFactorColumns($user);

        $response = $this->actingAs($user)->get(route('register.setup-two-factor'));

        $response->assertOk()->assertInertia(fn (Assert $page) => $page->where('step', 'begin'));
        expect(twoFactorColumns($user))->toEqual($before);
    });

    it('shows a begin step when only one of the stored values cannot be decrypted', function (string $column) {
        $user = userWithPendingTwoFactor([$column => 'plain-text-seed-value']);

        $response = $this->actingAs($user)->get(route('register.setup-two-factor'));

        $response->assertOk()->assertInertia(fn (Assert $page) => $page->where('step', 'begin'));
    })->with(['two_factor_secret', 'two_factor_recovery_codes']);

    it('shows a begin step when a pending secret has no recovery codes', function () {
        $user = userWithPendingTwoFactor(['two_factor_recovery_codes' => null]);

        $response = $this->actingAs($user)->get(route('register.setup-two-factor'));

        $response->assertOk()->assertInertia(fn (Assert $page) => $page->where('step', 'begin'));
    });

    it('shows the same pending secret on every visit, without the recovery codes', function () {
        $user = userWithPendingTwoFactor();
        $before = twoFactorColumns($user);

        $first = $this->actingAs($user)->get(route('register.setup-two-factor'));
        $second = $this->actingAs($user)->get(route('register.setup-two-factor'));

        foreach ([$first, $second] as $response) {
            $response->assertInertia(fn (Assert $page) => $page
                ->where('step', 'scan')
                ->where('secretKey', decrypt($before['two_factor_secret']))
                ->has('qrCode')
                ->missing('recoveryCodes')
            );
        }
        expect(twoFactorColumns($user))->toEqual($before);
    });
});

describe('starting 2FA setup', function () {
    it('redirects guests to login', function () {
        $this->post(route('register.setup-two-factor.start'))->assertRedirect(route('login'));
    });

    it('creates a secret and recovery codes, then returns to the setup page', function () {
        $user = User::factory()->withoutTwoFactor()->create();

        $response = $this->actingAs($user)->post(route('register.setup-two-factor.start'));

        $response->assertRedirect(route('register.setup-two-factor'));
        $user->refresh();
        expect(decrypt($user->two_factor_secret))->toBeString()
            ->and($user->recoveryCodes())->toHaveCount(8)
            ->and($user->two_factor_confirmed_at)->toBeNull();
    });

    it('clears a stale confirmation when it creates a secret', function () {
        $user = User::factory()->withoutTwoFactor()->create(['two_factor_confirmed_at' => now()->subDay()]);

        $this->actingAs($user)->post(route('register.setup-two-factor.start'));

        $user->refresh();
        expect($user->two_factor_secret)->not->toBeNull()
            ->and($user->two_factor_confirmed_at)->toBeNull()
            ->and($user->hasEnabledTwoFactorAuthentication())->toBeFalse();
    });

    it('replaces a pending secret that cannot be decrypted', function () {
        $user = User::factory()->create([
            'two_factor_secret' => 'plain-text-seed-value',
            'two_factor_recovery_codes' => 'plain-text-seed-value',
            'two_factor_confirmed_at' => null,
        ]);

        $this->actingAs($user)->post(route('register.setup-two-factor.start'));

        expect(decrypt($user->fresh()->two_factor_secret))->toBeString();
    });

    it('replaces a pending secret that has no recovery codes', function () {
        $user = userWithPendingTwoFactor(['two_factor_recovery_codes' => null]);

        $this->actingAs($user)->post(route('register.setup-two-factor.start'));

        expect($user->fresh()->recoveryCodes())->toHaveCount(8);
    });

    it('keeps a usable pending secret, so a second tab does not invalidate a scanned QR code', function () {
        $user = userWithPendingTwoFactor();
        $before = twoFactorColumns($user);

        $response = $this->actingAs($user)->post(route('register.setup-two-factor.start'));

        $response->assertRedirect(route('register.setup-two-factor'));
        expect(twoFactorColumns($user))->toEqual($before);
    });

    it('does not change the secret of a user who already confirmed 2FA', function () {
        $user = userWithConfirmedTwoFactor(['role' => 'member']);
        $before = twoFactorColumns($user);

        $response = $this->actingAs($user)->post(route('register.setup-two-factor.start'));

        $response->assertRedirect(route('home'));
        expect(twoFactorColumns($user))->toEqual($before);
    });

    it('rate limits setup attempts per user', function () {
        $user = User::factory()->withoutTwoFactor()->create();
        $other = User::factory()->withoutTwoFactor()->create();

        foreach (range(1, 6) as $attempt) {
            $this->actingAs($user)->post(route('register.setup-two-factor.start'));
        }

        $this->actingAs($user)->post(route('register.setup-two-factor.start'))->assertTooManyRequests();
        $this->actingAs($other)->post(route('register.setup-two-factor.start'))->assertRedirect();
    });

    it('counts setup starts separately from confirmation attempts', function () {
        // Unnamed `throttle:` middleware keys on the user alone, so routes share one
        // bucket unless each has its own prefix.
        $user = userWithPendingTwoFactor();

        foreach (range(1, 6) as $attempt) {
            $this->actingAs($user)->post(route('register.setup-two-factor.start'));
        }

        $this->actingAs($user)->post('/two-factor-challenge/confirm', ['code' => '000000'])
            ->assertSessionHasErrorsIn('confirmTwoFactorAuthentication', 'code');
    });
});

describe('2FA setup confirmation', function () {
    it('confirms 2FA with a valid code and shows the recovery codes once', function () {
        $user = userWithPendingTwoFactor(['role' => 'member']);
        $code = (new Google2FA)->getCurrentOtp(decrypt($user->two_factor_secret));

        $response = $this->actingAs($user)->post('/two-factor-challenge/confirm', ['code' => $code]);

        $response->assertRedirect(route('register.setup-two-factor'));
        expect($user->fresh()->two_factor_confirmed_at)->not->toBeNull();

        $this->actingAs($user)->get(route('register.setup-two-factor'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('auth/SetupTwoFactor')
                ->where('step', 'recovery')
                ->where('recoveryCodes', ['code-one', 'code-two'])
                ->where('continueUrl', route('home'))
                ->missing('secretKey')
                ->missing('qrCode')
            );

        // Once only: the next visit moves on.
        $this->actingAs($user)->get(route('register.setup-two-factor'))->assertRedirect(route('home'));
    });

    it('keeps the secret and recovery codes out of readable browser history', function () {
        // Inertia stores each page's props in history.state; Back would show them
        // again without asking the server. Encrypt those entries, and clear the key
        // on the visit after the recovery step so they can't be decrypted later.
        $user = userWithPendingTwoFactor();
        $code = (new Google2FA)->getCurrentOtp(decrypt($user->two_factor_secret));

        $scan = $this->actingAs($user)->get(route('register.setup-two-factor'));
        expect($scan->viewData('page')['encryptHistory'])->toBeTrue();

        $this->actingAs($user)->post('/two-factor-challenge/confirm', ['code' => $code]);
        $recovery = $this->actingAs($user)->get(route('register.setup-two-factor'));
        expect($recovery->viewData('page')['encryptHistory'])->toBeTrue()
            // Inertia sends clearHistory only when it's true.
            ->and($recovery->viewData('page'))->not->toHaveKey('clearHistory');

        $next = $this->actingAs($user)->get(route('profile.edit'));
        expect($next->viewData('page')['clearHistory'])->toBeTrue();
    });

    it('never records the secret or recovery codes to disk in local development', function () {
        // Inertia's DevTools save every page's props to disk when APP_ENV is local,
        // and hide only the prop names on their own list, which has none of ours.
        $path = sys_get_temp_dir().'/inertia-devtools-'.Str::ulid();
        config(['inertia.devtools.storage.path' => $path]);
        app()->detectEnvironment(fn () => 'local');

        try {
            $this->actingAs(userWithPendingTwoFactor())
                ->get(route('register.setup-two-factor'))
                ->assertInertia(fn (Assert $page) => $page->where('step', 'scan')->has('secretKey'));

            expect(File::isDirectory($path) ? File::allFiles($path) : [])->toBeEmpty();
        } finally {
            File::deleteDirectory($path);
        }
    });

    it('encrypts the recovery step even when it is the first page loaded', function () {
        // Above, the scan step already turned encryption on for the whole test.
        $user = userWithPendingTwoFactor(['two_factor_confirmed_at' => now()]);

        $recovery = $this->actingAs($user)->withSession(['two_factor_just_confirmed' => true])
            ->get(route('register.setup-two-factor'));

        expect($recovery->viewData('page'))
            ->props->step->toBe('recovery')
            ->encryptHistory->toBeTrue();
    });

    it('continues an admin to the dashboard after the recovery codes', function () {
        $user = userWithPendingTwoFactor(['role' => 'admin']);
        $code = (new Google2FA)->getCurrentOtp(decrypt($user->two_factor_secret));

        $this->actingAs($user)->post('/two-factor-challenge/confirm', ['code' => $code]);

        $this->actingAs($user)->get(route('register.setup-two-factor'))
            ->assertInertia(fn (Assert $page) => $page->where('continueUrl', route('dashboard')));
    });

    it('continues to the page the user originally asked for after the recovery codes', function () {
        $user = userWithPendingTwoFactor();
        $code = (new Google2FA)->getCurrentOtp(decrypt($user->two_factor_secret));

        $this->actingAs($user)
            ->withSession(['url.intended' => url('/settings/profile')])
            ->post('/two-factor-challenge/confirm', ['code' => $code]);

        $this->actingAs($user)->get(route('register.setup-two-factor'))
            ->assertInertia(fn (Assert $page) => $page->where('continueUrl', url('/settings/profile')));
    });

    it('rejects an invalid code and leaves 2FA unconfirmed', function () {
        $user = userWithPendingTwoFactor();

        $response = $this->actingAs($user)->post('/two-factor-challenge/confirm', ['code' => '000000']);

        $response->assertSessionHasErrorsIn('confirmTwoFactorAuthentication', 'code');
        expect($user->fresh()->two_factor_confirmed_at)->toBeNull();
    });

    it('does not re-confirm a user who already confirmed 2FA', function () {
        $user = userWithConfirmedTwoFactor(['role' => 'member', 'two_factor_confirmed_at' => now()->subWeek()]);
        $confirmedAt = $user->two_factor_confirmed_at;
        $validCode = (new Google2FA)->getCurrentOtp(decrypt($user->two_factor_secret));

        $response = $this->actingAs($user)->post('/two-factor-challenge/confirm', ['code' => $validCode]);

        $response->assertRedirect(route('home'));
        expect($user->fresh()->two_factor_confirmed_at->equalTo($confirmedAt))->toBeTrue();
    });

    it('rate limits confirmation attempts per user', function () {
        $user = userWithPendingTwoFactor();
        $other = userWithPendingTwoFactor();

        foreach (range(1, 6) as $attempt) {
            $this->actingAs($user)->post('/two-factor-challenge/confirm', ['code' => '000000']);
        }

        $this->actingAs($user)->post('/two-factor-challenge/confirm', ['code' => '000000'])->assertTooManyRequests();
        $this->actingAs($other)->post('/two-factor-challenge/confirm', ['code' => '000000'])->assertRedirect();
    });

    it('sends a user with no pending secret back to setup instead of erroring', function () {
        $user = User::factory()->withoutTwoFactor()->create();

        $response = $this->actingAs($user)->post('/two-factor-challenge/confirm', ['code' => '123456']);

        $response->assertRedirect(route('register.setup-two-factor'));
        expect($user->fresh()->two_factor_confirmed_at)->toBeNull();
    });
});
