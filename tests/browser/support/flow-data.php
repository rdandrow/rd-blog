<?php

/**
 * Data for flows.check.ts, in the local dev database.
 *
 *   php tests/browser/support/flow-data.php slug          # a live post's slug
 *   php tests/browser/support/flow-data.php post-id       # the post the flows created
 *   php tests/browser/support/flow-data.php new-member    # a verified member with no 2FA yet
 *   php tests/browser/support/flow-data.php otp <secret>  # the current TOTP code
 *   php tests/browser/support/flow-data.php cleanup       # delete what the flows made
 *
 * Only runs when APP_ENV is local. Everything the flows create is named "Browser flow",
 * which is how cleanup finds it.
 */

use App\Models\BlogPost;
use App\Models\Comment;
use App\Models\User;
use App\Services\BlogImageService;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Str;
use PragmaRX\Google2FA\Google2FA;

require __DIR__.'/../../../vendor/autoload.php';
$app = require __DIR__.'/../../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (! app()->environment('local')) {
    fwrite(STDERR, "Refusing to run: APP_ENV must be local.\n");
    exit(1);
}

const FLOW_EMAIL = 'browser-flow-new@rd-blog.test';

switch ($argv[1] ?? '') {
    case 'slug':
        echo BlogPost::published()->orderBy('id')->firstOrFail()->slug, PHP_EOL;
        break;

    case 'post-id':
        echo BlogPost::where('title', 'like', 'Browser flow%')->latest('id')->firstOrFail()->id, PHP_EOL;
        break;

    case 'new-member':
        User::where('email', FLOW_EMAIL)->first()?->delete();
        $password = Str::random(32);
        (new User)->forceFill([
            'name' => 'Browser flow',
            'email' => FLOW_EMAIL,
            'role' => 'member',
            'password' => $password,
            'email_verified_at' => now(),
        ])->save();
        echo json_encode(['email' => FLOW_EMAIL, 'password' => $password]), PHP_EOL;
        break;

    case 'otp':
        echo (new Google2FA)->getCurrentOtp($argv[2]), PHP_EOL;
        break;

    case 'cleanup':
        User::where('email', FLOW_EMAIL)->first()?->delete();
        Comment::where('content', 'like', 'Browser flow%')->delete();
        foreach (BlogPost::where('title', 'like', 'Browser flow%')->get() as $post) {
            app(BlogImageService::class)->delete($post->featured_image);
            $post->delete();
        }
        break;

    default:
        fwrite(STDERR, "Use slug, post-id, new-member, otp <secret>, or cleanup.\n");
        exit(1);
}
