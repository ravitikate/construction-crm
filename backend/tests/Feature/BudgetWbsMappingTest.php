<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\ActivityLog;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Subproject;
use App\Models\User;
use App\Modules\Billing\Models\Budget;
use App\Modules\Settings\Models\MasterOption;
use App\Modules\Settings\Models\WbsCode;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class BudgetWbsMappingTest extends TestCase
{
    use RefreshDatabase;

    private Subproject $tower;

    private MasterOption $earthWork;

    protected function setUp(): void
    {
        parent::setUp();

        $this->actingAs(User::create([
            'name' => 'Test Admin',
            'email' => 'budget-wbs@example.test',
            'password' => bcrypt('password'),
            'user_type' => 'admin',
        ]), 'sanctum');

        $project = Project::create(['name' => 'Test Project', 'short_code' => 'TEST']);
        $this->tower = Subproject::create(['project_id' => $project->id, 'name' => 'Test Tower']);
        $this->earthWork = MasterOption::create(['type' => 'budget_head', 'label' => 'Earth Work']);

        WbsCode::create([
            'subproject_id' => $this->tower->id,
            'code' => 'TEST-BLDG-1',
            'budget_head_id' => $this->earthWork->id,
        ]);
    }

    public function test_budget_excel_parse_rejects_wbs_that_belongs_to_a_different_budget_head(): void
    {
        $file = UploadedFile::fake()->createWithContent(
            'budget.csv',
            "Budget Head,WBS,Amount,Type\nRCC Work,TEST-BLDG-1,1000,Building\n",
        );

        $this->postJson('/api/budgets/parse', [
            'file' => $file,
            'subproject_id' => $this->tower->id,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('items')
            ->assertJsonPath('errors.items.0', 'Row 1 WBS "TEST-BLDG-1" belongs to Budget Head "Earth Work", not "RCC Work".');
    }

    public function test_budget_excel_parse_accepts_wbs_for_its_matching_budget_head(): void
    {
        $file = UploadedFile::fake()->createWithContent(
            'budget.csv',
            "Budget Head,WBS,Amount,Type\nEarth Work,TEST-BLDG-1,1000,Building\n",
        );

        $this->postJson('/api/budgets/parse', [
            'file' => $file,
            'subproject_id' => $this->tower->id,
        ])->assertOk()
            ->assertJsonPath('count', 1)
            ->assertJsonPath('items.0.budget_head', 'Earth Work')
            ->assertJsonPath('items.0.wbs_code', 'TEST-BLDG-1');
    }

    public function test_budget_creators_can_add_main_wbs_but_not_child_codes(): void
    {
        $rcc = MasterOption::create(['type' => 'budget_head', 'label' => 'RCC Work']);
        DB::table('subproject_budget_heads')->insert([
            'subproject_id' => $this->tower->id,
            'budget_head_id' => $rcc->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $role = Role::create(['name' => 'Budget Creator', 'slug' => 'budget-creator']);
        $permission = Permission::create([
            'module' => 'budgets',
            'action' => 'create',
            'label' => 'Create budgets',
            'description' => 'Create budgets.',
        ]);
        $role->permissions()->attach($permission);
        $this->actingAs(User::create([
            'name' => 'Budget Creator',
            'email' => 'budget-creator@example.test',
            'password' => bcrypt('password'),
            'role_id' => $role->id,
            'user_type' => 'employee',
        ]), 'sanctum');

        $this->postJson('/api/settings/wbs/main', [
            'subproject_id' => $this->tower->id,
            'code' => 'TEST-BLDG-2',
            'budget_head_id' => $rcc->id,
        ])->assertCreated();

        $this->postJson('/api/settings/wbs/main', [
            'subproject_id' => $this->tower->id,
            'code' => 'TEST-BLDG-2.1',
            'budget_head_id' => $rcc->id,
            'description' => 'Child code',
        ])->assertUnprocessable()->assertJsonValidationErrors('code');
    }

    public function test_a_tower_cannot_get_a_duplicate_budget_and_existing_budget_can_be_edited(): void
    {
        $payload = [
        'project_id' => $this->tower->project_id,
        'subproject_id' => $this->tower->id,
        'title' => 'Initial Budget',
        'items' => [[
            'budget_head' => $this->earthWork->label,
            'wbs_code' => 'TEST-BLDG-1',
            'amount' => 1000,
            'type' => 'Building',
        ]],
        ];

        $budget = $this->postJson('/api/budgets', $payload)->assertCreated();
        $budgetId = $budget->json('id');

        $this->postJson('/api/budgets', [...$payload, 'title' => 'Duplicate Budget'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('subproject_id');

        $this->putJson("/api/budgets/{$budgetId}", [
        'title' => 'Updated Budget',
        'items' => $payload['items'],
        ])->assertOk()->assertJsonPath('title', 'Updated Budget');

        $this->assertSame(1, Budget::where('subproject_id', $this->tower->id)->count());
    }

    public function test_validated_budget_can_be_replaced_and_old_version_is_retained(): void
    {
        $item = [
            'budget_head' => $this->earthWork->label,
            'wbs_code' => 'TEST-BLDG-1',
            'amount' => 1000,
            'type' => 'Building',
        ];
        $first = $this->postJson('/api/budgets', [
            'project_id' => $this->tower->project_id,
            'subproject_id' => $this->tower->id,
            'title' => 'Original Budget',
            'items' => [$item],
        ])->assertCreated();
        $firstId = $first->json('id');

        $this->patchJson("/api/budgets/{$firstId}/status", ['status' => 'validated'])->assertOk();

        $second = $this->postJson('/api/budgets', [
            'project_id' => $this->tower->project_id,
            'subproject_id' => $this->tower->id,
            'title' => 'Revised Budget',
            'items' => [$item],
        ])->assertCreated();
        $secondId = $second->json('id');
        $this->assertDatabaseHas('budgets', ['id' => $firstId, 'status' => 'validated']);

        $this->patchJson("/api/budgets/{$secondId}/status", ['status' => 'validated'])->assertOk();

        $this->assertDatabaseHas('budgets', ['id' => $firstId, 'status' => 'superseded']);
        $this->assertDatabaseHas('budgets', ['id' => $secondId, 'status' => 'validated']);
        $this->assertDatabaseHas('budget_items', ['budget_id' => $firstId, 'wbs_code' => 'TEST-BLDG-1']);
        $this->assertDatabaseHas('activity_logs', [
            'action' => 'budget.superseded',
            'subject_type' => 'Budget',
            'subject_id' => $firstId,
        ]);

        $this->patchJson("/api/budgets/{$secondId}/status", ['status' => 'draft'])->assertOk();
        $this->assertDatabaseHas('budgets', ['id' => $firstId, 'status' => 'validated']);
        $this->assertDatabaseHas('budgets', ['id' => $secondId, 'status' => 'draft']);
    }
}
