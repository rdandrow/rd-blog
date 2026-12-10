<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail as BaseVerifyEmail;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;

/**
 * Laravel's verification email, queued like UserInvitation, so a mail outage can't
 * fail a registration or an email change that was already saved.
 */
class VerifyEmail extends BaseVerifyEmail implements ShouldQueue
{
    use Queueable;

    /** @var int */
    public $tries = 3;

    /** @var array<int> */
    public $backoff = [60, 300, 900]; // 1min, 5min, 15min

    /**
     * Built during the request, so the link uses the host the user is on.
     */
    public string $url;

    public function __construct(User $user)
    {
        $this->url = $this->verificationUrl($user);
    }

    public function toMail($notifiable): MailMessage
    {
        return $this->buildMailMessage($this->url);
    }
}
