<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class VendorController extends Controller
{
    public function index(Request $request)
    {
        $q = Vendor::with('users:id,name,username,email,phone,vendor_id')->orderBy('name')->orderBy('id');
        if ($request->filled('search')) {
            $search = $request->search;
            $q->where('name', 'like', "%{$search}%");
        }

        if ($this->shouldPaginate($request)) {
            $rows = $this->paginateQuery($request, $q);
            $counts = \App\Support\ModuleHooks::run('vendors.work_order_counts', $rows->getCollection()->modelKeys(), []);
            $rows->getCollection()->each(fn ($v) => $v->setAttribute('work_orders_count', (int) ($counts[$v->id] ?? 0)));

            return response()->json($rows);
        }

        $rows = $q->get();

        // Work-order counts come through a hook registered by the Billing module (empty when disabled).
        $counts = \App\Support\ModuleHooks::run('vendors.work_order_counts', null, []);
        $rows->each(fn ($v) => $v->setAttribute('work_orders_count', (int) ($counts[$v->id] ?? 0)));

        return response()->json($rows);
    }

    /** Vendor + login account (username/password). */
    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'contact_person' => 'nullable|string|max:255',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'gstin' => 'nullable|string|max:30',
            'pan' => 'nullable|string|max:20',
            'address' => 'nullable|string',
            'category' => 'nullable|in:contractor,consultant',
            'is_active' => 'nullable|boolean',
            'username' => 'nullable|string|max:60|unique:users,username',
            'password' => 'nullable|string|min:6',
        ]);

        $vendor = Vendor::create($data);
        \App\Services\ActivityLogger::log('vendor.created', "Vendor {$vendor->name} created", $vendor);

        if (! empty($data['username']) && ! empty($data['password'])) {
            User::create([
                'name' => $data['contact_person'] ?: $data['name'],
                'username' => $data['username'],
                'email' => $data['email'] ?? null,
                'phone' => $data['phone'] ?? null,
                'password' => Hash::make($data['password']),
                'user_type' => 'vendor',
                'vendor_id' => $vendor->id,
                'tenant_id' => $vendor->tenant_id,
            ]);
        }

        return response()->json($vendor->load('users'), 201);
    }

    public function update(Request $request, Vendor $vendor)
    {
        $loginUser = $vendor->users()->first();
        $usernameRule = $loginUser
            ? 'nullable|string|max:60|unique:users,username,'.$loginUser->id
            : 'nullable|string|max:60|unique:users,username';

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'contact_person' => 'nullable|string|max:255',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'gstin' => 'nullable|string|max:30',
            'pan' => 'nullable|string|max:20',
            'address' => 'nullable|string',
            'category' => 'nullable|in:contractor,consultant',
            'is_active' => 'nullable|boolean',
            'username' => $usernameRule,
            'password' => 'nullable|string|min:6',
        ]);
        $vendor->update($data);

        $hasUsername = ! empty($data['username']);
        $hasPassword = ! empty($data['password']);
        if ($loginUser) {
            $userUpdates = [
                'name' => $data['contact_person'] ?: $data['name'],
                'email' => $data['email'] ?? null,
                'phone' => $data['phone'] ?? null,
            ];
            if ($hasUsername) {
                $userUpdates['username'] = $data['username'];
            }
            if ($hasPassword) {
                $userUpdates['password'] = Hash::make($data['password']);
            }
            $loginUser->update($userUpdates);
        } elseif ($hasUsername && $hasPassword) {
            User::create([
                'name' => $data['contact_person'] ?: $data['name'],
                'username' => $data['username'],
                'email' => $data['email'] ?? null,
                'phone' => $data['phone'] ?? null,
                'password' => Hash::make($data['password']),
                'user_type' => 'vendor',
                'vendor_id' => $vendor->id,
                'tenant_id' => $vendor->tenant_id,
            ]);
        } elseif ($hasUsername || $hasPassword) {
            return response()->json(['message' => 'Enter both username and password to create a login account.'], 422);
        }

        \App\Services\ActivityLogger::log('vendor.updated', "Vendor {$vendor->name} updated", $vendor);
        return response()->json($vendor->load('users:id,name,username,email,phone,vendor_id'));
    }

    public function destroy(Vendor $vendor)
    {
        $usage = \App\Support\ModuleHooks::run('vendors.usage', ['vendor' => $vendor, 'usage' => []])['usage'] ?? [];
        if (array_sum($usage) > 0) {
            $parts = collect($usage)->filter()->map(fn ($n, $k) => "{$n} {$k}")->implode(', ');
            return response()->json([
                'message' => "This vendor is in use ({$parts}) and cannot be deleted. Deactivate the vendor instead.",
                'usage' => $usage,
            ], 422);
        }
        $vendor->delete();
        \App\Services\ActivityLogger::log('vendor.deleted', "Vendor {$vendor->name} deleted", $vendor);
        return response()->json(['message' => 'Vendor deleted']);
    }
}
