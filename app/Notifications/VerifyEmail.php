<?php

namespace App\Notifications;

use Illuminate\Auth\Notifications\VerifyEmail as BaseVerifyEmail;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Facades\Log;

/**
 * Laravel's verification email, queued like UserInvitation, so a mail outage can't
 * fail a registration or an email change that was already saved.
 *
 * The link is made when the email is sent, not when it's queued. Never store it here:
 * the worker sends to the user's address at that moment, so a stored link could reach
 * a different address than the one it verifies. It also means the host is APP_URL.
 */
class VerifyEmail extends BaseVerifyEmail implements ShouldQueue
{
    use Queueable;

    /** @var int */
    public $tries = 3;

    /** @var array<int> */
    public $backoff = [60, 300]; // 1min, 5min

    public function __construct(private int $userId) {}

    /**
     * Handle a job failure.
     */
    public function failed(\Throwable $exception): void
    {
        Log::error('Verification email failed', [
            'user_id' => $this->userId,
            'exception_class' => $exception::class,
            'exception' => $exception->getMessage(),
        ]);
    }
}
