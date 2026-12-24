<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Server Side Rendering
    |--------------------------------------------------------------------------
    |
    | These options configure if and how Inertia uses Server Side Rendering
    | to pre-render every initial visit made to your application's pages
    | automatically. A separate rendering service should be available.
    |
    | See: https://inertiajs.com/server-side-rendering
    |
    */

    'ssr' => [
        'enabled' => true,
        'url' => 'http://127.0.0.1:13714',
        // 'bundle' => base_path('bootstrap/ssr/ssr.mjs'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Pages
    |--------------------------------------------------------------------------
    |
    | Where Inertia looks for page components, and which file extensions it
    | considers. The testing option below uses these to check that a page
    | named in `assertInertia` exists.
    |
    */

    'pages' => [
        'paths' => [
            resource_path('js/pages'),
        ],

        'extensions' => [
            'js',
            'jsx',
            'svelte',
            'ts',
            'tsx',
            'vue',
        ],
    ],

    'testing' => [
        'ensure_pages_exist' => true,
    ],

    /*
    |--------------------------------------------------------------------------
    | DevTools
    |--------------------------------------------------------------------------
    |
    | By default Inertia saves every local request, with its props, to
    | storage/inertia-devtools for a Chrome extension to read. That would put
    | the 2FA setup page's secret and recovery codes on disk in plain text.
    |
    | To turn it on, copy the package's whole `devtools` block here (this file
    | replaces it, redaction list included), add `user/two-factor*` and
    | `register/setup-two-factor*` to `except`, and gitignore the storage
    | path. Redacting by key isn't enough: Fortify returns the recovery codes
    | as a plain list, and the QR code as `svg`.
    |
    */

    'devtools' => [
        'enabled' => false,
    ],

];
