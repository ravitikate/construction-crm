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
        $q = BillingCompany::with('client:id,name')->orderBy('name')->orderBy('id');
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
                'client_id' => $data['client_id'] ?? null,
            ]);
        }

        return response()->json($company->load('client:id,name'), 201);
    }

    public function update(Request $request, BillingCompany $billingCompany)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'client_id' => 'nullable|exists:clients,id',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'gstin' => 'nullable|string|max:30',
            'address' => 'nullable|string',
        ]);
        $billingCompany->update($data);
        return response()->json($billingCompany->load('client:id,name'));
    }

    public function destroy(BillingCompany $billingCompany)
    {
        $billingCompany->delete();
        return response()->json(['message' => 'Billing company deleted']);
    }
}
