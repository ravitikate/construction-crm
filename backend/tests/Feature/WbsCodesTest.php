<?php

namespace Tests\Feature;

use App\Models\Subproject;
use App\Models\User;
use App\Modules\Billing\Models\Budget;
use App\Modules\Settings\Models\MasterOption;
use App\Modules\Settings\Models\WbsCode;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WbsCodesTest extends TestCase
{
    use RefreshDatabase;

    /** A demo tower with no budgets or orders, and one that has all of them. */
    private Subproject $emptyTower;

    private Subproject $usedTower;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->emptyTower = Subproject::where('name', 'Tower 5')->firstOrFail();
        $this->usedTower = Subproject::where('name', 'Tower 1')->firstOrFail();
        $this->actingAs(User::where('username', 'admin')->firstOrFail(), 'sanctum');
    }

    public function test_heads_get_wbs_codes_that_nest_to_any_depth(): void
    {
        $earthWork = $this->postJson('/api/settings/options', ['type' => 'budget_head', 'label' => 'Earth Work'])->json('id');
        $rcc = $this->postJson('/api/settings/options', ['type' => 'budget_head', 'label' => 'RCC & Steel Structure Work'])->json('id');

        $this->addTop('PL0001-Bldg-2', $rcc)->assertCreated();
        $this->addTop('PL0001-Bldg-1', $earthWork)->assertCreated();
        foreach ([
            'PL0001-Bldg-1.2' => 'kmn', 'PL0001-Bldg-1.1' => 'xyz', 'PL0001-Bldg-1.10' => 'last',
            'PL0001-Bldg-1.1.2' => 'xyz', 'PL0001-Bldg-1.1.1' => 'pqr', 'PL0001-Bldg-1.1.2.1' => 'jkdn',
            'PL0001-Bldg-1.2.1' => 'pqr',
        ] as $code => $description) {
            $this->addChild($code, $description)->assertCreated();
        }

        $this->assertSame([
            [0, 'PL0001-Bldg-1', 'Earth Work', null],
            [1, 'PL0001-Bldg-1.1', 'xyz', 'PL0001-Bldg-1'],
            [2, 'PL0001-Bldg-1.1.1', 'pqr', 'PL0001-Bldg-1.1'],
            [2, 'PL0001-Bldg-1.1.2', 'xyz', 'PL0001-Bldg-1.1'],
            [3, 'PL0001-Bldg-1.1.2.1', 'jkdn', 'PL0001-Bldg-1.1.2'],
            [1, 'PL0001-Bldg-1.2', 'kmn', 'PL0001-Bldg-1'],
            [2, 'PL0001-Bldg-1.2.1', 'pqr', 'PL0001-Bldg-1.2'],
            [1, 'PL0001-Bldg-1.10', 'last', 'PL0001-Bldg-1'],
            [0, 'PL0001-Bldg-2', 'RCC & Steel Structure Work', null],
        ], $this->tree($this->emptyTower));
    }

    public function test_a_code_must_be_new_well_formed_and_named(): void
    {
        $head = $this->headId('Earth Work');
        $this->addTop('PL0001-Bldg-1', null)->assertUnprocessable()->assertJsonValidationErrors('budget_head_id');
        $this->addTop('PL0001-Bldg-1', $this->optionId('unit'))->assertUnprocessable()->assertJsonValidationErrors('budget_head_id');
        $this->addTop('PL0001-Bldg-1', $head)->assertCreated();

        $this->addTop('pl0001 - bldg-1', $head)->assertUnprocessable()->assertJsonValidationErrors(['code' => 'already exists']);
        $this->addTop('PL0001-Bldg-1.1', $head)->assertUnprocessable()->assertJsonValidationErrors(['description' => 'falls under PL0001-Bldg-1']);
        foreach (['PL0001-Bldg-1.', 'PL0001-Bldg-1..1', '.1', ''] as $malformed) {
            $this->addChild($malformed, 'xyz')->assertUnprocessable()->assertJsonValidationErrors('code');
        }

        // The same code is free in another tower.
        $this->postJson('/api/settings/wbs', ['subproject_id' => $this->usedTower->id, 'code' => 'PL0001-Bldg-1', 'budget_head_id' => $head])->assertCreated();
    }

    public function test_changing_a_code_changes_the_codes_below_it(): void
    {
        $id = $this->addTop('PL0001-Bldg-1', $this->headId('Earth Work'))->json('id');
        $this->addTop('PL0001-Bldg-10', $this->headId('Plaster Work'));
        $this->addChild('PL0001-Bldg-1.1', 'xyz');
        $this->addChild('PL0001-Bldg-1.1.1', 'pqr');

        $this->putJson("/api/settings/wbs/{$id}", ['code' => 'PL0001-Bldg-10', 'budget_head_id' => $this->headId('Earth Work')])
            ->assertUnprocessable()->assertJsonValidationErrors(['code' => 'already exists']);

        // PL0001-Bldg-1.1 → PL0001-Bldg-1.1.1 lands on a code that is itself being renamed, and back again.
        foreach (['PL0001-Bldg-7', 'PL0001-Bldg-7.1', 'PL0001-Bldg-7'] as $code) {
            $this->putJson("/api/settings/wbs/{$id}", ['code' => $code, 'budget_head_id' => $this->headId('Earth Work')])->assertOk();
            $this->assertSame([$code, "{$code}.1", "{$code}.1.1", 'PL0001-Bldg-10'], array_column($this->tree($this->emptyTower), 1));
        }
    }

    public function test_deleting_a_code_deletes_the_codes_below_it(): void
    {
        $id = $this->addTop('PL0001-Bldg-1', $this->headId('Earth Work'))->json('id');
        $this->addTop('PL0001-Bldg-10', $this->headId('Plaster Work'));
        $this->addChild('PL0001-Bldg-1.1', 'xyz');
        $this->addChild('PL0001-Bldg-1.1.1', 'pqr');

        $this->deleteJson("/api/settings/wbs/{$id}")->assertOk();

        $this->assertSame(['PL0001-Bldg-10'], array_column($this->tree($this->emptyTower), 1));
    }

    public function test_codes_already_in_use_can_be_added_in_one_go(): void
    {
        MasterOption::where('type', 'budget_head')->where('label', 'Plaster Work')->delete();
        MasterOption::where('type', 'budget_head')->where('label', 'Earth Work')->update(['label' => 'EARTH WORK']);
        $unlisted = $this->getJson("/api/settings/wbs?subproject_id={$this->usedTower->id}")->assertOk()->json('unlisted');

        $this->postJson('/api/settings/wbs/add-used', ['subproject_id' => $this->usedTower->id])
            ->assertOk()->assertJsonPath('added', $unlisted);

        $tree = $this->tree($this->usedTower);
        $this->assertCount($unlisted, $tree);
        $this->assertSame([0, 'PL0001-Bldg-1', 'EARTH WORK', null], $tree[0]);
        $this->assertSame([1, 'PL0001-Bldg-1.1', 'PL0001-Bldg-1'], [$tree[1][0], $tree[1][1], $tree[1][3]]);
        $this->assertContains([0, 'PL0001-Bldg-5', 'Plaster Work', null], $tree);
        $this->assertSame(0, $this->getJson("/api/settings/wbs?subproject_id={$this->usedTower->id}")->json('unlisted'));
        $this->assertSame(
            Budget::where('subproject_id', $this->usedTower->id)->firstOrFail()->items()->count(),
            collect($tree)->where(0, 0)->count()
        );
    }

    public function test_a_code_in_use_keeps_its_code_but_can_change_head(): void
    {
        $this->postJson('/api/settings/wbs/add-used', ['subproject_id' => $this->usedTower->id])->assertOk();
        $top = WbsCode::where('code', 'PL0001-Bldg-1')->firstOrFail();
        $masonry = $this->headId('Masonry Work');

        $this->deleteJson("/api/settings/wbs/{$top->id}")->assertUnprocessable()->assertJsonValidationErrors(['code' => 'Budget, Work order, Purchase order']);
        $this->putJson("/api/settings/wbs/{$top->id}", ['code' => 'PL0001-Bldg-9', 'budget_head_id' => $masonry])->assertUnprocessable();
        $this->putJson("/api/settings/wbs/{$top->id}", ['code' => 'PL0001-Bldg-1', 'budget_head_id' => $masonry])->assertOk();
        $this->assertSame([0, 'PL0001-Bldg-1', 'Masonry Work', null], $this->tree($this->usedTower)[0]);

        // A sub-code nobody uses yet stays editable, even below a code in use.
        $spare = $this->postJson('/api/settings/wbs', ['subproject_id' => $this->usedTower->id, 'code' => 'PL0001-Bldg-1.99', 'description' => 'spare'])->assertCreated()->json('id');
        $this->deleteJson("/api/settings/wbs/{$spare}")->assertOk();
    }

    public function test_a_head_with_wbs_codes_cannot_be_deleted(): void
    {
        $head = $this->headId('Earth Work');
        $ids = [$this->addTop('PL0001-Bldg-1', $head)->json('id')];
        $this->emptyTower = Subproject::where('name', 'Development')->firstOrFail();
        $ids[] = $this->addTop('PL0001-Bldg-1', $head)->json('id');

        $this->deleteJson("/api/settings/options/{$head}")->assertUnprocessable()
            ->assertJsonPath('message', "Earth Work has WBS codes (PL0001-Bldg-1), so it can't be deleted. Hide it instead.");
        foreach ($ids as $id) {
            $this->deleteJson("/api/settings/wbs/{$id}")->assertOk();
        }
        $this->deleteJson("/api/settings/options/{$head}")->assertOk();
    }

    public function test_only_masters_managers_change_codes_but_order_makers_can_read_them(): void
    {
        $url = "/api/settings/wbs?subproject_id={$this->emptyTower->id}";
        $head = $this->headId('Earth Work');

        $this->actingAs(User::where('username', 'priya')->firstOrFail(), 'sanctum');
        $this->getJson($url)->assertOk();
        $this->addTop('PL0001-Bldg-1', $head)->assertForbidden();
        $main = $this->postJson('/api/settings/wbs/main', [
            'subproject_id' => $this->emptyTower->id,
            'code' => 'PL0001-Bldg-1',
            'budget_head_id' => $head,
        ])->assertCreated();
        $this->postJson('/api/settings/wbs/main', [
            'subproject_id' => $this->emptyTower->id,
            'code' => 'PL0001-Bldg-1.1',
            'budget_head_id' => $head,
            'description' => 'Child code',
        ])->assertUnprocessable()->assertJsonValidationErrors('code');
        $this->deleteJson("/api/settings/wbs/{$main->json('id')}")->assertForbidden();
        $this->postJson('/api/settings/wbs/add-used', ['subproject_id' => $this->usedTower->id])->assertForbidden();

        $this->actingAs(User::where('username', 'vendor')->firstOrFail(), 'sanctum');
        $this->getJson($url)->assertForbidden();
    }

    private function addTop(string $code, ?int $headId)
    {
        return $this->postJson('/api/settings/wbs', ['subproject_id' => $this->emptyTower->id, 'code' => $code, 'budget_head_id' => $headId]);
    }

    private function addChild(string $code, string $description)
    {
        return $this->postJson('/api/settings/wbs', ['subproject_id' => $this->emptyTower->id, 'code' => $code, 'description' => $description]);
    }

    private function headId(string $label): int
    {
        return MasterOption::where('type', 'budget_head')->where('label', $label)->firstOrFail()->id;
    }

    private function optionId(string $type): int
    {
        return MasterOption::where('type', $type)->firstOrFail()->id;
    }

    /** The tower's codes as [depth, code, head or description, parent code]. */
    private function tree(Subproject $tower): array
    {
        $codes = $this->getJson("/api/settings/wbs?subproject_id={$tower->id}")->assertOk()->json('codes');
        $byId = array_column($codes, 'code', 'id');

        return array_map(fn ($row) => [$row['depth'], $row['code'], $row['description'] ?? $row['head'], $byId[$row['parent_id']] ?? null], $codes);
    }
}
