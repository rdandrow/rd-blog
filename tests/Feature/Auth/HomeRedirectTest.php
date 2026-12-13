<?php

/**
 * Role-based home redirect after login and registration.
 *
 * Admins (master and regular) land on the admin dashboard; members land on the
 * public home page. Both honour an intended URL.
 */

use App\Http\Responses\LoginResponse;
use App\Http\Responses\RegisterResponse;
use Illuminate\Http\Request;

function homeRedirectRequest($user): Request
{
    $request = Request::create('/');
    $request->setUserResolver(fn () => $user);
    $request->setLaravelSession(app('session.store'));

    return $request;
}

dataset('roles and homes', [
    'master admin' => ['master_admin', 'dashboard'],
    'admin' => ['admin', 'dashboard'],
    'member' => ['member', 'home'],
]);

function userWithRole(string $role)
{
    return match ($role) {
        'master_admin' => createTestMasterAdmin(),
        'admin' => createTestAdmin(),
        'member' => createTestMember(),
    };
}

it('sends a user home by role after login', function (string $role, string $home) {
    $response = (new LoginResponse)->toResponse(homeRedirectRequest(userWithRole($role)));

    expect($response->getTargetUrl())->toBe(route($home));
})->with('roles and homes')->group('auth', 'login');

it('honours the intended URL after login', function (string $role) {
    session()->put('url.intended', url('/blog'));

    $response = (new LoginResponse)->toResponse(homeRedirectRequest(userWithRole($role)));

    expect($response->getTargetUrl())->toBe(url('/blog'));
})->with(['master_admin', 'admin', 'member'])->group('auth', 'login');

it('sends a user home by role after registration', function (string $role, string $home) {
    $response = (new RegisterResponse)->toResponse(homeRedirectRequest(userWithRole($role)));

    expect($response->getTargetUrl())->toBe(route($home));
})->with('roles and homes')->group('auth', 'registration');

it('honours the intended URL after registration', function (string $role) {
    session()->put('url.intended', url('/blog'));

    $response = (new RegisterResponse)->toResponse(homeRedirectRequest(userWithRole($role)));

    expect($response->getTargetUrl())->toBe(url('/blog'));
})->with(['master_admin', 'admin', 'member'])->group('auth', 'registration');
