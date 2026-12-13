<?php

namespace App\Models;

use App\Notifications\VerifyEmail;
use App\Services\DashboardMetricsService;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Fortify\TwoFactorAuthenticatable;

class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, TwoFactorAuthenticatable;

    public const INVITATION_EXPIRY_HOURS = 48;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'role',
        'website',
        'bio',
        'invitation_token',
        'invitation_sent_at',
        'invitation_accepted_at',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'invitation_token',
        'two_factor_secret',
        'two_factor_recovery_codes',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast. Static analysis reads the casts from the
     * exact shape below, so keep the two the same.
     *
     * @return array{
     *     email_verified_at: 'datetime',
     *     password: 'hashed',
     *     two_factor_confirmed_at: 'datetime',
     *     invitation_sent_at: 'datetime',
     *     invitation_accepted_at: 'datetime',
     *     last_active_at: 'datetime',
     * }
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
            'invitation_sent_at' => 'datetime',
            'invitation_accepted_at' => 'datetime',
            'last_active_at' => 'datetime',
        ];
    }

    /**
     * The blog and dashboard caches both hold author names, and deleting a user
     * removes their posts by a database cascade that fires no BlogPost events. So a
     * rename or a delete clears both, as a BlogPost save or delete does. Other saves
     * (TrackLastActiveAt's, every few minutes per active user) leave them alone.
     */
    protected static function booted(): void
    {
        static::updated(function (User $user) {
            if ($user->wasChanged('name')) {
                self::invalidateAuthorCaches();
            }
        });

        static::deleted(fn () => self::invalidateAuthorCaches());
    }

    private static function invalidateAuthorCaches(): void
    {
        BlogPost::invalidateBlogCache();
        app(DashboardMetricsService::class)->invalidateDashboardCache();
    }

    /**
     * Email a link that verifies this user's current address.
     */
    public function sendEmailVerificationNotification(): void
    {
        $this->notify(new VerifyEmail($this->id));
    }

    /**
     * Get the blog posts for the user.
     *
     * @return HasMany<BlogPost, $this>
     */
    public function blogPosts(): HasMany
    {
        return $this->hasMany(BlogPost::class);
    }

    /**
     * Users that this user is following.
     *
     * @return BelongsToMany<User, $this>
     */
    public function following(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'user_follows', 'follower_id', 'following_id')
            ->withTimestamps();
    }

    /**
     * Users that are following this user.
     *
     * @return BelongsToMany<User, $this>
     */
    public function followers(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'user_follows', 'following_id', 'follower_id')
            ->withTimestamps();
    }

    /**
     * Check if the user is a master admin.
     */
    public function isMasterAdmin(): bool
    {
        return $this->role === 'master_admin';
    }

    /**
     * Check if the user is an admin (including master admin).
     */
    public function isAdmin(): bool
    {
        return in_array($this->role, ['master_admin', 'admin']);
    }

    /**
     * Check if the user is a regular admin (not master admin).
     */
    public function isRegularAdmin(): bool
    {
        return $this->role === 'admin';
    }

    /**
     * Where the user lands after login or registration: admins on the dashboard,
     * members on the public home page.
     */
    public function homeUrl(): string
    {
        return $this->isAdmin() ? route('dashboard') : route('home');
    }

    /**
     * Check if the user is a member.
     */
    public function isMember(): bool
    {
        return $this->role === 'member';
    }

    /**
     * Check if the user's invitation has expired.
     * Invitations expire after INVITATION_EXPIRY_HOURS (>= that many hours old).
     */
    public function hasInvitationExpired(): bool
    {
        if (! $this->invitation_sent_at) {
            return false;
        }

        return $this->invitation_sent_at->diffInHours(now()) >= self::INVITATION_EXPIRY_HOURS;
    }

    /**
     * Check if the user has a pending invitation.
     */
    public function hasPendingInvitation(): bool
    {
        return $this->invitation_token !== null
            && $this->invitation_accepted_at === null
            && ! $this->hasInvitationExpired();
    }
}

