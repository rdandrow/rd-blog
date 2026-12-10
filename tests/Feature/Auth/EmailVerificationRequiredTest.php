<?php

/**
 * Who needs a verified email, for what, and how they get one.
 */

use App\Models\BlogPostLike;
use App\Models\Comment;
use App\Models\User;
use App\Notifications\VerifyEmail;
use Illuminate\Notifications\ChannelManager;
use Illuminate\Notifications\SendQueuedNotifications;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\URL;

function unverifiedUser(string $role = 'member'): User
{
    return User::factory()->withTwoFactor()->unverified()->create(['role' => $role]);
}

function verificationLink(User $user): string
{
    return URL::temporarySignedRoute('verification.verify', now()->addHour(), [
        'id' => $user->id,
        'hash' => sha1($user->email),
    ]);
}

/** Run the queued verification email the way a worker does, and return what it sent. */
function sentVerification(): array
{
    $job = unserialize(serialize(Queue::pushed(SendQueuedNotifications::class)->first()));
    $job->handle(app(ChannelManager::class));

    $message = app('mailer')->getSymfonyTransport()->messages()->last()->getOriginalMessage();
    preg_match('#http\S+/email/verify/\S+#', $message->getTextBody(), $link);

    return ['to' => $message->getTo()[0]->getAddress(), 'link' => rtrim($link[0], ')')];
}

describe('Taking part needs a verified email', function () {
    it('blocks commenting', function () {
        $post = createPublishedPost();

        $this->actingAs(unverifiedUser())
            ->post(route('comments.store', $post->slug), ['content' => 'Hello'])
            ->assertRedirect(route('verification.notice'));

        expect(Comment::count())->toBe(0);
    });

    it('blocks liking', function () {
        $post = createPublishedPost();

        $this->actingAs(unverifiedUser())
            ->post(route('blog.like.toggle', $post->slug))
            ->assertRedirect(route('verification.notice'));

        expect(BlogPostLike::count())->toBe(0);
    });

    it('blocks following', function () {
        $user = unverifiedUser();

        $this->actingAs($user)
            ->post(route('user.follow.toggle', createTestAdmin()->id))
            ->assertRedirect(route('verification.notice'));

        expect($user->following()->count())->toBe(0);
    });

    it('still lets you delete your own comment', function () {
        $user = unverifiedUser();
        $comment = Comment::factory()->create(['user_id' => $user->id]);

        $this->actingAs($user)
            ->from(route('blog'))
            ->delete(route('comments.destroy', $comment))
            ->assertRedirect(route('blog'));

        expect($comment->fresh())->toBeNull();
    });

    it('still lets you read', function () {
        $this->actingAs(unverifiedUser())
            ->get(route('blog.show', createPublishedPost()->slug))
            ->assertOk();
    });

    it('blocks admin pages for every admin role', function (string $role) {
        $this->actingAs(unverifiedUser($role))
            ->get(route('dashboard'))
            ->assertRedirect(route('verification.notice'));
    })->with(['admin', 'master_admin']);
})->group('auth', 'email-verification', 'authorization');

describe('Verifying', function () {
    it('emails a link on registration', function () {
        Notification::fake();

        $this->post(route('register.store'), [
            'name' => 'New Member',
            'email' => 'new@example.com',
            'password' => 'Str0ng!Passw0rd-long',
            'password_confirmation' => 'Str0ng!Passw0rd-long',
        ])->assertSessionHasNoErrors();

        $user = User::firstWhere('email', 'new@example.com');
        expect($user->email_verified_at)->toBeNull();
        Notification::assertSentTo($user, VerifyEmail::class);
    });

    it('queues the email, so a mail outage cannot fail the request', function () {
        Queue::fake();
        $user = unverifiedUser();

        $this->actingAs($user)->post(route('verification.send'))->assertSessionHasNoErrors();

        Queue::assertPushed(
            SendQueuedNotifications::class,
            fn ($job) => $job->notification instanceof VerifyEmail && $job->tries === 3,
        );
    });

    it('emails a link that verifies the address, even if the queue was slow', function () {
        Queue::fake();
        $user = unverifiedUser();
        $user->sendEmailVerificationNotification();

        $this->travel(3)->hours();
        $this->actingAs($user)->get(sentVerification()['link']);

        expect($user->fresh()->hasVerifiedEmail())->toBeTrue();
    });

    it('never sends the link for one address to another', function () {
        Queue::fake();
        $user = unverifiedUser();
        $user->update(['email' => 'victim@example.com']);
        $user->sendEmailVerificationNotification();
        $user->update(['email' => 'attacker@example.com']);

        $sent = sentVerification();

        expect($sent['to'])->toBe('attacker@example.com')
            ->and($sent['link'])->toContain('/'.sha1('attacker@example.com').'?');
    });

    it('logs who missed out when the email cannot be sent', function () {
        Queue::fake();
        Log::spy();
        $user = unverifiedUser();
        $user->sendEmailVerificationNotification();

        Queue::pushed(SendQueuedNotifications::class)->first()->failed(new Exception('SMTP down'));

        Log::shouldHaveReceived('error')->once()
            ->withArgs(fn ($message, $context) => $context['user_id'] === $user->id && $context['exception'] === 'SMTP down');
    });

    it('returns you to the post you wanted to comment on', function () {
        $user = unverifiedUser();
        $slug = createPublishedPost()->slug;

        $this->actingAs($user)->get(route('blog.verify-email', $slug))
            ->assertRedirect(route('verification.notice'));
        $response = $this->get(verificationLink($user));

        $this->get($response->headers->get('Location'))->assertRedirect(route('blog.show', $slug));
    });

    it('never sends a member to an admin page they cannot open', function () {
        $user = unverifiedUser();

        $this->actingAs($user)->get(route('dashboard'))->assertForbidden();
        $this->actingAs($user)->get(route('admin.blog-posts.index'))->assertForbidden();
        $this->actingAs($user)->get(route('admin.users.admins'))->assertForbidden();

        $this->get(verificationLink($user))->assertRedirect('/?verified=1');
    });

    it('sends members somewhere they may go', function () {
        $user = unverifiedUser();

        $response = $this->actingAs($user)->get(verificationLink($user));

        expect($user->fresh()->hasVerifiedEmail())->toBeTrue();
        $this->get($response->headers->get('Location'))->assertOk();
    });

    it('returns you to the page you were stopped on', function () {
        $user = unverifiedUser('admin');

        $this->actingAs($user)->get(route('admin.blog-posts.index'));

        $this->get(verificationLink($user))->assertRedirect(route('admin.blog-posts.index'));
    });

    it('returns you to the post you tried to like', function () {
        $user = unverifiedUser();
        $postUrl = route('blog.show', createPublishedPost()->slug);

        $this->actingAs($user)->from($postUrl)->post($postUrl.'/like');

        $this->get(verificationLink($user))->assertRedirect($postUrl);
    });

    it('tells the page whether the email is verified', function () {
        $this->actingAs(unverifiedUser())->get(route('blog'))
            ->assertInertia(fn ($page) => $page->where('auth.user.email_verified_at', null));

        $user = User::factory()->withTwoFactor()->create();
        $this->actingAs($user)->get(route('blog'))
            ->assertInertia(fn ($page) => $page
                ->where('auth.user.email_verified_at', $user->email_verified_at->toISOString()));
    });
})->group('auth', 'email-verification');

describe('Admins from before verification was required', function () {
    function markAdminsVerified(): void
    {
        (require database_path('migrations/2026_12_10_000001_mark_existing_admins_verified.php'))->up();
    }

    it('keep their access', function (string $role) {
        $user = unverifiedUser($role);

        markAdminsVerified();

        $this->actingAs($user->fresh())->get(route('dashboard'))->assertOk();
    })->with(['admin', 'master_admin']);

    it('keep the date they verified on, and members stay unverified', function () {
        $verifiedAt = now()->subYear()->startOfSecond();
        $admin = User::factory()->admin()->create(['email_verified_at' => $verifiedAt]);
        $member = unverifiedUser();

        markAdminsVerified();

        expect($admin->fresh()->email_verified_at->equalTo($verifiedAt))->toBeTrue()
            ->and($member->fresh()->email_verified_at)->toBeNull();
    });
})->group('auth', 'email-verification', 'migration');
