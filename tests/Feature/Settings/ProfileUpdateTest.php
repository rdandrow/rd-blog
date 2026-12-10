<?php

/**
 * Profile Update Test Suite
 *
 * Tests user profile management including viewing and updating
 * profile information with validation.
 */

use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Support\Facades\Notification;

describe('Profile Display', function () {
    it('displays the profile edit page', function () {
        $user = User::factory()->withTwoFactor()->create();

        $response = authenticatedGet($user, route('profile.edit'));

        $response->assertOk();
    })->group('settings', 'profile', 'authenticated');
});

describe('Profile Update', function () {
    it('allows users to update their profile information', function () {
        $user = User::factory()->withTwoFactor()->create();

        $response = $this
            ->actingAs($user)
            ->patch(route('profile.update'), [
                'name' => 'Test User',
                'email' => 'test@example.com',
            ]);

        $response->assertSessionHasNoErrors()
            ->assertRedirect(route('profile.edit'));

        $user->refresh();

        expect($user->name)->toBe('Test User')
            ->and($user->email)->toBe('test@example.com')
            ->and($user->email_verified_at)->toBeNull();
    })->group('settings', 'profile', 'authenticated');

    it('emails a link to the new address when the email changes', function () {
        Notification::fake();
        $user = User::factory()->withTwoFactor()->create();

        $this->actingAs($user)
            ->patch(route('profile.update'), ['name' => $user->name, 'email' => 'new@example.com'])
            ->assertSessionHas('status', 'verification-link-sent');

        Notification::assertSentTo(
            $user,
            VerifyEmail::class,
            fn ($notification, $channels, $notifiable) => $notifiable->email === 'new@example.com',
        );
    })->group('settings', 'profile', 'email-verification');

    it('sends nothing when only other fields change', function () {
        Notification::fake();
        $user = User::factory()->withTwoFactor()->unverified()->create();

        $this->actingAs($user)
            ->patch(route('profile.update'), ['name' => 'New Name', 'email' => $user->email])
            ->assertSessionMissing('status');

        Notification::assertNothingSent();
    })->group('settings', 'profile', 'email-verification');

    it('lets you correct a mistyped email before verifying it', function () {
        $user = User::factory()->withTwoFactor()->unverified()->create(['email' => 'typo@exmaple.com']);

        $this->actingAs($user)->get(route('profile.edit'))->assertOk();
        $this->actingAs($user)
            ->patch(route('profile.update'), ['name' => $user->name, 'email' => 'right@example.com'])
            ->assertRedirect(route('profile.edit'));

        expect($user->refresh()->email)->toBe('right@example.com');
    })->group('settings', 'profile', 'email-verification');

    it('preserves email verification when email is unchanged', function () {
        $user = User::factory()->withTwoFactor()->create();

        $response = $this
            ->actingAs($user)
            ->patch(route('profile.update'), [
                'name' => 'Test User',
                'email' => $user->email,
            ]);

        $response->assertSessionHasNoErrors()
            ->assertRedirect(route('profile.edit'));

        expect($user->refresh()->email_verified_at)->not->toBeNull();
    })->group('settings', 'profile', 'validation');

    it('adds https:// to a website entered without a protocol', function () {
        $user = User::factory()->withTwoFactor()->create();

        $this->actingAs($user)
            ->patch(route('profile.update'), [
                'name' => $user->name,
                'email' => $user->email,
                'website' => 'example.com',
            ])
            ->assertSessionHasNoErrors();

        expect($user->refresh()->website)->toBe('https://example.com');
    })->group('settings', 'profile', 'validation');

    it('keeps a website that already has a protocol', function () {
        $user = User::factory()->withTwoFactor()->create();

        $this->actingAs($user)
            ->patch(route('profile.update'), [
                'name' => $user->name,
                'email' => $user->email,
                'website' => 'http://example.com/blog',
            ])
            ->assertSessionHasNoErrors();

        expect($user->refresh()->website)->toBe('http://example.com/blog');
    })->group('settings', 'profile', 'validation');

    it('rejects a website that is not a URL', function () {
        $user = User::factory()->withTwoFactor()->create(['website' => 'https://old.example']);

        $this->actingAs($user)
            ->patch(route('profile.update'), [
                'name' => $user->name,
                'email' => $user->email,
                'website' => 'not a url',
            ])
            ->assertSessionHasErrors('website');

        expect($user->refresh()->website)->toBe('https://old.example');
    })->group('settings', 'profile', 'validation');

    it('rejects a website that hides its real destination or is not a web page', function (string $website, string $message) {
        $user = User::factory()->withTwoFactor()->create(['website' => 'https://old.example']);

        $this->actingAs($user)
            ->patch(route('profile.update'), [
                'name' => $user->name,
                'email' => $user->email,
                'website' => $website,
            ])
            ->assertSessionHasErrors(['website' => $message]);

        expect($user->refresh()->website)->toBe('https://old.example');
    })->with([
        'user info without a protocol' => ['example.com@evil.com', 'The website address can\'t have an "@" before the site name.'],
        'user info' => ['https://example.com@evil.com', 'The website address can\'t have an "@" before the site name.'],
        'user name and password' => ['HTTPS://example.com:secret@evil.com/path', 'The website address can\'t have an "@" before the site name.'],
        'an email link' => ['mailto:me@example.com', 'The website address can\'t have an "@" before the site name.'],
        'ftp' => ['ftp://example.com', 'Enter a web address, such as https://example.com.'],
        'a script' => ['javascript:alert(1)', 'Enter a web address, such as https://example.com.'],
    ])->group('settings', 'profile', 'validation');

    it('accepts a website with an "@" after the site name, or a port', function (string $website, string $saved) {
        $user = User::factory()->withTwoFactor()->create();

        $this->actingAs($user)
            ->patch(route('profile.update'), [
                'name' => $user->name,
                'email' => $user->email,
                'website' => $website,
            ])
            ->assertSessionHasNoErrors();

        expect($user->refresh()->website)->toBe($saved);
    })->with([
        'a profile path' => ['medium.com/@me', 'https://medium.com/@me'],
        'a query' => ['https://example.com?contact=me@example.com', 'https://example.com?contact=me@example.com'],
        'a site name with accents' => ['münchen.de/stadt', 'https://münchen.de/stadt'],
        'an emoji site name' => ['https://i❤.ws', 'https://i❤.ws'],
        'a port' => ['example.com:8080', 'https://example.com:8080'],
    ])->group('settings', 'profile', 'validation');

    it('rejects a website that is not text', function () {
        $user = User::factory()->withTwoFactor()->create();

        $this->actingAs($user)
            ->patch(route('profile.update'), [
                'name' => $user->name,
                'email' => $user->email,
                'website' => ['example.com'],
            ])
            ->assertSessionHasErrors('website');
    })->group('settings', 'profile', 'validation');

    it('clears the website when the field is emptied', function () {
        $user = User::factory()->withTwoFactor()->create(['website' => 'https://old.example']);

        $this->actingAs($user)
            ->patch(route('profile.update'), [
                'name' => $user->name,
                'email' => $user->email,
                'website' => '',
            ])
            ->assertSessionHasNoErrors();

        expect($user->refresh()->website)->toBeNull();
    })->group('settings', 'profile', 'validation');
});

describe('Account Deletion', function () {
    it('allows users to delete their account with correct password', function () {
        $user = User::factory()->withTwoFactor()->create();

        $response = $this
            ->actingAs($user)
            ->delete(route('profile.destroy'), [
                'password' => 'password',
            ]);

        $response->assertSessionHasNoErrors()
            ->assertRedirect(route('home'));

        $this->assertGuest();
        expect($user->fresh())->toBeNull();
    })->group('settings', 'profile', 'deletion');

    it('allows deleting an account whose email was never verified', function () {
        $user = User::factory()->withTwoFactor()->unverified()->create();

        $this->actingAs($user)
            ->delete(route('profile.destroy'), ['password' => 'password'])
            ->assertRedirect('/');

        expect($user->fresh())->toBeNull();
    })->group('settings', 'profile', 'email-verification');

    it('requires correct password to delete account', function () {
        $user = User::factory()->withTwoFactor()->create();

        $response = $this
            ->actingAs($user)
            ->from(route('profile.edit'))
            ->delete(route('profile.destroy'), [
                'password' => 'wrong-password',
            ]);

        expect($response)->toHaveValidationError('password');
        $response->assertRedirect(route('profile.edit'));

        expect($user->fresh())->not->toBeNull();
    })->group('settings', 'profile', 'validation', 'deletion');
});
