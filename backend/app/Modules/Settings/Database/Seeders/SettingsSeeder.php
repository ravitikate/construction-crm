<?php

namespace App\Modules\Settings\Database\Seeders;

use App\Modules\Settings\Models\MasterOption;
use App\Modules\Settings\Models\EmailTemplate;
use Illuminate\Database\Seeder;

/**
 * Settings module seed: dropdown masters.
 *  location, unit, gst_rate, retention_rate        (round 2)
 *  billing_cycle, payment_cycle, category, category_type,
 *  debit_head, bill_status                          (round 3)
 *  budget_head
 */
class SettingsSeeder extends Seeder
{
    public function run(): void
    {
        foreach (EmailTemplate::DEFAULTS as $template) {
            EmailTemplate::firstOrCreate(['event_key' => $template['event_key']], $template);
        }

        $masters = [
            'location' => ['Pimpri, Pune', 'Mundhwa, Pune', 'Hinjewadi, Pune', 'Wakad, Pune', 'Baner, Pune'],
            'unit' => ['Cum', 'Sqm', 'Sqft', 'MT', 'RM', 'Nos', 'Ltr', 'Kg', 'Month', 'Job'],
            'gst_rate' => ['0' => 0, '5' => 5, '12' => 12, '18' => 18, '28' => 28],
            'retention_rate' => ['0' => 0, '2.5' => 2.5, '3' => 3, '5' => 5, '7.5' => 7.5, '10' => 10],
            'tds_rate' => ['0' => 0, '1' => 1, '2' => 2, '5' => 5, '10' => 10],
            'billing_cycle' => ['Monthly', 'Fortnightly', 'Weekly', 'Milestone-wise', 'On completion'],
            'payment_cycle' => ['15 days', '30 days', '45 days', '60 days', '90 days'],
            'debit_head' => ['Steel', 'Cement', 'Electricity', 'Safety', 'Quality', 'Housekeeping', 'Poor Performance', 'Other'],
            'bill_status' => ['Unapproved', 'Partially Paid', 'Paid'],
            'budget_head' => ['Earth Work', 'RCC & Steel Structure Work', 'Reinforcement Steel', 'Masonry Work', 'Plaster Work'],
            'building_type' => ['Residential', 'Commercial', 'Mixed-Use', 'Industrial'],
            'construction_type' => ['Conventional', 'Mivan / Aluminium Formwork', 'Precast', 'Composite'],
        ];
        foreach ($masters as $type => $labels) {
            $i = 0;
            foreach ($labels as $label => $value) {
                if (in_array($type, MasterOption::PERCENT_TYPES, true)) {
                    $text = (string) $label.'%';
                } else {
                    $text = (string) $value;
                    $value = null;
                }
                MasterOption::firstOrCreate(
                    ['type' => $type, 'label' => $text],
                    ['value' => $value, 'is_active' => true, 'sort_order' => ++$i]
                );
            }
        }

        // Category (contractor | consultant) and Category type (material | labour | material_labour)
        // — label is shown in the dropdown; meta holds the machine value stored on the WO/PO.
        foreach ([
            ['contractor', 'Contractor'],
            ['consultant', 'Consultant'],
        ] as $i => [$meta, $label]) {
            MasterOption::firstOrCreate(
                ['type' => 'category', 'label' => $label],
                ['meta' => $meta, 'is_active' => true, 'sort_order' => $i + 1]
            );
        }
        foreach ([
            ['material', 'Material'],
            ['labour', 'Labour'],
            ['material_labour', 'Material + Labour'],
        ] as $i => [$meta, $label]) {
            MasterOption::firstOrCreate(
                ['type' => 'category_type', 'label' => $label],
                ['meta' => $meta, 'is_active' => true, 'sort_order' => $i + 1]
            );
        }
    }
}
