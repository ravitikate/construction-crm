<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Settings\Services\SettingsStore;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DisplaySettingTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_read_and_update_the_global_default_page_size(): void
    {
        $admin = User::factory()->create(['user_type' => 'admin']);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/settings/display')
            ->assertOk()
            ->assertJsonPath('pagination_page_size', SettingsStore::DISPLAY_PAGE_SIZE_DEFAULT)
            ->assertJsonPath('page_size_options', SettingsStore::DISPLAY_PAGE_SIZE_OPTIONS);

        $this->putJson('/api/settings/display', ['pagination_page_size' => 100])
            ->assertOk()
            ->assertJsonPath('pagination_page_size', 100);

        $this->assertSame(100, SettingsStore::paginationPageSize());
    }

    public function test_page_size_setting_rejects_unsupported_values(): void
    {
        $admin = User::factory()->create(['user_type' => 'admin']);

        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/settings/display', ['pagination_page_size' => 75])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('pagination_page_size');
    }

    public function test_configured_page_size_is_applied_to_paginated_lists(): void
    {
        $admin = User::factory()->create(['user_type' => 'admin']);
        SettingsStore::put('display', 'pagination_page_size', 20);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/activity-logs?page=1')
            ->assertOk()
            ->assertJsonPath('per_page', 20);
    }
}
