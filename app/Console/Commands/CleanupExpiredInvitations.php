<?php

namespace App\Console\Commands;

use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class CleanupExpiredInvitations extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'invitations:cleanup
                          {--dry-run : Display what would be cleaned up without making changes}
                          {--force : Force cleanup without confirmation prompt}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Clean up expired invitations that have not been accepted (48+ hours old)';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $dryRun = $this->option('dry-run');

        $now = now();

        // Find users with expired invitations (48+ hours old, not accepted)
        $expiredUsersQuery = User::whereNotNull('invitation_token')
            ->whereNull('invitation_accepted_at')
            ->whereNotNull('invitation_sent_at')
            ->where('invitation_sent_at', '<=', $now->copy()->subHours(User::INVITATION_EXPIRY_HOURS));

        $count = $expiredUsersQuery->count();

        if ($count === 0) {
            $this->info('No expired invitations found.');

            return self::SUCCESS;
        }

        if ($dryRun) {
            $this->warn("DRY RUN: Would clean up {$count} expired invitations:");
            $expiredUsersQuery->chunkById(500, function ($users) use ($now) {
                foreach ($users as $user) {
                    $expiredHours = $this->hoursSinceExpiry($user->invitation_sent_at, $now);
                    $this->line("  - {$user->email} ({$user->role}) - Expired {$expiredHours}h ago");
                }
            });

            return self::SUCCESS;
        }

        // Confirm cleanup (skip if --force is used)
        if (! $this->option('force') && ! $this->confirm("Found {$count} expired invitations. Proceed with cleanup?", true)) {
            $this->info('Cleanup cancelled.');

            return self::SUCCESS;
        }

        // Clean up expired invitations
        $cleaned = 0;
        $expiredUsersQuery->chunkById(500, function ($users) use (&$cleaned, $now) {
            foreach ($users as $user) {
                // Capture original timestamp before clearing
                $originalSentAt = $user->invitation_sent_at;

                $user->update([
                    'invitation_token' => null,
                    'invitation_sent_at' => null,
                ]);
                $cleaned++;

                Log::info('Expired invitation cleaned up', [
                    'user_id' => $user->id,
                    'user_email' => $user->email,
                    'user_role' => $user->role,
                    'invitation_sent_at' => $originalSentAt?->toISOString(),
                    'expired_hours_ago' => $originalSentAt ? $this->hoursSinceExpiry($originalSentAt, $now) : null,
                ]);
            }
        });

        $this->info("Successfully cleaned up {$cleaned} expired invitations.");

        return self::SUCCESS;
    }

    /**
     * Whole hours since an invitation sent at the given time stopped working.
     */
    private function hoursSinceExpiry(CarbonInterface $sentAt, CarbonInterface $now): int
    {
        return (int) floor($sentAt->copy()->addHours(User::INVITATION_EXPIRY_HOURS)->diffInHours($now));
    }
}
