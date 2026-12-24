<?php

namespace App\Modules\Settings\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Settings\Services\SettingsStore;
use Illuminate\Http\Request;

class DisplaySettingController extends Controller
{
    public function show()
    {
        return response()->json([
            'pagination_page_size' => SettingsStore::paginationPageSize(),
            'page_size_options' => SettingsStore::DISPLAY_PAGE_SIZE_OPTIONS,
        ]);
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'pagination_page_size' => ['required', 'integer', 'in:'.implode(',', SettingsStore::DISPLAY_PAGE_SIZE_OPTIONS)],
        ]);

        SettingsStore::put('display', 'pagination_page_size', $data['pagination_page_size']);

        \App\Services\ActivityLogger::log(
            'settings.display_updated',
            "Default rows per page set to {$data['pagination_page_size']}",
            null,
            ['pagination_page_size' => $data['pagination_page_size']],
        );

        return response()->json([
            'pagination_page_size' => SettingsStore::paginationPageSize(),
            'page_size_options' => SettingsStore::DISPLAY_PAGE_SIZE_OPTIONS,
            'message' => 'Display settings saved.',
        ]);
    }
}
