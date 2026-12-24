<?php

namespace App\Http\Controllers;

use App\Models\Product;
use Illuminate\Http\Request;

class ProductController extends Controller
{
    public function index(Request $request)
    {
        $q = Product::query()->orderBy('name')->orderBy('id');
        if ($request->filled('search')) {
            $s = $request->search;
            $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('code', 'like', "%{$s}%")->orWhere('category', 'like', "%{$s}%"));
        }
        if ($request->filled('active')) {
            $q->where('is_active', (bool) $request->active);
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
            'code' => 'nullable|string|max:50|unique:products,code',
            'category' => 'nullable|string|max:100',
            'unit' => 'nullable|string|max:50',
            'default_rate' => 'nullable|numeric|min:0',
            'hsn_code' => 'nullable|string|max:50',
            'is_active' => 'nullable|boolean',
        ]);
        $product = Product::create($data + ['is_active' => $data['is_active'] ?? true]);

        return response()->json($product, 201);
    }

    public function update(Request $request, Product $product)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50|unique:products,code,'.$product->id,
            'category' => 'nullable|string|max:100',
            'unit' => 'nullable|string|max:50',
            'default_rate' => 'nullable|numeric|min:0',
            'hsn_code' => 'nullable|string|max:50',
            'is_active' => 'nullable|boolean',
        ]);
        $product->update($data);

        return response()->json($product);
    }

    public function destroy(Product $product)
    {
        $product->delete();

        return response()->json(['message' => 'Product deleted']);
    }
}
