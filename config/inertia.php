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
    | Leave it off. Its redaction list goes by field name, so it also misses
    | recovery codes sent as a plain list, tokens in a URL's path, and the
    | same URLs in the next request's Referer header.
    |
    */

    'devtools' => [
        'enabled' => false,
    ],

];
