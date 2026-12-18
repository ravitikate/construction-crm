<?php

namespace App\Modules\Settings\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Settings\Models\MasterOption;
use Illuminate\Http\Request;

/**
 * Settings masters: locations, units, GST %, retention %, billing cycles,
 * payment cycles, categories, category types, debit heads, bill statuses.
 * The "+ Add" button inside any dropdown posts here.
 */
class SettingController extends Controller
{
    /** GET /settings/options → all lists grouped (used by every dropdown) */
    public function options()
    {
        $all = MasterOption::where('is_active', true)->orderBy('sort_order')->orderBy('label')->get();

        $grouped = [];
        foreach (MasterOption::TYPES as $type) {
            $grouped[$type] = $all->where('type', $type)->values()->map(fn ($o) => [
                'id' => $o->id, 'label' => $o->label,
                'value' => $o->value, 'type' => $o->type, 'meta' => $o->meta,
            ]);
        }

        return response()->json($grouped);
    }

    /** GET /settings/options/{type} — list one type (admin table view) */
    public function byType(string $type)
    {
        if (! in_array($type, MasterOption::TYPES, true)) {
            return response()->json(['message' => 'Unknown settings type.'], 422);
        }
        return response()->json(
            MasterOption::where('type', $type)->orderBy('sort_order')->orderBy('label')->get()
        );
    }

    /** POST /settings/options — quick add from a dropdown (+ option) */
    public function store(Request $request)
    {
        $data = $request->validate([
            'type' => 'required|in:'.implode(',', MasterOption::TYPES),
            'label' => 'required|string|max:120',
            'value' => 'nullable|numeric|min:0|max:100',
            'meta' => 'nullable|string|max:120',
        ]);

        $label = trim($data['label']);
        // Normalise percentage labels like "18" or "18%" -> "18%"
        if (in_array($data['type'], MasterOption::PERCENT_TYPES, true) && ! empty($data['value'])) {
            $label = rtrim(rtrim(number_format((float) $data['value'], 2, '.', ''), '0'), '.').'%';
        }

        $option = MasterOption::firstOrCreate(
            ['type' => $data['type'], 'label' => $label],
            [
                'value' => $data['value'] ?? null,
                'meta' => $data['meta'] ?? null,
                'is_active' => true,
                'sort_order' => (int) MasterOption::where('type', $data['type'])->max('sort_order') + 1,
            ]
        );

        return response()->json($option, $option->wasRecentlyCreated ? 201 : 200);
    }

    /** PUT /settings/options/{option} */
    public function update(Request $request, MasterOption $option)
    {
        $data = $request->validate([
            'label' => 'required|string|max:120',
            'value' => 'nullable|numeric|min:0|max:100',
            'meta' => 'nullable|string|max:120',
            'is_active' => 'nullable|boolean',
            'sort_order' => 'nullable|integer',
        ]);
        $option->update($data);
        return response()->json($option);
    }

    /** DELETE /settings/options/{option} */
    public function destroy(MasterOption $option)
    {
        $option->delete();
        return response()->json(['message' => 'Deleted']);
    }
}
