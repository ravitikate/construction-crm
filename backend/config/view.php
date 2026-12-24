<?php

return [
    /*
    |--------------------------------------------------------------------------
    | View Storage Paths
    |--------------------------------------------------------------------------
    |
    | Blade views are not used for the Next.js frontend, but Laravel's view
    | cache clear command expects a valid compiled-view directory. Keep the
    | storage directory as a fallback for clean Windows/Laragon installs
    | where realpath() can return false for a directory not yet created.
    |
    */
    'paths' => [
        resource_path('views'),
    ],

    'compiled' => env('VIEW_COMPILED_PATH') ?: (realpath(storage_path('framework/views')) ?: storage_path('framework/views')),
];
