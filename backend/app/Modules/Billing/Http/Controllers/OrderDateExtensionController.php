<?php

namespace App\Modules\Billing\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Billing\Models\OrderDateExtensionRequest;
use App\Modules\Billing\Models\WorkOrder;
use App\Modules\Purchase\Models\PurchaseOrder;
use App\Services\ActivityLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OrderDateExtensionController extends Controller
{
    public function index(Request $request)
    {
        $q = OrderDateExtensionRequest::with(['requester:id,name,user_type', 'reviewer:id,name'])
            ->latest('id');

        if ($request->filled('order_type')) {
            $q->where('order_type', $request->order_type);
        }
        if ($request->filled('order_id')) {
            $q->where('order_id', (int) $request->order_id);
        }
        if ($request->filled('status')) {
            $q->where('status', $request->status);
        }

        // Vendors can only view extension requests for their own orders.
        $user = $request->user();
        if ($user && $user->user_type === 'vendor') {
            if ($request->filled('order_type') && $request->filled('order_id')) {
                $order = $this->findOrder($request->order_type, (int) $request->order_id);
                abort_if((int) $order->vendor_id !== (int) $user->vendor_id, 403, 'Not allowed.');
            } else {
                $q->where('requested_by', $user->id);
            }
        }

        return response()->json($q->get()->map(fn ($r) => $this->present($r)));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'order_type' => 'required|in:work_order,purchase_order',
            'order_id' => 'required|integer|min:1',
            'requested_expected_date' => 'required|date|after_or_equal:today',
            'reason' => 'required|string|max:1000',
        ]);

        $order = $this->findOrder($data['order_type'], (int) $data['order_id']);
        $user = $request->user();

        if ($user->user_type === 'vendor' && (int) $order->vendor_id !== (int) $user->vendor_id) {
            abort(403, 'You can only request a date extension for your own orders.');
        }

        if ($order->status === 'closed' || $order->status === 'cancelled') {
            throw ValidationException::withMessages([
                'order_id' => 'Date extension cannot be requested on a closed or cancelled order.',
            ]);
        }

        if ($order->expected_date && $data['requested_expected_date'] <= $order->expected_date->toDateString()) {
            throw ValidationException::withMessages([
                'requested_expected_date' => sprintf(
                    'Requested date must be after the current expected date (%s).',
                    $order->expected_date->format('d M Y')
                ),
            ]);
        }

        $hasPending = OrderDateExtensionRequest::where('order_type', $data['order_type'])
            ->where('order_id', $order->id)
            ->where('status', 'pending')
            ->exists();

        if ($hasPending) {
            throw ValidationException::withMessages([
                'order_id' => 'A date extension request is already pending for this order.',
            ]);
        }

        $req = OrderDateExtensionRequest::create([
            'order_type' => $data['order_type'],
            'order_id' => $order->id,
            'current_expected_date' => $order->expected_date?->toDateString(),
            'requested_expected_date' => $data['requested_expected_date'],
            'reason' => trim($data['reason']),
            'status' => 'pending',
            'requested_by' => $user->id,
        ]);

        ActivityLogger::log(
            'order.extension_requested',
            "Date extension requested for {$order->order_number} to {$req->requested_expected_date->format('d M Y')}",
            $order
        );

        return response()->json($this->present($req->load(['requester:id,name,user_type', 'reviewer:id,name'])), 201);
    }

    public function act(Request $request, OrderDateExtensionRequest $extension)
    {
        $data = $request->validate([
            'action' => 'required|in:approve,reject',
            'review_note' => 'nullable|string|max:500',
        ]);

        $user = $request->user();
        if (! $this->canReview($user, $extension->order_type)) {
            abort(403, 'You do not have permission to review date extension requests.');
        }

        if ($extension->status !== 'pending') {
            throw ValidationException::withMessages([
                'action' => 'This extension request has already been reviewed.',
            ]);
        }

        $order = $this->findOrder($extension->order_type, (int) $extension->order_id);

        DB::transaction(function () use ($data, $extension, $order, $user) {
            $approved = $data['action'] === 'approve';
            $extension->update([
                'status' => $approved ? 'approved' : 'rejected',
                'reviewed_by' => $user->id,
                'reviewed_at' => now(),
                'review_note' => $data['review_note'] ?? null,
            ]);

            if ($approved) {
                $order->update(['expected_date' => $extension->requested_expected_date->toDateString()]);
            }

            ActivityLogger::log(
                $approved ? 'order.extension_approved' : 'order.extension_rejected',
                sprintf(
                    'Date extension %s for %s (to %s)',
                    $approved ? 'approved' : 'rejected',
                    $order->order_number,
                    $extension->requested_expected_date->format('d M Y')
                ),
                $order
            );
        });

        return response()->json($this->present($extension->fresh(['requester:id,name,user_type', 'reviewer:id,name'])));
    }

    private function findOrder(string $type, int $id)
    {
        if ($type === 'work_order') {
            return WorkOrder::findOrFail($id);
        }
        return PurchaseOrder::findOrFail($id);
    }

    private function canReview($user, string $orderType): bool
    {
        if (! $user || $user->user_type === 'vendor') {
            return false;
        }
        if ($user->is_admin) {
            return true;
        }
        $module = $orderType === 'work_order' ? 'work_orders' : 'purchase_orders';
        return $user->hasPermission($module, 'validate') || $user->hasPermission($module, 'edit');
    }

    private function present(OrderDateExtensionRequest $r): array
    {
        return [
            'id' => $r->id,
            'order_type' => $r->order_type,
            'order_id' => $r->order_id,
            'current_expected_date' => $r->current_expected_date?->toDateString(),
            'requested_expected_date' => $r->requested_expected_date?->toDateString(),
            'reason' => $r->reason,
            'status' => $r->status,
            'requested_by' => $r->requester ? ['id' => $r->requester->id, 'name' => $r->requester->name, 'user_type' => $r->requester->user_type] : null,
            'reviewed_by' => $r->reviewer ? ['id' => $r->reviewer->id, 'name' => $r->reviewer->name] : null,
            'reviewed_at' => $r->reviewed_at?->toIso8601String(),
            'review_note' => $r->review_note,
            'created_at' => $r->created_at?->toIso8601String(),
        ];
    }
}
