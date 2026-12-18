<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Models\Subproject;
use App\Support\ModuleHooks;
use Illuminate\Http\Request;

/**
 * Dashboard — core stats always work. Optional modules (billing, …) plug their
 * figures in through ModuleHooks, so this controller never imports module code.
 * When a module is disabled its numbers simply stay at zero / empty arrays.
 */
class DashboardController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();

        if ($user->user_type === 'vendor') {
            return $this->vendorDashboard($user);
        }

        $stats = [
            'projects' => Project::count(),
            'subprojects' => Subproject::count(),
            'budgets' => 0, 'budget_value' => 0,
            'work_orders' => 0, 'work_order_value' => 0,
            'bills_total' => 0, 'bills_in_approval' => 0, 'bills_approved' => 0, 'bills_rejected' => 0,
            'net_payable' => 0, 'paid_amount' => 0,
            'pending_approvals' => 0,
        ];

        $payload = ModuleHooks::run('dashboard.stats', ['stats' => $stats, 'user' => $user], ['stats' => $stats, 'user' => $user]);
        $stats = $payload['stats'];

        return response()->json([
            'stats' => $stats,
            'pending_approvals' => ModuleHooks::run('dashboard.pending_approvals', $user, []),
            'recent_bills' => ModuleHooks::run('dashboard.recent_bills', $user, []),
            'status_breakdown' => ModuleHooks::run('dashboard.status_breakdown', $user, []),
        ]);
    }

    private function vendorDashboard($user)
    {
        $stats = [
            'work_orders' => 0, 'work_order_value' => 0,
            'bills_total' => 0, 'bills_in_approval' => 0, 'bills_approved' => 0, 'bills_rejected' => 0,
            'net_payable' => 0,
        ];

        $payload = ModuleHooks::run('dashboard.vendor_stats', ['stats' => $stats, 'user' => $user], ['stats' => $stats, 'user' => $user]);

        return response()->json([
            'stats' => $payload['stats'],
            'recent_bills' => ModuleHooks::run('dashboard.vendor_recent_bills', $user, []),
        ]);
    }
}
