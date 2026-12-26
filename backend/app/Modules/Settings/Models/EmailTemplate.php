<?php

namespace App\Modules\Settings\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

/**
 * Dynamic email template — one per notification event. The NotificationService
 * renders subject/body by replacing {{placeholders}} with live bill data, so
 * the right template is chosen automatically from the bill status.
 */
class EmailTemplate extends Model
{
    use BelongsToTenant;

    protected $fillable = ['tenant_id', 'event_key', 'label', 'subject', 'body', 'is_active'];

    protected $casts = ['is_active' => 'boolean'];

    /** Placeholders available in subject/body (rendered by NotificationService). */
    public const PLACEHOLDERS = [
        'bill_number' => 'Abstract / bill number',
        'ra_no' => 'RA bill number',
        'project' => 'Project name',
        'subproject' => 'Subproject / tower name',
        'vendor' => 'Vendor name',
        'amount' => 'Bill amount (gross)',
        'net_payable' => 'Net payable amount',
        'payment_amount' => 'Payment amount (this payment)',
        'balance' => 'Balance payable after payment',
        'approver' => 'Current approver name',
        'next_approver' => 'Next approver name',
        'actor' => 'Who performed the action',
        'remarks' => 'Remarks / rejection reason',
        'days_pending' => 'Days pending with the approver',
        'bill_url' => 'Link to the bill in Visioner One',
        'company' => 'Billing company name',
    ];

    /** Default templates seeded on install (admin can edit / reset them). */
    public const DEFAULTS = [
        [
            'event_key' => 'abstract_received',
            'label' => 'Abstract received (bill submitted)',
            'subject' => 'New abstract received — {{bill_number}} ({{project}})',
            'body' => "Dear {{approver}},\n\nA new abstract has been received and is awaiting your approval.\n\nBill: {{bill_number}} (RA {{ra_no}})\nProject: {{project}} / {{subproject}}\nVendor: {{vendor}}\nNet payable: ₹ {{net_payable}}\n\nPlease review and approve at the earliest.\n\nView bill: {{bill_url}}\n\n— Visioner One",
        ],
        [
            'event_key' => 'abstract_approved',
            'label' => 'Abstract approved — tax invoice requested',
            'subject' => 'Abstract approved — please submit tax invoice ({{bill_number}})',
            'body' => "Dear Vendor,\n\nThe abstract {{bill_number}} (RA {{ra_no}}) has been approved by {{actor}}. Please submit your tax invoice number and date to create the separate Bill for multi-level approval.\n\nProject: {{project}} / {{subproject}}\nNet payable: ₹ {{net_payable}}\n\nView abstract: {{bill_url}}\n\n— Visioner One",
        ],
        [
            'event_key' => 'approved_next',
            'label' => 'Approved — goes to next approver',
            'subject' => 'Approved by {{actor}} — now with {{next_approver}} ({{bill_number}})',
            'body' => "Dear {{next_approver}},\n\nBill {{bill_number}} (RA {{ra_no}}) has been approved by {{actor}} and is now awaiting your approval.\n\nProject: {{project}} / {{subproject}}\nVendor: {{vendor}}\nNet payable: ₹ {{net_payable}}\n\nView bill: {{bill_url}}\n\n— Visioner One",
        ],
        [
            'event_key' => 'approved_final',
            'label' => 'Fully approved — sent to Accounts for payment',
            'subject' => 'Bill fully approved — sent to Accounts ({{bill_number}})',
            'body' => "Dear Accounts Team,\n\nBill {{bill_number}} (RA {{ra_no}}) has received final approval from {{actor}} and is now with the Accounts department for payment.\n\nProject: {{project}} / {{subproject}}\nVendor: {{vendor}}\nNet payable: ₹ {{net_payable}}\n\nPlease verify debits and process the payment.\n\nView bill: {{bill_url}}\n\n— Visioner One",
        ],
        [
            'event_key' => 'rejected',
            'label' => 'Bill rejected',
            'subject' => 'Bill rejected — {{bill_number}} ({{project}})',
            'body' => "Dear Vendor,\n\nBill {{bill_number}} (RA {{ra_no}}) has been rejected by {{actor}}.\n\nProject: {{project}} / {{subproject}}\nReason: {{remarks}}\n\nPlease correct and resubmit.\n\nView bill: {{bill_url}}\n\n— Visioner One",
        ],
        [
            'event_key' => 'paid',
            'label' => 'Bill fully paid',
            'subject' => 'Payment completed — {{bill_number}} (₹ {{payment_amount}})',
            'body' => "Dear Vendor,\n\nWe are pleased to inform you that bill {{bill_number}} (RA {{ra_no}}) has been fully paid.\n\nProject: {{project}} / {{subproject}}\nAmount paid: ₹ {{payment_amount}}\nBalance: ₹ {{balance}}\n\nThank you for your work.\n\nView bill: {{bill_url}}\n\n— Visioner One",
        ],
        [
            'event_key' => 'partially_paid',
            'label' => 'Bill partly paid',
            'subject' => 'Part payment made — {{bill_number}} (₹ {{payment_amount}})',
            'body' => "Dear Vendor,\n\nA part payment has been made against bill {{bill_number}} (RA {{ra_no}}).\n\nProject: {{project}} / {{subproject}}\nAmount paid: ₹ {{payment_amount}}\nBalance payable: ₹ {{balance}}\n\nThe balance will be released shortly.\n\nView bill: {{bill_url}}\n\n— Visioner One",
        ],
        [
            'event_key' => 'invoice_received',
            'label' => 'Tax invoice received',
            'subject' => 'Tax invoice received — {{bill_number}} ({{project}})',
            'body' => "Dear Accounts Team,\n\nThe tax invoice for bill {{bill_number}} (RA {{ra_no}}) has been received from {{vendor}}.\n\nProject: {{project}} / {{subproject}}\nNet payable: ₹ {{net_payable}}\n\nPlease verify and process the payment.\n\nView bill: {{bill_url}}\n\n— Visioner One",
        ],
        [
            'event_key' => 'pending_reminder',
            'label' => 'Approval pending reminder (auto, after 2 days)',
            'subject' => 'Reminder: bill pending your approval — {{bill_number}} ({{days_pending}} days)',
            'body' => "Dear {{approver}},\n\nThis is an automatic reminder. Bill {{bill_number}} (RA {{ra_no}}) has been pending your approval for {{days_pending}} day(s).\n\nProject: {{project}} / {{subproject}}\nVendor: {{vendor}}\nNet payable: ₹ {{net_payable}}\n\nPlease approve or reject at the earliest.\n\nView bill: {{bill_url}}\n\n— Visioner One",
        ],
        [
            'event_key' => 'observation',
            'label' => 'Observation raised / message',
            'subject' => 'New observation on {{bill_number}} ({{project}})',
            'body' => "Dear {{approver}},\n\nA new observation has been raised on bill {{bill_number}} (RA {{ra_no}}).\n\nProject: {{project}} / {{subproject}}\nVendor: {{vendor}}\n\n{{remarks}}\n\nView bill: {{bill_url}}\n\n— Visioner One",
        ],
    ];
}
