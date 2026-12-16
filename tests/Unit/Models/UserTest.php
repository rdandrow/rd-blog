<?php

use App\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Tests\TestCase;

uses(TestCase::class);

describe('role helper methods', function () {
    beforeEach(function () {
        // Create users in-memory for role tests
        $this->masterAdmin = new User(['role' => 'master_admin']);
        $this->admin = new User(['role' => 'admin']);
        $this->member = new User(['role' => 'member']);
    });

    it('identifies master admin role correctly', function () {
        // Act & Assert: Check if user is master admin
        expect($this->masterAdmin->isMasterAdmin())->toBeTrue();
    });

    it('identifies that admin is not master admin', function () {
        // Act & Assert: Regular admin should not be master admin
        expect($this->admin->isMasterAdmin())->toBeFalse();
    });

    it('identifies that member is not master admin', function () {
        // Act & Assert: Member should not be master admin
        expect($this->member->isMasterAdmin())->toBeFalse();
    });

    it('identifies admin role includes master admin', function () {
        // Act & Assert: Master admin should return true for isAdmin()
        expect($this->masterAdmin->isAdmin())->toBeTrue();
    });

    it('identifies admin role correctly', function () {
        // Act & Assert: Admin should return true for isAdmin()
        expect($this->admin->isAdmin())->toBeTrue();
    });

    it('identifies that member is not admin', function () {
        // Act & Assert: Member should not be admin
        expect($this->member->isAdmin())->toBeFalse();
    });

    it('identifies regular admin role correctly', function () {
        // Act & Assert: Admin should return true for isRegularAdmin()
        expect($this->admin->isRegularAdmin())->toBeTrue();
    });

    it('identifies that master admin is not regular admin', function () {
        // Act & Assert: Master admin should not be regular admin
        expect($this->masterAdmin->isRegularAdmin())->toBeFalse();
    });

    it('identifies member role correctly', function () {
        // Act & Assert: Member should return true for isMember()
        expect($this->member->isMember())->toBeTrue();
    });

    it('identifies that admin is not member', function () {
        // Act & Assert: Admin should not be member
        expect($this->admin->isMember())->toBeFalse();
    });

    it('identifies that master admin is not member', function () {
        // Act & Assert: Master admin should not be member
        expect($this->masterAdmin->isMember())->toBeFalse();
    });
})->group('models', 'user', 'unit');

describe('homeUrl', function () {
    it('sends each role to its home page', function (string $role, string $home) {
        expect((new User(['role' => $role]))->homeUrl())->toBe(route($home));
    })->with([
        'master admin' => ['master_admin', 'dashboard'],
        'admin' => ['admin', 'dashboard'],
        'member' => ['member', 'home'],
    ]);
});

describe('relationship methods', function () {
    it('has following relationship', function () {
        // Arrange: Create a user in-memory
        $user = new User;

        // Act: Get the following relationship
        $relationship = $user->following();

        // Assert: Should return a BelongsToMany relationship
        expect($relationship)->toBeInstanceOf(BelongsToMany::class);
    });

    it('has followers relationship', function () {
        // Arrange: Create a user in-memory
        $user = new User;

        // Act: Get the followers relationship
        $relationship = $user->followers();

        // Assert: Should return a BelongsToMany relationship
        expect($relationship)->toBeInstanceOf(BelongsToMany::class);
    });

    it('has blog posts relationship', function () {
        // Arrange: Create a user in-memory
        $user = new User;

        // Act: Get the blog posts relationship
        $relationship = $user->blogPosts();

        // Assert: Should return a HasMany relationship
        expect($relationship)->toBeInstanceOf(HasMany::class);
    });

    it('following relationship uses correct pivot table and columns', function () {
        // Arrange: Create a user in-memory
        $user = new User;

        // Act: Get the following relationship
        $relationship = $user->following();

        // Assert: Should use correct pivot table and keys
        expect($relationship->getTable())->toBe('user_follows')
            ->and($relationship->getForeignPivotKeyName())->toBe('follower_id')
            ->and($relationship->getRelatedPivotKeyName())->toBe('following_id');
    });

    it('followers relationship uses correct pivot table and columns', function () {
        // Arrange: Create a user in-memory
        $user = new User;

        // Act: Get the followers relationship
        $relationship = $user->followers();

        // Assert: Should use correct pivot table and keys
        expect($relationship->getTable())->toBe('user_follows')
            ->and($relationship->getForeignPivotKeyName())->toBe('following_id')
            ->and($relationship->getRelatedPivotKeyName())->toBe('follower_id');
    });
})->group('models', 'user', 'relationships', 'unit');

describe('role combinations', function () {
    it('correctly differentiates all three roles', function () {
        // Arrange: Create users with each role in-memory
        $masterAdmin = new User(['role' => 'master_admin']);
        $admin = new User(['role' => 'admin']);
        $member = new User(['role' => 'member']);

        // Assert: Master admin checks
        expect($masterAdmin->isMasterAdmin())->toBeTrue();
        expect($masterAdmin->isAdmin())->toBeTrue();
        expect($masterAdmin->isRegularAdmin())->toBeFalse();
        expect($masterAdmin->isMember())->toBeFalse();

        // Assert: Admin checks
        expect($admin->isMasterAdmin())->toBeFalse();
        expect($admin->isAdmin())->toBeTrue();
        expect($admin->isRegularAdmin())->toBeTrue();
        expect($admin->isMember())->toBeFalse();

        // Assert: Member checks
        expect($member->isMasterAdmin())->toBeFalse();
        expect($member->isAdmin())->toBeFalse();
        expect($member->isRegularAdmin())->toBeFalse();
        expect($member->isMember())->toBeTrue();
    });
})->group('models', 'user', 'unit');

describe('factory defaults', function () {
    beforeEach(function () {
        // Use database for factory tests
        $this->artisan('migrate:fresh');
    });

    it('creates users with remember_token as null by default', function () {
        // Arrange & Act: Create a user using the factory
        $user = User::factory()->create();

        // Assert: remember_token should be null (not set until user uses "Remember Me")
        expect($user->remember_token)->toBeNull();

        // Cleanup
        $user->delete();
    });

    it('creates users without two-factor authentication by default', function () {
        // Arrange & Act: Create a user using the factory
        $user = User::factory()->create();

        // Assert: 2FA fields should be null (not set until user enables 2FA)
        expect($user->two_factor_secret)->toBeNull()
            ->and($user->two_factor_recovery_codes)->toBeNull()
            ->and($user->two_factor_confirmed_at)->toBeNull()
            ->and($user->hasEnabledTwoFactorAuthentication())->toBeFalse();

        // Cleanup
        $user->delete();
    });

    it('creates users with email verified by default', function () {
        // Arrange & Act: Create a user using the factory
        $user = User::factory()->create();

        // Assert: email_verified_at should be set (common test scenario)
        expect($user->email_verified_at)->not->toBeNull();

        // Cleanup
        $user->delete();
    });

    it('can create users with two-factor authentication when explicitly requested', function () {
        // Arrange & Act: Create a user with 2FA enabled
        $user = User::factory()->withTwoFactor()->create();

        // Assert: 2FA fields should be set
        expect($user->two_factor_secret)->not->toBeNull()
            ->and($user->two_factor_recovery_codes)->not->toBeNull()
            ->and($user->two_factor_confirmed_at)->not->toBeNull()
            ->and($user->hasEnabledTwoFactorAuthentication())->toBeTrue();

        // Cleanup
        $user->delete();
    });
})->group('models', 'user', 'factory', 'unit');

describe('invitation expiry', function () {
    beforeEach(function () {
        $this->travelTo('2026-12-15 12:00:00');
    });

    it('is not expired when no invitation was ever sent', function () {
        $user = new User;

        expect($user->hasInvitationExpired())->toBeFalse();
    });

    it('is still valid one minute before the limit', function () {
        $user = new User;
        $user->invitation_sent_at = now()
            ->subHours(User::INVITATION_EXPIRY_HOURS)
            ->addMinute();

        expect($user->hasInvitationExpired())->toBeFalse();
    });

    it('expires exactly at the limit', function () {
        $user = new User;
        $user->invitation_sent_at = now()->subHours(User::INVITATION_EXPIRY_HOURS);

        expect($user->hasInvitationExpired())->toBeTrue();
    });

    it('stays expired after the limit', function () {
        $user = new User;
        $user->invitation_sent_at = now()->subHours(User::INVITATION_EXPIRY_HOURS + 1);

        expect($user->hasInvitationExpired())->toBeTrue();
    });
})->group('models', 'user', 'unit');
