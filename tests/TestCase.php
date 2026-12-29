<?php

namespace Tests;

use Illuminate\Foundation\Http\Events\RequestHandled;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Event;

abstract class TestCase extends BaseTestCase
{
    /**
     * Sessions are stored as JSON, which turns an object into an array or a string. Tests
     * keep the session in memory and would never notice, so check after every request.
     * A bare Event::fake() switches this off: name the events to fake.
     */
    protected function setUp(): void
    {
        parent::setUp();

        Event::listen(function (RequestHandled $event) {
            if (! $event->request->hasSession()) {
                return;
            }

            foreach (Arr::dot($event->request->session()->all()) as $key => $value) {
                if (is_object($value)) {
                    $this->fail("Session value '{$key}' is an object, which JSON sessions can't keep.");
                }
            }
        });
    }
}
