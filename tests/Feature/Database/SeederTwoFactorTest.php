<?php

/**
 * Seeded 2FA data must look like real data, and the login accounts the README
 * lists must never be handed a 2FA challenge nobody can pass.
 */

use App\Models\User;
use Database\Seeders\DashboardSeeder;
use Database\Seeders\DatabaseSeeder;
use Laravel\Fortify\Fortify;

// The accounts README.md lists under "Accounts after seeding".
const SEEDED_LOGIN_ACCOUNTS = [
    'ryan@example.com',
    'sarah@example.com',
    'mike@example.com',
    'emily@example.com',
    'james@example.com',
    'priya@example.com',
    'alex@example.com',
];

it('seeds 2FA secrets and recovery codes that Fortify can decrypt', function () {
    $this->seed(DatabaseSeeder::class);

    $enabled = User::whereNotNull('two_factor_confirmed_at')->get();

    expect($enabled)->not->toBeEmpty();

    foreach ($enabled as $user) {
        $secret = Fortify::currentEncrypter()->decrypt($user->two_factor_secret);
        $codes = json_decode(Fortify::currentEncrypter()->decrypt($user->two_factor_recovery_codes), true);

        expect($secret)->toMatch('/^[A-Z2-7]{16,}$/')
            ->and($codes)->toBeArray()->toHaveCount(8);
    }
})->group('seeders');

it('leaves every README login account without 2FA after a full seed', function () {
    $this->seed(DatabaseSeeder::class);

    $accounts = User::whereIn('email', SEEDED_LOGIN_ACCOUNTS)->get();

    expect($accounts)->toHaveCount(count(SEEDED_LOGIN_ACCOUNTS));
    $accounts->each(fn (User $user) => expect($user->two_factor_confirmed_at)->toBeNull()
        ->and($user->two_factor_secret)->toBeNull());
})->group('seeders');

it('never picks a login account for 2FA adoption, even when they are most of the users', function () {
    foreach (SEEDED_LOGIN_ACCOUNTS as $email) {
        User::factory()->admin()->create(['email' => $email]);
    }
    User::factory()->create(['role' => 'member']);

    $this->seed(DashboardSeeder::class);

    expect(User::whereIn('email', SEEDED_LOGIN_ACCOUNTS)->whereNotNull('two_factor_confirmed_at')->count())->toBe(0)
        ->and(User::whereNotNull('two_factor_confirmed_at')->count())->toBeGreaterThan(0);
})->group('seeders');
