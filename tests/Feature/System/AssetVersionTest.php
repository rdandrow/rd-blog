<?php

use Illuminate\Support\Facades\File;

/*
 * A page that was open during a deploy still runs the old JavaScript. It sends the asset
 * version it loaded with on each visit, and a 409 tells it to do a full page load.
 */

beforeEach(function () {
    $this->publicPath = storage_path('framework/testing/asset-version-'.uniqid());
    File::ensureDirectoryExists($this->publicPath.'/build');
    app()->usePublicPath($this->publicPath);
    $this->withoutVite();
});

afterEach(function () {
    File::deleteDirectory($this->publicPath);
});

it('reloads a page that was open when a new build was deployed', function () {
    $manifest = $this->publicPath.'/build/manifest.json';
    File::put($manifest, '{"resources/js/app.ts":{"file":"assets/app-old.js"}}');

    $version = $this->get('/blog')->assertOk()->viewData('page')['version'];
    $headers = ['X-Inertia' => 'true', 'X-Inertia-Version' => (string) $version];

    // Same build: the visit goes through as usual.
    $this->get('/blog', $headers)->assertOk()->assertHeader('X-Inertia', 'true');

    File::put($manifest, '{"resources/js/app.ts":{"file":"assets/app-new.js"}}');

    $this->get('/blog', $headers)
        ->assertConflict()
        ->assertHeader('X-Inertia-Location', url('/blog'));
});
