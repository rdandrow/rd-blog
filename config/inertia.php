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
    | Leave it off. It records every request, and its redaction list goes by
    | field name, which misses recovery codes sent as a plain list and tokens
    | in a URL's path. If you need it for a while, use the package's whole
    | `devtools` block (this one replaces it, redaction list included), and
    | put every route that handles a credential in `except`: login, 2FA,
    | password reset, and invitations. The storage folder isn't gitignored.
    |
    */

    'devtools' => [
        'enabled' => false,
    ],

];
