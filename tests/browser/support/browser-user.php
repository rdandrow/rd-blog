<?php

/**
 * Creates or refreshes the local browser-check user for one role, and prints JSON
 * credentials with a current TOTP code for the 2FA challenge.
 *
 *   php tests/browser/support/browser-user.php admin   # or master_admin, member
 *
 * Only runs when APP_ENV is local. The password is regenerated on every run, and the
 * TOTP code's replay-protection cache entry is cleared, so back-to-back runs within one
 * 30-second window still log in.
 */

use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Str;
use Laravel\Fortify\Fortify;
use Laravel\Fortify\RecoveryCode;
use PragmaRX\Google2FA\Google2FA;

require __DIR__.'/../../../vendor/autoload.php';
$app = require __DIR__.'/../../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (! app()->environment('local')) {
    fwrite(STDERR, "Refusing to run: APP_ENV must be local.\n");
    exit(1);
}

$role = $argv[1] ?? 'admin';
if (! in_array($role, ['master_admin', 'admin', 'member'], true)) {
    fwrite(STDERR, "Unknown role '{$role}'. Use master_admin, admin, or member.\n");
    exit(1);
}

$encrypter = Fortify::currentEncrypter();
$google2fa = new Google2FA;
$user = User::firstOrNew(['email' => "browser-check-{$role}@rd-blog.test"]);

$secret = null;
if ($user->two_factor_secret) {
    try {
        $secret = $encrypter->decrypt($user->two_factor_secret);
    } catch (Throwable) {
        $secret = null;
    }
}
$secret ??= $google2fa->generateSecretKey();

$password = Str::random(32);
$user->forceFill([
    'name' => 'Browser Check ('.str_replace('_', ' ', $role).')',
    'role' => $role,
    'password' => $password,
    'email_verified_at' => $user->email_verified_at ?? now(),
    'two_factor_secret' => $encrypter->encrypt($secret),
    'two_factor_recovery_codes' => $encrypter->encrypt(json_encode(
        collect(range(1, 8))->map(fn () => RecoveryCode::generate())->all()
    )),
    'two_factor_confirmed_at' => now(),
])->save();

$otp = $google2fa->getCurrentOtp($secret);
// Fortify refuses a code from a time step it has already accepted for this secret.
cache()->forget('fortify.2fa_timestep.'.hash_hmac('sha256', $secret, (string) config('app.key')));

echo json_encode(['email' => $user->email, 'password' => $password, 'otp' => $otp]), PHP_EOL;
