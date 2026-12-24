<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Single source of truth for which feature modules are on/off.
 *
 * Reads the `modules` table (managed by an admin from Settings → Modules),
 * falling back to config/modules.php defaults when the table/row is missing
 * (e.g. during migrations or before seeding). Memoised per request.
 *
 * `core` can never be disabled. Unknown keys are treated as disabled, so a
 * module whose code was removed simply reads as off.
 */
class ModuleRegistry
{
    /** @var array<string, array{enabled:bool,label:string,description:string,sort_order:int}>|null */
    protected static ?array $state = null;

    public static function flush(): void
    {
        self::$state = null;
    }

    /** @return array<string, array{enabled:bool,label:string,description:string,sort_order:int}> */
    protected static function load(): array
    {
        if (self::$state !== null) {
            return self::$state;
        }

        $state = [];
        foreach ((array) config('modules', []) as $key => $meta) {
            $state[$key] = [
                'enabled' => (bool) ($meta['enabled'] ?? false),
                'label' => (string) ($meta['label'] ?? ucfirst($key)),
                'description' => (string) ($meta['description'] ?? ''),
                'sort_order' => (int) ($meta['sort_order'] ?? 0),
            ];
        }

        try {
            if (Schema::hasTable('modules')) {
                foreach (DB::table('modules')->get() as $row) {
                    $state[$row->key] = [
                        'enabled' => (bool) $row->enabled,
                        'label' => $row->label ?: ($state[$row->key]['label'] ?? ucfirst($row->key)),
                        'description' => $row->description ?? ($state[$row->key]['description'] ?? ''),
                        'sort_order' => (int) ($row->sort_order ?? ($state[$row->key]['sort_order'] ?? 0)),
                    ];
                }
            }
        } catch (\Throwable $e) {
            // DB not ready (fresh install / during migrate) → config defaults stand.
        }

        if (isset($state['core'])) {
            $state['core']['enabled'] = true; // core is always on
        }

        return self::$state = $state;
    }

    public static function enabled(string $key): bool
    {
        if ($key === 'core') {
            return true;
        }

        return (bool) (self::load()[$key]['enabled'] ?? false);
    }

    /** @return array<string, array{enabled:bool,label:string,description:string,sort_order:int}> ordered by sort_order */
    public static function all(): array
    {
        $all = self::load();
        uasort($all, fn ($a, $b) => $a['sort_order'] <=> $b['sort_order'] ?: strcmp($a['label'], $b['label']));

        return $all;
    }

    /** Simple key => enabled map (exposed to the UI on /api/me). */
    public static function flags(): array
    {
        return collect(self::all())->map(fn ($m) => (bool) $m['enabled'])->all();
    }

    /**
     * Turn a module on/off. Persists to the `modules` table.
     *
     * @throws \InvalidArgumentException unknown key
     * @throws \RuntimeException core cannot be disabled
     */
    public static function setEnabled(string $key, bool $enabled): array
    {
        $all = self::all();
        if (! array_key_exists($key, $all)) {
            throw new \InvalidArgumentException("Unknown module [{$key}].");
        }
        if ($key === 'core' && ! $enabled) {
            throw new \RuntimeException('The core module cannot be disabled.');
        }

        $meta = $all[$key];
        $exists = DB::table('modules')->where('key', $key)->exists();
        $row = [
            'enabled' => $enabled,
            'label' => $meta['label'],
            'description' => $meta['description'],
            'sort_order' => $meta['sort_order'],
            'updated_at' => now(),
        ];
        if ($exists) {
            DB::table('modules')->where('key', $key)->update($row);
        } else {
            DB::table('modules')->insert(['key' => $key, 'created_at' => now()] + $row);
        }

        self::flush();

        return self::all()[$key] ?? $meta;
    }
}
