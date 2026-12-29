<?php

use Illuminate\Support\Facades\Route;
use PHPUnit\Framework\AssertionFailedError;

it('fails any test whose request leaves an object in the session', function (mixed $value) {
    Route::middleware('web')->get('/_session-probe', function () use ($value) {
        session(['probe' => $value]);

        return 'ok';
    });

    expect(fn () => $this->get('/_session-probe'))->toThrow(AssertionFailedError::class, 'probe');
})->with([
    'a date' => fn () => now(),
    'a collection inside an array' => fn () => ['posts' => collect([1])],
]);

it('allows plain values and validation errors', function () {
    Route::middleware('web')->get('/_session-probe', function () {
        session(['probe' => ['a' => 1, 'b' => null, 'c' => [true, 'x']]]);

        return back()->withErrors(['name' => 'Required']);
    });

    $this->get('/_session-probe')->assertSessionHasErrors('name');
});
