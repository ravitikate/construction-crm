<?php

namespace App\Support;

/**
 * Minimal hook registry that lets optional modules plug data into core
 * screens (e.g. the dashboard) without core ever importing module classes.
 *
 * A module's ServiceProvider registers a callback; core calls ModuleHooks::run().
 * When the module is disabled nothing is registered and core gets the default.
 */
class ModuleHooks
{
    /** @var array<string, callable[]> */
    protected static array $hooks = [];

    public static function register(string $name, callable $fn): void
    {
        self::$hooks[$name][] = $fn;
    }

    public static function has(string $name): bool
    {
        return ! empty(self::$hooks[$name]);
    }

    /** Pass $payload through every registered callback in order; returns $default when none. */
    public static function run(string $name, mixed $payload = null, mixed $default = null): mixed
    {
        if (empty(self::$hooks[$name])) {
            return $default;
        }
        foreach (self::$hooks[$name] as $fn) {
            $payload = $fn($payload);
        }
        return $payload;
    }
}
