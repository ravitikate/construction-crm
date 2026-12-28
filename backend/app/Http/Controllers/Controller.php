<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Support\ModuleHooks;

abstract class Controller
{
    protected function shouldPaginate(Request $request): bool
    {
        // Never serialize an unbounded table into a list response.
        return true;
    }

    protected function paginateQuery(Request $request, $query, int $defaultPerPage = 50)
    {
        $configuredPerPage = (int) ModuleHooks::run('settings.pagination_page_size', null, $defaultPerPage);
        $requestedPerPage = filter_var($request->query('per_page', $configuredPerPage), FILTER_VALIDATE_INT);
        $perPage = min(100, max(1, $requestedPerPage === false ? $defaultPerPage : $requestedPerPage));

        return $query->simplePaginate($perPage)->appends($request->query());
    }
}
