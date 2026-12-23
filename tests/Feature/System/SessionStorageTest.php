<?php

use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Session;
use Inertia\Testing\AssertableInertia as Assert;

it('stores sessions as JSON, and shows validation errors from one on the next page', function () {
    config(['session.driver' => 'database']);

    $this->from(route('login'))
        ->post(route('login.store'), ['email' => 'nobody@example.com', 'password' => 'wrong-password'])
        ->assertRedirect(route('login'));

    $row = DB::table('sessions')->sole();
    $stored = json_decode(base64_decode($row->payload), true);

    expect($stored)->toBeArray()
        ->and($stored['_old_input']['email'])->toBe('nobody@example.com')
        ->and($stored['errors']['default']['messages'])->toHaveKey('email');

    // A new request reads the session from the table, not from this one's memory.
    app()->forgetInstance('session');
    app()->forgetInstance('session.store');
    app()->forgetInstance(StartSession::class);
    Session::clearResolvedInstances();

    $this->withCookie(config('session.cookie'), $row->id)
        ->get(route('login'))
        ->assertInertia(fn (Assert $page) => $page->where('errors.email', trans('auth.failed')));
});
