<?php

namespace App\Http\Controllers;

use App\Support\ModuleRegistry;
use Illuminate\Http\Request;

/**
 * Modules manager (admin) — list every feature module with its on/off state
 * and flip modules on/off at runtime. State is persisted in the `modules`
 * table and takes effect immediately: routes 404 and the UI menu hides.
 */
class ModuleController extends Controller
{
    /** GET /modules → modules available to this user's company (Super Admin sees all global modules). */
    public function index(Request $request)
    {
        $user = $request->user();
        $isSuper = $user && $user->isSuperAdmin();
        $effective = $user ? $user->effectiveModules() : ModuleRegistry::flags();

        return response()->json([
            'modules' => collect(ModuleRegistry::all())
                ->reject(fn ($m, $key) => $key === 'purchase') // merged into Order
                ->filter(fn ($m, $key) => $isSuper || ! empty($effective[$key])) // hide disallowed modules for company admins
                ->map(fn ($m, $key) => [
                    'key' => $key,
                    'label' => $m['label'],
                    'description' => $m['description'],
                    'enabled' => $isSuper ? (bool) $m['enabled'] : ! empty($effective[$key]),
                    'locked' => $key === 'core' || ! $isSuper,
                    'sort_order' => $m['sort_order'],
                ])->values(),
        ]);
    }

    /** PUT /modules/{key} { enabled: bool } */
    public function update(Request $request, string $key)
    {
        $data = $request->validate(['enabled' => 'required|boolean']);

        try {
            $module = ModuleRegistry::setEnabled($key, (bool) $data['enabled']);
            if ($key === 'order') {
                // Keep purchase API/routes synced with the merged Order module
                try {
                    ModuleRegistry::setEnabled('purchase', (bool) $data['enabled']);
                } catch (\Throwable) {
                    // ignore if not registered in config
                }
            }
        } catch (\InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 404);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json([
            'key' => $key,
            'label' => $module['label'],
            'enabled' => (bool) $module['enabled'],
            'modules' => ModuleRegistry::flags(),
            'message' => sprintf('%s module %s.', $module['label'], $module['enabled'] ? 'enabled' : 'disabled'),
        ]);
    }
}
