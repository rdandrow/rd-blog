<?php

/**
 * Rate Limiting Test Suite
 *
 * Tests rate limiting functionality across different endpoints to prevent
 * abuse and ensure system stability.
 */

use App\Models\User;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\URL;
use Illuminate\Testing\TestResponse;

describe('Login Rate Limiting', function () {
    it('rate limits failed login attempts', function () {
        $user = createTestMember(['email' => 'test@example.com', 'password' => bcrypt('correct-password')]);

        // Attempt multiple failed logins (5 is the limit)
        for ($i = 0; $i < 5; $i++) {
            $response = $this->post(route('login'), [
                'email' => 'test@example.com',
                'password' => 'wrong-password',
            ]);
        }

        // Next attempt should be rate limited
        $response = $this->post(route('login'), [
            'email' => 'test@example.com',
            'password' => 'wrong-password',
        ]);

        expect($response)->toBeRateLimited();
    })->group('rate-limiting', 'login');

    it('lets the right password in after a few wrong ones', function () {
        $user = createTestMember([
            'email' => 'test@example.com',
            'password' => bcrypt('correct-password'),
            'two_factor_secret' => null,
            'two_factor_confirmed_at' => null,
        ]);

        // Make a few failed attempts (under the 5 attempt limit)
        for ($i = 0; $i < 3; $i++) {
            $this->post(route('login'), [
                'email' => 'test@example.com',
                'password' => 'wrong-password',
            ]);
        }

        $response = $this->post(route('login'), [
            'email' => 'test@example.com',
            'password' => 'correct-password',
        ]);

        $response->assertSessionHasNoErrors();
        $this->assertAuthenticatedAs($user);
    })->group('rate-limiting', 'login');

    it('counts accounts whose emails only differ by an accent apart', function () {
        createTestMember(['email' => 'jose@example.com']);
        createTestMember(['email' => 'josé@example.com']);
        $login = fn (string $email) => $this->post(route('login.store'), [
            'email' => $email,
            'password' => 'wrong-password',
        ]);

        foreach (range(1, 5) as $attempt) {
            $login('jose@example.com')->assertSessionHasErrors('email');
        }
        $login('jose@example.com')->assertTooManyRequests();

        $login('josé@example.com')->assertSessionHasErrors('email');
    })->group('rate-limiting', 'login');

    it('applies rate limits per email address', function () {
        $user1 = createTestMember(['email' => 'user1@example.com', 'password' => bcrypt('password')]);
        $user2 = createTestMember([
            'email' => 'user2@example.com',
            'password' => bcrypt('password'),
            'two_factor_secret' => null,
            'two_factor_confirmed_at' => null,
        ]);

        // Max out rate limit for user1 (5 failed attempts)
        for ($i = 0; $i < 5; $i++) {
            $this->post(route('login'), [
                'email' => 'user1@example.com',
                'password' => 'wrong-password',
            ]);
        }

        // user2 should still be able to attempt login (separate rate limit key)
        $response = $this->post(route('login'), [
            'email' => 'user2@example.com',
            'password' => 'password',
        ]);

        $response->assertSessionHasNoErrors();
        $this->assertAuthenticatedAs($user2);
    })->group('rate-limiting', 'login', 'isolation');

    it('starts the count again once someone is logged in', function (bool $twoFactor) {
        $user = createTestMember([
            'email' => 'test@example.com',
            'password' => bcrypt('correct-password'),
            ...($twoFactor ? [] : ['two_factor_secret' => null, 'two_factor_confirmed_at' => null]),
        ]);
        $login = fn (string $password) => $this->post(route('login.store'), [
            'email' => 'test@example.com',
            'password' => $password,
        ]);

        foreach (range(1, 4) as $attempt) {
            $login('wrong-password')->assertSessionHasErrors('email');
        }
        $login('correct-password')->assertSessionHasNoErrors();
        if ($twoFactor) {
            // The password alone isn't a login, so the count still stands.
            $login('wrong-password')->assertTooManyRequests();
            $this->post(route('two-factor.login.store'), ['recovery_code' => $user->recoveryCodes()[0]]);
        }
        $this->assertAuthenticatedAs($user);
        $this->post(route('logout'));

        foreach (range(1, 5) as $attempt) {
            $login('wrong-password')->assertSessionHasErrors('email');
        }
        $login('wrong-password')->assertTooManyRequests();
    })->with(['password only' => false, 'with two-factor' => true])->group('rate-limiting', 'login');

    it('lets someone with two-factor log out and in again more than five times a minute', function () {
        $user = createTestMember(['password' => bcrypt('correct-password')]);

        foreach (range(1, 6) as $attempt) {
            $this->post(route('login.store'), ['email' => $user->email, 'password' => 'correct-password'])
                ->assertRedirect(route('two-factor.login'));
            $this->post(route('two-factor.login.store'), ['recovery_code' => $user->fresh()->recoveryCodes()[0]])
                ->assertSessionHasNoErrors();
            $this->assertAuthenticatedAs($user);
            $this->post(route('logout'));
        }
    })->group('rate-limiting', 'login', 'two-factor');

    it('limits guesses at the code that finishes a login', function () {
        $user = createTestMember(['password' => bcrypt('correct-password')]);
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'correct-password']);
        $guess = fn () => $this->post(route('two-factor.login.store'), ['code' => '000000']);

        foreach (range(1, 5) as $attempt) {
            $guess()->assertSessionHasErrors('code');
        }
        $guess()->assertTooManyRequests();

        // A remember-me visit by the account's owner is a login without a code.
        event(new Login('web', $user, true));
        $guess()->assertTooManyRequests();
    })->group('rate-limiting', 'login', 'two-factor');

    it('keeps counting wrong codes after the right one', function () {
        $user = createTestMember(['password' => bcrypt('correct-password')]);
        $password = fn () => $this->post(route('login.store'), ['email' => $user->email, 'password' => 'correct-password']);
        $code = fn (array $code) => $this->post(route('two-factor.login.store'), $code);

        $password();
        foreach (range(1, 4) as $attempt) {
            $code(['code' => '000000'])->assertSessionHasErrors('code');
        }
        $code(['recovery_code' => $user->recoveryCodes()[0]]);
        $this->assertAuthenticatedAs($user);
        $this->post(route('logout'));

        $password();
        $code(['code' => '000000'])->assertSessionHasErrors('code');
        $code(['code' => '000000'])->assertTooManyRequests();
    })->group('rate-limiting', 'login', 'two-factor');

    it("lets the owner's code in while another address guesses at it", function () {
        $user = createTestMember(['password' => bcrypt('correct-password')]);
        $password = fn () => $this->post(route('login.store'), ['email' => $user->email, 'password' => 'correct-password']);

        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.66']);
        $password();
        foreach (range(1, 5) as $attempt) {
            $this->post(route('two-factor.login.store'), ['code' => '000000'])->assertSessionHasErrors('code');
        }
        $this->post(route('two-factor.login.store'), ['code' => '000000'])->assertTooManyRequests();

        $this->flushSession();
        Auth::forgetGuards();
        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.7']);
        $password()->assertRedirect(route('two-factor.login'));
        $this->post(route('two-factor.login.store'), ['recovery_code' => $user->recoveryCodes()[0]])
            ->assertSessionHasNoErrors();
        $this->assertAuthenticatedAs($user);
    })->group('rate-limiting', 'login', 'two-factor');

    it('counts two accounts at one address apart', function () {
        $attacked = createTestMember(['password' => bcrypt('correct-password')]);
        $neighbour = createTestMember(['password' => bcrypt('correct-password')]);
        $password = fn (User $user) => $this->post(route('login.store'), ['email' => $user->email, 'password' => 'correct-password']);

        $password($attacked);
        foreach (range(1, 5) as $attempt) {
            $this->post(route('two-factor.login.store'), ['code' => '000000'])->assertSessionHasErrors('code');
        }
        $this->post(route('two-factor.login.store'), ['code' => '000000'])->assertTooManyRequests();

        // Same address: an office or a household behind one router.
        $this->flushSession();
        Auth::forgetGuards();
        $password($neighbour);
        $this->post(route('two-factor.login.store'), ['recovery_code' => $neighbour->recoveryCodes()[0]]);
        $this->assertAuthenticatedAs($neighbour);
    })->group('rate-limiting', 'login', 'two-factor', 'isolation');

    it('counts two accounts apart when their ID and address run together the same', function () {
        // 9001 at 13.0.0.1 and 90011 at 3.0.0.1 are both "900113.0.0.1" with nothing between.
        $attacked = createTestMember(['id' => 9001, 'password' => bcrypt('correct-password')]);
        $other = createTestMember(['id' => 90011, 'password' => bcrypt('correct-password')]);
        $password = fn (User $user) => $this->post(route('login.store'), ['email' => $user->email, 'password' => 'correct-password']);

        $this->withServerVariables(['REMOTE_ADDR' => '13.0.0.1']);
        $password($attacked);
        foreach (range(1, 5) as $attempt) {
            $this->post(route('two-factor.login.store'), ['code' => '000000'])->assertSessionHasErrors('code');
        }

        $this->flushSession();
        Auth::forgetGuards();
        $this->withServerVariables(['REMOTE_ADDR' => '3.0.0.1']);
        $password($other);
        $this->post(route('two-factor.login.store'), ['code' => '000000'])->assertSessionHasErrors('code');
    })->group('rate-limiting', 'login', 'two-factor', 'isolation');

    it('counts the IPv6 addresses of one network as one address', function () {
        $user = createTestMember(['password' => bcrypt('correct-password')]);
        $password = fn () => $this->post(route('login.store'), ['email' => $user->email, 'password' => 'correct-password']);
        $guessFrom = function (string $address) {
            $this->withServerVariables(['REMOTE_ADDR' => $address]);

            return $this->post(route('two-factor.login.store'), ['code' => '000000']);
        };

        // One connection is usually given a whole /64, so it can change address at will.
        $this->withServerVariables(['REMOTE_ADDR' => '2001:db8:1:2::1']);
        $password();
        foreach (range(1, 5) as $host) {
            $guessFrom("2001:db8:1:2::{$host}")->assertSessionHasErrors('code');
        }
        $guessFrom('2001:db8:1:2:aaaa:bbbb:cccc:dddd')->assertTooManyRequests();

        // Another network isn't refused, and neither is the owner there.
        $guessFrom('2001:db8:1:3::1')->assertSessionHasErrors('code');
        $this->flushSession();
        Auth::forgetGuards();
        $this->withServerVariables(['REMOTE_ADDR' => '2001:db8:1:3::2']);
        $password();
        $this->post(route('two-factor.login.store'), ['recovery_code' => $user->recoveryCodes()[0]]);
        $this->assertAuthenticatedAs($user);
    })->group('rate-limiting', 'login', 'two-factor');

    it('counts IPv4 addresses written as IPv6 one by one', function (string $attacker, string $sameAddress, string $neighbour) {
        $user = createTestMember(['password' => bcrypt('correct-password')]);
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'correct-password']);
        $guessFrom = function (string $address) {
            $this->withServerVariables(['REMOTE_ADDR' => $address]);

            return $this->post(route('two-factor.login.store'), ['code' => '000000']);
        };

        foreach (range(1, 5) as $attempt) {
            $guessFrom($attacker)->assertSessionHasErrors('code');
        }
        $guessFrom($sameAddress)->assertTooManyRequests();
        $guessFrom($neighbour)->assertSessionHasErrors('code');
    })->with([
        'IPv4-mapped' => ['::ffff:10.0.0.66', '10.0.0.66', '::ffff:10.0.0.67'],
        'IPv4-mapped, in hex' => ['::FFFF:a00:42', '::ffff:10.0.0.66', '::ffff:a00:43'],
        'behind NAT64' => ['64:ff9b::10.0.0.66', '64:ff9b::a00:42', '64:ff9b::10.0.0.67'],
    ])->group('rate-limiting', 'login', 'two-factor');

    it("doesn't share one count between everyone with no login waiting", function () {
        $submitFrom = function (string $address) {
            $this->withServerVariables(['REMOTE_ADDR' => $address]);

            return $this->post(route('two-factor.login.store'), ['code' => '000000']);
        };

        foreach (['10.0.0.66', '10.0.0.67'] as $address) {
            foreach (range(1, 5) as $attempt) {
                $submitFrom($address)->assertRedirect(route('two-factor.login'));
            }
            $submitFrom($address)->assertTooManyRequests();
        }

        $submitFrom('10.0.0.7')->assertRedirect(route('two-factor.login'));
    })->group('rate-limiting', 'two-factor', 'isolation');

    it('limits guesses at one account from all addresses together', function () {
        $user = createTestMember(['password' => bcrypt('correct-password')]);
        $other = createTestMember(['password' => bcrypt('correct-password')]);
        $guessFrom = function (string $address, User $account) {
            $this->flushSession();
            Auth::forgetGuards();
            $this->withServerVariables(['REMOTE_ADDR' => $address]);
            $this->post(route('login.store'), ['email' => $account->email, 'password' => 'correct-password']);

            return fn () => $this->post(route('two-factor.login.store'), ['code' => '000000']);
        };

        $guess = $guessFrom('10.0.0.66', $user);
        foreach (range(1, 5) as $attempt) {
            $guess()->assertSessionHasErrors('code');
        }
        // Refused for the address, so these don't count for the account.
        foreach (range(1, 3) as $attempt) {
            $guess()->assertTooManyRequests();
        }

        $guess = $guessFrom('10.0.0.67', $user);
        foreach (range(1, 5) as $attempt) {
            $guess()->assertSessionHasErrors('code');
        }

        $guessFrom('10.0.0.68', $user)()->assertTooManyRequests();
        $guessFrom('10.0.0.68', $other)()->assertSessionHasErrors('code');
    })->group('rate-limiting', 'login', 'two-factor', 'isolation');

    it('takes an accepted code back from the count for the account too', function () {
        $user = createTestMember(['password' => bcrypt('correct-password')]);

        // More logins than either limit, moving between two addresses.
        foreach (range(1, 11) as $attempt) {
            $this->withServerVariables(['REMOTE_ADDR' => $attempt % 2 ? '10.0.0.7' : '10.0.0.8']);
            $this->post(route('login.store'), ['email' => $user->email, 'password' => 'correct-password'])
                ->assertRedirect(route('two-factor.login'));
            $this->post(route('two-factor.login.store'), ['recovery_code' => $user->fresh()->recoveryCodes()[0]])
                ->assertSessionHasNoErrors();
            $this->assertAuthenticatedAs($user);
            $this->post(route('logout'));
        }
    })->group('rate-limiting', 'login', 'two-factor');

    it('keeps counting wrong passwords after a remember-me visit', function () {
        $user = createTestMember([
            'password' => bcrypt('correct-password'),
            'two_factor_secret' => null,
            'two_factor_confirmed_at' => null,
        ]);
        $login = fn (string $password) => $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => $password,
            'remember' => true,
        ]);
        $becomeGuest = function () {
            $this->flushSession();
            Auth::forgetGuards();
            $this->defaultCookies = [];
        };

        $cookie = Auth::guard('web')->getRecallerName();
        $remembered = $login('correct-password')->getCookie($cookie)->getValue();
        $becomeGuest();
        foreach (range(1, 5) as $attempt) {
            $login('wrong-password')->assertSessionHasErrors('email');
        }

        $this->withCookie($cookie, $remembered)->get('/');
        $this->assertAuthenticatedAs($user);
        $becomeGuest();
        $login('wrong-password')->assertTooManyRequests();
    })->group('rate-limiting', 'login');

    it('starts the count again for a login over a cookie from before a password change', function () {
        $user = createTestMember([
            'password' => bcrypt('old-password'),
            'two_factor_secret' => null,
            'two_factor_confirmed_at' => null,
        ]);
        $login = fn (string $password) => $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => $password,
            'remember' => true,
        ]);

        $cookie = Auth::guard('web')->getRecallerName();
        $stale = $login('old-password')->getCookie($cookie)->getValue();
        $user->fresh()->update(['password' => bcrypt('new-password')]);
        $this->flushSession();
        Auth::forgetGuards();

        $this->withCookie($cookie, $stale);
        foreach (range(1, 4) as $attempt) {
            $login('old-password')->assertSessionHasErrors('email');
            Auth::forgetGuards();
        }
        $login('new-password')->assertSessionHasNoErrors();
        $this->assertAuthenticatedAs($user);
        $this->post(route('logout'));
        Auth::forgetGuards();

        $login('new-password')->assertSessionHasNoErrors();
        $this->assertAuthenticatedAs($user);
    })->group('rate-limiting', 'login');
});

describe('Per-user Rate Limits', function () {
    /** Send one request that counts against the named limit. */
    function hitRateLimit(string $name): TestResponse
    {
        return match ($name) {
            'comments, likes, and follows' => test()->post(route('blog.like.toggle', 'no-such-post')),
            'saving posts' => test()->post(route('admin.blog-posts.store')),
            'uploading images' => test()->post(route('admin.blog-posts.upload-image')),
            'creating users' => test()->post(route('admin.users.store')),
            'changing the password' => test()->put(route('user-password.update')),
            'updating the profile' => test()->patch(route('profile.update')),
        };
    }

    it('counts each kind of action separately', function (string $name, int $limit) {
        $this->actingAs(createTestMasterAdmin());

        foreach (range(1, $limit) as $attempt) {
            expect(hitRateLimit($name)->status())->not->toBe(429);
        }
        hitRateLimit($name)->assertTooManyRequests();

        $others = array_diff([
            'comments, likes, and follows',
            'saving posts',
            'uploading images',
            'creating users',
            'changing the password',
            'updating the profile',
        ], [$name]);

        foreach ($others as $other) {
            expect(hitRateLimit($other)->status())->not->toBe(429, "{$name} used up the limit for {$other}");
        }
    })->with([
        ['comments, likes, and follows', 10],
        ['saving posts', 10],
        ['uploading images', 20],
        ['creating users', 20],
        ['changing the password', 6],
        ['updating the profile', 10],
    ])->group('rate-limiting', 'isolation');

    it('counts comments, likes, and follows together', function () {
        $this->actingAs(createTestMember());
        $post = createPublishedPost();

        foreach (range(1, 4) as $attempt) {
            $this->post(route('blog.like.toggle', $post->slug))->assertRedirect();
            $this->post(route('user.follow.toggle', $post->user_id))->assertRedirect();
        }
        $this->post(route('comments.store', $post->slug), ['content' => 'One'])->assertRedirect();
        $this->post(route('comments.store', $post->slug), ['content' => 'Two'])->assertRedirect();

        $this->post(route('blog.like.toggle', $post->slug))->assertTooManyRequests();
        $this->post(route('user.follow.toggle', $post->user_id))->assertTooManyRequests();
        $this->post(route('comments.store', $post->slug), ['content' => 'Three'])->assertTooManyRequests();
    })->group('rate-limiting', 'likes', 'follows', 'comments');

    it('limits guesses at the password that deletes an account, apart from changing it', function () {
        $user = createTestMember();
        $delete = fn () => $this->actingAs($user)->delete(route('profile.destroy'), ['password' => 'wrong-password']);

        foreach (range(1, 6) as $attempt) {
            $delete()->assertSessionHasErrors('password');
        }
        $delete()->assertTooManyRequests();

        $this->actingAs($user)->put(route('user-password.update'), [])->assertSessionHasErrors('current_password');
    })->group('rate-limiting', 'isolation');

    it('gives every numeric limit its own prefix', function () {
        // `throttle:10,1` keys on the user alone, so two routes written that way share a count.
        // Packages' routes count too: Fortify adds one of its own.
        $unprefixed = collect(Route::getRoutes()->getRoutes())
            ->filter(fn ($route) => collect($route->gatherMiddleware())
                ->contains(fn ($middleware) => is_string($middleware) && preg_match('/^throttle:\d+(,\d+)?$/', $middleware)))
            ->map(fn ($route) => $route->uri());

        expect($unprefixed)->toBeEmpty();
    })->group('rate-limiting', 'isolation');
});

describe('Registration Rate Limiting', function () {
    it('rate limits registration attempts from same IP', function () {
        $register = fn () => $this->post(route('register.store'), []);

        foreach (range(1, 10) as $attempt) {
            $register()->assertSessionHasErrors('email');
        }
        $register()->assertTooManyRequests();

        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.2']);
        $register()->assertSessionHasErrors('email');
    })->group('rate-limiting', 'registration');

    it('counts resent verification emails apart from opening the link', function () {
        Notification::fake();
        $user = User::factory()->unverified()->create();
        $this->actingAs($user);

        foreach (range(1, 6) as $attempt) {
            $this->post(route('verification.send'))->assertRedirect();
        }
        $this->post(route('verification.send'))->assertTooManyRequests();

        $this->get(URL::temporarySignedRoute('verification.verify', now()->addHour(), [
            'id' => $user->id,
            'hash' => sha1($user->email),
        ]))->assertRedirect();
        expect($user->fresh()->hasVerifiedEmail())->toBeTrue();

        $this->actingAs(User::factory()->unverified()->create());
        $this->post(route('verification.send'))->assertRedirect();
    })->group('rate-limiting', 'email-verification');
});

describe('Password Reset Rate Limiting', function () {
    it('emails at most one reset link a minute', function () {
        Notification::fake();
        $user = createTestMember();
        $request = fn () => $this->post(route('password.email'), ['email' => $user->email]);

        $request()->assertSessionHasNoErrors();
        $request()->assertSessionHasErrors('email');
        Notification::assertSentToTimes($user, ResetPassword::class, 1);

        $this->travel(61)->seconds();
        $request()->assertSessionHasNoErrors();
        Notification::assertSentToTimes($user, ResetPassword::class, 2);
    })->group('rate-limiting', 'password-reset');

    it('limits one visitor asking for links or trying tokens, whatever the email', function (string $route, string $other) {
        $send = fn (string $route) => $this->post(route($route), [
            'email' => fake()->unique()->safeEmail(),
            'token' => 'wrong-token',
            'password' => 'New-Passw0rd!',
            'password_confirmation' => 'New-Passw0rd!',
        ]);

        foreach (range(1, 6) as $attempt) {
            $send($route)->assertSessionHasErrors('email');
        }
        $send($route)->assertTooManyRequests();
        $send($other)->assertSessionHasErrors('email');

        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.2']);
        $send($route)->assertSessionHasErrors('email');

        $this->withServerVariables(['REMOTE_ADDR' => '127.0.0.1']);
        $send($route)->assertTooManyRequests();
        $this->travel(61)->seconds();
        $send($route)->assertSessionHasErrors('email');
    })->with([
        'asking for links' => ['password.email', 'password.update'],
        'trying tokens' => ['password.update', 'password.email'],
    ])->group('rate-limiting', 'password-reset', 'isolation');
});

describe('Two-factor Confirmation Rate Limiting', function () {
    it('limits guesses at the code that turns two-factor on', function () {
        $this->actingAs(createTestMember(['two_factor_confirmed_at' => null]))
            ->withSession(['auth.password_confirmed_at' => time()]);
        $confirm = fn () => $this->post(route('two-factor.confirm'), ['code' => '000000']);

        foreach (range(1, 6) as $attempt) {
            expect($confirm()->status())->not->toBe(429);
        }
        $confirm()->assertTooManyRequests();

        // The app's own route checks the same secret, so it shares the count.
        $this->post('/two-factor-challenge/confirm', ['code' => '000000'])->assertTooManyRequests();

        $this->travel(61)->seconds();
        expect($confirm()->status())->not->toBe(429);
    })->group('rate-limiting', 'two-factor');
});

describe('Comment Deletion Rate Limiting', function () {
    it('allows reasonable comment deletion rate', function () {
        $user = createTestMember();
        $post = createPublishedPost();

        // Create multiple comments
        $comments = [];
        for ($i = 0; $i < 5; $i++) {
            $comments[] = createComment($post, $user, ['content' => "Comment $i"]);
        }

        // Delete them all
        foreach ($comments as $comment) {
            $this->actingAs($user)->delete(route('comments.destroy', $comment))->assertRedirect();
        }

        expect($post->comments()->count())->toBe(0);
    })->group('rate-limiting', 'comments');
});
