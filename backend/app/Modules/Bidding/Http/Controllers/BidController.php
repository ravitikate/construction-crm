<?php

namespace App\Modules\Bidding\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Bidding\Models\Bid;
use Illuminate\Http\Request;

/**
 * Bidding module (scaffold). Enable it in config/modules.php to expose /api/bids.
 */
class BidController extends Controller
{
    public function index(Request $request)
    {
        $q = Bid::query()->orderByDesc('id');
        if ($request->filled('project_id')) $q->where('project_id', $request->project_id);

        if ($this->shouldPaginate($request)) {
            return response()->json($this->paginateQuery($request, $q));
        }

        return response()->json($q->get());
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'project_id' => 'required|exists:projects,id',
            'subproject_id' => 'nullable|exists:subprojects,id',
            'vendor_id' => 'nullable|exists:vendors,id',
            'title' => 'required|string|max:255',
            'reference_number' => 'nullable|string|max:100',
            'due_date' => 'nullable|date',
            'quoted_amount' => 'nullable|numeric|min:0',
            'status' => 'nullable|in:draft,submitted,won,lost',
            'notes' => 'nullable|string',
        ]);
        $bid = Bid::create([...$data, 'created_by' => $request->user()->id]);
        return response()->json($bid, 201);
    }

    public function update(Request $request, Bid $bid)
    {
        $data = $request->validate([
            'title' => 'required|string|max:255',
            'quoted_amount' => 'nullable|numeric|min:0',
            'status' => 'nullable|in:draft,submitted,won,lost',
            'notes' => 'nullable|string',
        ]);
        $bid->update($data);
        return response()->json($bid);
    }

    public function destroy(Bid $bid)
    {
        $bid->delete();
        return response()->json(['message' => 'Deleted']);
    }
}
