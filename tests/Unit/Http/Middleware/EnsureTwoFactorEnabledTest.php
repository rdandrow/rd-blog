<?php

use App\Http\Middleware\EnsureTwoFactorEnabled;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;
use Tests\TestCase;

uses(TestCase::class);

describe('EnsureTwoFactorEnabled Middleware', function () {
    beforeEach(function () {
        $this->middleware = new EnsureTwoFactorEnabled;
        $this->next = fn ($req) => new Response('success');
    });

    it('allows authenticated users with 2FA enabled to pass through', function () {
        $user = User::factory()->make([
            'role' => 'member',
            'two_factor_secret' => 'secret',
            'two_factor_confirmed_at' => now(),
        ]);

        $request = Request::create('/dashboard', 'GET');
        $request->setUserResolver(fn () => $user);
        Auth::shouldReceive('user')->andReturn($user);

        $response = $this->middleware->handle($request, $this->next);

        expect($response->getContent())->toBe('success');
    })->group('middleware', 'two-factor', 'authentication');

    it('redirects authenticated users without 2FA to setup route', function () {
        $user = User::factory()->make([
            'role' => 'member',
            'two_factor_secret' => null,
            'two_factor_confirmed_at' => null,
        ]);

        $request = Request::create('/dashboard', 'GET');
        $request->setUserResolver(fn () => $user);
        Auth::shouldReceive('user')->andReturn($user);

        $response = $this->middleware->handle($request, $this->next);

        expect($response->isRedirect())->toBeTrue()
            ->and($response->headers->get('Location'))->toContain('setup-two-factor');
    })->group('middleware', 'two-factor', 'authentication');

    it('allows unauthenticated requests to pass through', function () {
        $request = Request::create('/dashboard', 'GET');
        $request->setUserResolver(fn () => null);
        Auth::shouldReceive('user')->andReturn(null);

        $response = $this->middleware->handle($request, $this->next);

        expect($response->getContent())->toBe('success');
    })->group('middleware', 'two-factor', 'authentication');

    it('does not redirect on the 2FA settings page', function () {
        $user = User::factory()->make([
            'role' => 'member',
            'two_factor_secret' => null,
        ]);

        $request = Request::create('/settings/two-factor', 'GET');
        $request->setUserResolver(fn () => $user);
        Auth::shouldReceive('user')->andReturn($user);

        $response = $this->middleware->handle($request, $this->next);

        expect($response->getContent())->toBe('success')
            ->and($response->isRedirect())->toBeFalse();
    })->group('middleware', 'two-factor', 'authentication');
});
