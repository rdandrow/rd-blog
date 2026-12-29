<?php

use Inertia\Ssr\Gateway;
use Inertia\Ssr\Response;

/** Every <title> in the login page's HTML. */
function pageTitles(): array
{
    preg_match_all('/<title[^>]*>(.*?)<\/title>/s', test()->get(route('login'))->assertOk()->getContent(), $found);

    return $found[1];
}

it('uses the app name as the title until the browser renders the page', function () {
    expect(pageTitles())->toBe([config('app.name')]);
});

it('has only the page\'s own title when the page is rendered on the server', function () {
    $this->mock(Gateway::class)->shouldReceive('dispatch')->once()
        ->andReturn(new Response('<title data-inertia="">Log in - Blog</title>', '<div id="app"></div>'));

    expect(pageTitles())->toBe(['Log in - Blog']);
});
