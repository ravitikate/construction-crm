<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\BillingCompany;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class BillingCompanyController extends Controller
{
    public function index(Request $request)
    {
        $q = BillingCompany::with('client:id,name', 'loginUser:id,name,username,email,phone,billing_company_id')->orderBy('name')->orderBy('id');
        if ($request->filled('client_id')) {
            $q->where('client_id', $request->client_id);
        }
        if ($request->filled('search')) {
            $search = $request->search;
            $q->where('name', 'like', "%{$search}%");
        }

        if ($this->shouldPaginate($request)) {
            return response()->json($this->paginateQuery($request, $q));
        }

        return response()->json($q->get());
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'client_id' => 'nullable|exists:clients,id',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'gstin' => 'nullable|string|max:30',
            'address' => 'nullable|string',
            'username' => 'nullable|string|max:60|unique:users,username',
            'password' => 'nullable|string|min:6',
        ]);

        $company = BillingCompany::create($data);

        if (! empty($data['username']) && ! empty($data['password'])) {
            User::create([
                'name' => $data['name'],
                'username' => $data['username'],
                'email' => $data['email'] ?? null,
                'phone' => $data['phone'] ?? null,
                'password' => Hash::make($data['password']),
                'user_type' => 'billing_company',
                'billing_company_id' => $company->id,
                'tenant_id' => $company->tenant_id,
                'client_id' => $data['client_id'] ?? null,
            ]);
        }

        return response()->json($company->load('client:id,name'), 201);
    }

    public function update(Request $request, BillingCompany $billingCompany)
    {
        $loginUser = $billingCompany->loginUser()->first();
        $usernameRule = $loginUser
            ? 'nullable|string|max:60|unique:users,username,'.$loginUser->id
            : 'nullable|string|max:60|unique:users,username';

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'client_id' => 'nullable|exists:clients,id',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'gstin' => 'nullable|string|max:30',
            'address' => 'nullable|string',
            'username' => $usernameRule,
            'password' => 'nullable|string|min:6',
        ]);
        $billingCompany->update($data);

        $hasUsername = ! empty($data['username']);
        $hasPassword = ! empty($data['password']);
        if ($loginUser) {
            $userUpdates = [
                'name' => $data['name'],
                'email' => $data['email'] ?? null,
                'phone' => $data['phone'] ?? null,
                'client_id' => $data['client_id'] ?? null,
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
                'user_type' => 'billing_company',
                'billing_company_id' => $billingCompany->id,
                'tenant_id' => $billingCompany->tenant_id,
                'client_id' => $data['client_id'] ?? null,
            ]);
        } elseif ($hasUsername || $hasPassword) {
            return response()->json(['message' => 'Enter both username and password to create a login account.'], 422);
        }

        return response()->json($billingCompany->load('client:id,name', 'loginUser:id,name,username,email,phone,billing_company_id'));
    }

    public function destroy(BillingCompany $billingCompany)
    {
        $billingCompany->delete();
        return response()->json(['message' => 'Billing company deleted']);
    }
}
