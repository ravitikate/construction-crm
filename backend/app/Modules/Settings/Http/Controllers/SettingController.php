<?php

namespace App\Modules\Settings\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Settings\Models\MasterOption;
use App\Modules\Settings\Models\WbsCode;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Settings masters: locations, units, GST %, retention %, billing cycles,
 * payment cycles, categories, category types, debit heads, bill statuses,
 * budget heads.
 * The "+ Add" button inside any dropdown posts here.
 */
class SettingController extends Controller
{
    /** GET /settings/topsheet — per-company Top Sheet watermark & logo settings */
    public function topsheetSettings()
    {
        return response()->json(\App\Modules\Settings\Services\SettingsStore::topsheet());
    }

    /** PUT /settings/topsheet — save per-company Top Sheet watermark & logo settings */
    public function updateTopsheetSettings(Request $request)
    {
        $data = $request->validate([
            'show_watermark' => 'required|boolean',
            'watermark_style' => 'required|in:both,logo,text',
            'watermark_text' => 'nullable|string|max:120',
            'watermark_opacity' => 'required|numeric|min:0.02|max:0.35',
            'show_logo' => 'required|boolean',
            'logo_position' => 'required|in:top-left,top-center,top-right,bottom-left,bottom-right',
            'footer_note' => 'nullable|string|max:240',
        ]);
        \App\Modules\Settings\Services\SettingsStore::put('topsheet', 'config', $data);
        return response()->json(\App\Modules\Settings\Services\SettingsStore::topsheet());
    }

    /** GET /settings/options → all lists grouped (used by every dropdown) */
    public function options(Request $request)
    {
        $user = $request->user();
        $query = MasterOption::where('is_active', true)->orderBy('sort_order')->orderBy('label');
        if ($user && $user->isSuperAdmin() && $request->filled('tenant_id')) {
            $query = MasterOption::withoutGlobalScope(\App\Models\Scopes\TenantScope::class)
                ->where('tenant_id', (int) $request->tenant_id)
                ->where('is_active', true)
                ->orderBy('sort_order')
                ->orderBy('label');
        }
        $all = $query->get();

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

        if ($data['type'] === 'timezone') {
            $tz = trim((string) ($data['meta'] ?: $data['label']));
            if (! in_array($tz, \DateTimeZone::listIdentifiers(), true)) {
                throw ValidationException::withMessages(['meta' => "Invalid timezone identifier: {$tz}. Use an IANA name such as Asia/Kolkata or UTC."]);
            }
            $data['meta'] = $tz;
        }

        $hasActiveTimezone = $data['type'] === 'timezone' && MasterOption::where('type', 'timezone')->where('is_active', true)->exists();

        $option = MasterOption::firstOrCreate(
            ['type' => $data['type'], 'label' => $this->label($data['type'], $data)],
            [
                'value' => $data['value'] ?? null,
                'meta' => $data['meta'] ?? null,
                'is_active' => $data['type'] === 'timezone' ? ! $hasActiveTimezone : true,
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
        $data['label'] = $this->label($option->type, $data);
        if ($option->type === 'timezone') {
            $tz = trim((string) (($data['meta'] ?? $option->meta) ?: $data['label']));
            if (! in_array($tz, \DateTimeZone::listIdentifiers(), true)) {
                throw ValidationException::withMessages(['meta' => "Invalid timezone identifier: {$tz}. Use an IANA name such as Asia/Kolkata or UTC."]);
            }
            $data['meta'] = $tz;
        }
        if (MasterOption::where('type', $option->type)->where('label', $data['label'])->whereKeyNot($option->id)->exists()) {
            throw ValidationException::withMessages(['label' => "{$data['label']} is already in this list."]);
        }
        $option->update($data);
        if ($option->type === 'timezone' && ($data['is_active'] ?? false) === true) {
            MasterOption::where('type', 'timezone')->whereKeyNot($option->id)->update(['is_active' => false]);
        }
        return response()->json($option);
    }

    /** DELETE /settings/options/{option} */
    public function destroy(MasterOption $option)
    {
        $codes = WbsCode::where('budget_head_id', $option->id)->distinct()->pluck('code');
        if ($codes->isNotEmpty()) {
            return response()->json([
                'message' => "{$option->label} has WBS codes ({$codes->take(5)->implode(', ')}), so it can't be deleted. Hide it instead.",
            ], 422);
        }
        $option->delete();
        return response()->json(['message' => 'Deleted']);
    }

    /** GET /settings/building-type-heads — map of building_type_id => [budget_head_id, ...] */
    public function buildingTypeHeads()
    {
        $rows = DB::table('building_type_heads')->get(['building_type_id', 'budget_head_id']);
        $map = [];
        foreach ($rows as $row) {
            $map[(int) $row->building_type_id][] = (int) $row->budget_head_id;
        }

        return response()->json($map);
    }

    /** PUT /settings/building-type-heads/{option} — set default budget heads for a building type */
    public function syncBuildingTypeHeads(Request $request, MasterOption $option)
    {
        if ($option->type !== 'building_type') {
            return response()->json(['message' => 'Option is not a building type.'], 422);
        }

        $data = $request->validate([
            'budget_head_ids' => 'present|array',
            'budget_head_ids.*' => 'integer|exists:master_options,id',
        ]);

        $validIds = MasterOption::where('type', 'budget_head')
            ->whereIn('id', $data['budget_head_ids'])
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        DB::transaction(function () use ($option, $validIds) {
            DB::table('building_type_heads')->where('building_type_id', $option->id)->delete();
            $now = now();
            $inserts = array_map(fn ($headId) => [
                'building_type_id' => $option->id,
                'budget_head_id' => $headId,
                'created_at' => $now,
                'updated_at' => $now,
            ], $validIds);
            if ($inserts) {
                DB::table('building_type_heads')->insert($inserts);
            }
        });

        return response()->json([
            'building_type_id' => (int) $option->id,
            'budget_head_ids' => $validIds,
        ]);
    }

    /** A percentage is named after its value, so the name always shows the rate that is charged: 18 → "18%". */
    private function label(string $type, array $data): string
    {
        if (in_array($type, MasterOption::PERCENT_TYPES, true) && isset($data['value'])) {
            return rtrim(rtrim(number_format((float) $data['value'], 2, '.', ''), '0'), '.').'%';
        }

        return trim($data['label']);
    }
}
