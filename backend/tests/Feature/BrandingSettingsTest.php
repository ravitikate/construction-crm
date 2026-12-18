<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Settings\Services\SettingsStore;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class BrandingSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_upload_and_serve_a_custom_logo(): void
    {
        Storage::fake('public');
        $admin = User::factory()->create(['user_type' => 'admin']);

        $this->actingAs($admin, 'sanctum')
            ->post('/api/settings/branding/logo', [
                'logo' => UploadedFile::fake()->image('logo.png'),
            ])
            ->assertOk()
            ->assertJsonPath('logo_url', '/api/branding/logo');

        $path = SettingsStore::get('branding', 'logo_path');
        $this->assertIsString($path);
        Storage::disk('public')->assertExists($path);

        $this->getJson('/api/branding')
            ->assertOk()
            ->assertJsonPath('logo_url', '/api/branding/logo');
        $this->get('/api/branding/logo')->assertOk();
    }

    public function test_logo_upload_rejects_unsupported_files(): void
    {
        Storage::fake('public');
        $admin = User::factory()->create(['user_type' => 'admin']);

        $this->actingAs($admin, 'sanctum')
            ->post('/api/settings/branding/logo', [
                'logo' => UploadedFile::fake()->create('logo.svg', 1, 'image/svg+xml'),
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('logo');
    }

    public function test_admin_can_upload_a_separate_square_favicon(): void
    {
        Storage::fake('public');
        $admin = User::factory()->create(['user_type' => 'admin']);

        $this->actingAs($admin, 'sanctum')
            ->post('/api/settings/branding/favicon', [
                'favicon' => UploadedFile::fake()->image('favicon.png', 64, 64),
            ])
            ->assertOk()
            ->assertJsonPath('favicon_url', '/api/branding/favicon');

        $path = SettingsStore::get('branding', 'favicon_path');
        $this->assertIsString($path);
        Storage::disk('public')->assertExists($path);

        $this->getJson('/api/branding')
            ->assertOk()
            ->assertJsonPath('favicon_url', '/api/branding/favicon');
        $this->get('/api/branding/favicon')->assertOk();
    }
}
