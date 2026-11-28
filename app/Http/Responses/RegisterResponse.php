<?php

namespace App\Http\Responses;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Laravel\Fortify\Contracts\RegisterResponse as RegisterResponseContract;
use Symfony\Component\HttpFoundation\Response;

class RegisterResponse implements RegisterResponseContract
{
    /**
     * Create an HTTP response that represents the object.
     *
     * @param  Request  $request
     * @return Response
     */
    public function toResponse($request): JsonResponse|RedirectResponse
    {
        $user = $request->user();

        // Check if 2FA setup is required
        if ($request->session()->has('setup_2fa_after_registration')) {
            return redirect()->route('register.setup-two-factor');
        }

        // Ensure user is authenticated
        if (! $user) {
            return redirect('/login');
        }

        // Redirect based on user role
        if ($user->isMasterAdmin() || $user->isRegularAdmin()) {
            return redirect('/admin/dashboard');
        }

        // Members redirect to home page
        return redirect('/');
    }
}
