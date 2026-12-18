<?php

namespace App\Modules\Settings\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Settings\Services\SettingsStore;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class BrandingController extends Controller
{
    public function show()
    {
        return response()->json([
            'logo_url' => $this->currentLogoPath() ? '/api/branding/logo' : null,
            'light_logo_url' => $this->currentSpecificVariantLogoPath('light') ? '/api/branding/logo/light' : null,
            'dark_logo_url' => $this->currentSpecificVariantLogoPath('dark') ? '/api/branding/logo/dark' : null,
            'favicon_url' => $this->currentFaviconPath() ? '/api/branding/favicon' : null,
        ]);
    }

    public function logo()
    {
        $path = $this->currentLogoPath();
        abort_if($path === null, 404, 'No custom logo is configured.');

        return Storage::disk('public')->response($path, null, [
            'Cache-Control' => 'no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function logoVariant(string $variant)
    {
        abort_unless(in_array($variant, ['light', 'dark'], true), 404);
        $path = $this->currentVariantLogoPath($variant);
        abort_if($path === null, 404, 'No custom logo is configured for this theme.');

        return Storage::disk('public')->response($path, null, [
            'Cache-Control' => 'no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function favicon()
    {
        $path = $this->currentFaviconPath();
        abort_if($path === null, 404, 'No custom favicon is configured.');

        return Storage::disk('public')->response($path, null, [
            'Cache-Control' => 'no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function upload(Request $request)
    {
        $data = $request->validate([
            'logo' => 'required|image|mimes:png,jpg,jpeg,webp|max:4096',
        ]);

        $oldPath = SettingsStore::get('branding', 'logo_path');
        $path = $data['logo']->store('branding', 'public');
        if (! $path) {
            return response()->json(['message' => 'The logo could not be stored.'], 500);
        }

        SettingsStore::put('branding', 'logo_path', $path);
        $this->deleteIfUnreferenced($oldPath);

        return response()->json(['logo_url' => '/api/branding/logo']);
    }

    public function uploadVariant(Request $request, string $variant)
    {
        abort_unless(in_array($variant, ['light', 'dark'], true), 404);
        $data = $request->validate([
            'logo' => 'required|image|mimes:png,jpg,jpeg,webp|max:4096',
        ]);

        $key = $variant.'_logo_path';
        $oldPath = SettingsStore::get('branding', $key);
        $path = $data['logo']->store('branding', 'public');
        if (! $path) {
            return response()->json(['message' => 'The logo could not be stored.'], 500);
        }

        SettingsStore::put('branding', $key, $path);
        $this->deleteIfUnreferenced($oldPath);

        return response()->json([$variant.'_logo_url' => '/api/branding/logo/'.$variant]);
    }

    public function uploadFavicon(Request $request)
    {
        $data = $request->validate([
            'favicon' => 'required|image|mimes:png|dimensions:min_width=16,min_height=16,max_width=512,max_height=512,ratio=1|max:1024',
        ]);

        $oldPath = SettingsStore::get('branding', 'favicon_path');
        $path = $data['favicon']->store('branding', 'public');
        if (! $path) {
            return response()->json(['message' => 'The favicon could not be stored.'], 500);
        }

        SettingsStore::put('branding', 'favicon_path', $path);
        $this->deleteIfUnreferenced($oldPath);

        return response()->json(['favicon_url' => '/api/branding/favicon']);
    }

    public function reset()
    {
        $oldPath = SettingsStore::get('branding', 'logo_path');
        SettingsStore::put('branding', 'logo_path', null);
        $this->deleteIfUnreferenced($oldPath);

        return response()->json(['logo_url' => null]);
    }

    public function resetVariant(string $variant)
    {
        abort_unless(in_array($variant, ['light', 'dark'], true), 404);
        $key = $variant.'_logo_path';
        $oldPath = SettingsStore::get('branding', $key);
        SettingsStore::put('branding', $key, null);
        $this->deleteIfUnreferenced($oldPath);

        return response()->json([$variant.'_logo_url' => null]);
    }

    public function resetFavicon()
    {
        $oldPath = SettingsStore::get('branding', 'favicon_path');
        SettingsStore::put('branding', 'favicon_path', null);
        $this->deleteIfUnreferenced($oldPath);

        return response()->json(['favicon_url' => null]);
    }

    private function currentSpecificVariantLogoPath(string $variant): ?string
    {
        $path = SettingsStore::get('branding', $variant.'_logo_path');
        if (! is_string($path) || $path === '') {
            return null;
        }

        return Storage::disk('public')->exists($path) ? $path : null;
    }

    private function currentVariantLogoPath(string $variant): ?string
    {
        return $this->currentSpecificVariantLogoPath($variant) ?? $this->currentLogoPath();
    }

    private function deleteIfUnreferenced(mixed $path): void
    {
        if (! is_string($path) || $path === '') {
            return;
        }

        foreach (['logo_path', 'light_logo_path', 'dark_logo_path', 'favicon_path'] as $key) {
            if (SettingsStore::get('branding', $key) === $path) {
                return;
            }
        }

        Storage::disk('public')->delete($path);
    }

    private function currentLogoPath(): ?string
    {
        $path = SettingsStore::get('branding', 'logo_path');
        if (! is_string($path) || $path === '') {
            return null;
        }

        return Storage::disk('public')->exists($path) ? $path : null;
    }

    private function currentFaviconPath(): ?string
    {
        $path = SettingsStore::get('branding', 'favicon_path');
        if (! is_string($path) || $path === '') {
            return null;
        }

        return Storage::disk('public')->exists($path) ? $path : null;
    }
}
