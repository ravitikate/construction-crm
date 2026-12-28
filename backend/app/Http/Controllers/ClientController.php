<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class ClientController extends Controller
{
    public function index(Request $request)
    {
        $q = Client::with('loginUser:id,name,username,email,phone,client_id')->withCount('billingCompanies')->orderBy('name')->orderBy('id');
        if ($request->filled('search')) {
            $search = $request->search;
            $q->where('name', 'like', "%{$search}%");
        }

        if ($this->shouldPaginate($request)) {
            return response()->json($this->paginateQuery($request, $q));
        }

        return response()->json($q->get());
    }

    /** Creates the client + optional login user (username/password). */
    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'location_id' => \App\Support\ModuleRegistry::enabled('settings') ? 'nullable|exists:master_options,id' : 'nullable|integer',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'gstin' => 'nullable|string|max:30',
            'address' => 'nullable|string',
            'is_active' => 'nullable|boolean',
            'username' => 'nullable|string|max:60|unique:users,username',
            'password' => 'nullable|string|min:6',
        ]);

        $client = Client::create($data);
        \App\Services\ActivityLogger::log('client.created', "Client {$client->name} created", $client);

        if (! empty($data['username']) && ! empty($data['password'])) {
            $user = User::create([
                'name' => $data['name'],
                'username' => $data['username'],
                'email' => $data['email'] ?? null,
                'phone' => $data['phone'] ?? null,
                'password' => Hash::make($data['password']),
                'user_type' => 'client',
                'client_id' => $client->id,
                'tenant_id' => $client->tenant_id,
            ]);
            $client->setRelation('loginUser', $user);
        }

        return response()->json($client->load('loginUser:id,name,username,email'), 201);
    }

    public function update(Request $request, Client $client)
    {
        $loginUser = $client->loginUser()->first();
        $usernameRule = $loginUser
            ? 'nullable|string|max:60|unique:users,username,'.$loginUser->id
            : 'nullable|string|max:60|unique:users,username';

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'location_id' => \App\Support\ModuleRegistry::enabled('settings') ? 'nullable|exists:master_options,id' : 'nullable|integer',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'gstin' => 'nullable|string|max:30',
            'address' => 'nullable|string',
            'is_active' => 'nullable|boolean',
            'username' => $usernameRule,
            'password' => 'nullable|string|min:6',
        ]);
        $client->update($data);

        $hasUsername = ! empty($data['username']);
        $hasPassword = ! empty($data['password']);
        if ($loginUser) {
            $userUpdates = [
                'name' => $data['name'],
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
                'name' => $data['name'],
                'username' => $data['username'],
                'email' => $data['email'] ?? null,
                'phone' => $data['phone'] ?? null,
                'password' => Hash::make($data['password']),
                'user_type' => 'client',
                'client_id' => $client->id,
                'tenant_id' => $client->tenant_id,
            ]);
        } elseif ($hasUsername || $hasPassword) {
            return response()->json(['message' => 'Enter both username and password to create a login account.'], 422);
        }

        \App\Services\ActivityLogger::log('client.updated', "Client {$client->name} updated", $client);
        return response()->json($client->load('loginUser:id,name,username,email,phone,client_id'));
    }

    public function destroy(Client $client)
    {
        $usage = ['projects' => $client->projects()->count(), 'billing_companies' => $client->billingCompanies()->count()];
        if (array_sum($usage) > 0) {
            $parts = collect($usage)->filter()->map(fn ($n, $k) => "{$n} ".str_replace('_', ' ', $k))->implode(', ');
            return response()->json([
                'message' => "This client is in use ({$parts}) and cannot be deleted. Deactivate the client instead.",
                'usage' => $usage,
            ], 422);
        }
        $client->delete();
        \App\Services\ActivityLogger::log('client.deleted', "Client {$client->name} deleted", $client);
        return response()->json(['message' => 'Client deleted']);
    }
}
