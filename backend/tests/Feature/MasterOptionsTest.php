<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Settings\Models\MasterOption;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MasterOptionsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actingAs(User::factory()->create(['user_type' => 'admin']), 'sanctum');
    }

    public function test_changing_a_rate_changes_its_name_too(): void
    {
        $id = $this->add(['type' => 'gst_rate', 'label' => '7', 'value' => 7])->assertCreated()->assertJsonPath('label', '7%')->json('id');

        $this->putJson("/api/settings/options/{$id}", ['label' => '7%', 'value' => 9])->assertOk()->assertJsonPath('label', '9%');
        $this->putJson("/api/settings/options/{$id}", ['label' => '9%', 'value' => 0])->assertOk()->assertJsonPath('label', '0%');
        $this->putJson("/api/settings/options/{$id}", ['label' => '0%', 'value' => 2.5])->assertOk()->assertJsonPath('label', '2.5%');
    }

    public function test_a_name_can_be_used_once_per_list(): void
    {
        $this->add(['type' => 'unit', 'label' => 'Sqm']);
        $id = $this->add(['type' => 'unit', 'label' => 'Cum'])->json('id');
        $this->add(['type' => 'location', 'label' => 'Pune']);

        $this->putJson("/api/settings/options/{$id}", ['label' => 'Sqm'])->assertUnprocessable()->assertJsonValidationErrors(['label' => 'already in this list']);
        $this->putJson("/api/settings/options/{$id}", ['label' => 'Cum', 'is_active' => false])->assertOk();
        $this->putJson("/api/settings/options/{$id}", ['label' => 'Pune'])->assertOk();
        $this->assertSame(['Pune', 'Sqm'], MasterOption::where('type', 'unit')->orderBy('label')->pluck('label')->all());
    }

    private function add(array $option)
    {
        return $this->postJson('/api/settings/options', $option);
    }
}
