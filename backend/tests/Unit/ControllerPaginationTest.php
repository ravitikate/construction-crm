<?php

namespace Tests\Unit;

use App\Http\Controllers\Controller;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ControllerPaginationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Schema::create('pagination_test_rows', function (Blueprint $table) {
            $table->id();
            $table->string('name');
        });
        DB::table('pagination_test_rows')->insert([
            ['name' => 'First'],
            ['name' => 'Second'],
            ['name' => 'Third'],
        ]);
    }

    protected function tearDown(): void
    {
        Schema::dropIfExists('pagination_test_rows');

        parent::tearDown();
    }

    public function test_paginated_requests_use_simple_pagination_and_retain_query_filters(): void
    {
        $paginator = (new PaginationControllerHarness())->paginate(
            Request::create('/items', 'GET', ['page' => 1, 'per_page' => 2, 'search' => 'First']),
            DB::table('pagination_test_rows')->orderBy('id'),
        );

        $this->assertSame(2, $paginator->perPage());
        $this->assertTrue($paginator->hasMorePages());
        $this->assertSame('First', $paginator->getCollection()->first()->name);
        $this->assertStringContainsString('search=First', $paginator->nextPageUrl());
    }

    public function test_page_size_is_bounded_and_lists_are_paginated_by_default(): void
    {
        $controller = new PaginationControllerHarness();

        $maximum = $controller->paginate(
            Request::create('/items', 'GET', ['per_page' => 500]),
            DB::table('pagination_test_rows'),
        );
        $minimum = $controller->paginate(
            Request::create('/items', 'GET', ['per_page' => 0]),
            DB::table('pagination_test_rows'),
        );

        $this->assertSame(100, $maximum->perPage());
        $this->assertSame(1, $minimum->perPage());
        $this->assertTrue($controller->usesPagination(Request::create('/items', 'GET')));
        $this->assertTrue($controller->usesPagination(Request::create('/items', 'GET', ['page' => 1])));
    }

    public function test_default_list_page_is_bounded(): void
    {
        DB::table('pagination_test_rows')->insert(array_fill(0, 52, ['name' => 'Additional']));
        $paginator = (new PaginationControllerHarness())->paginate(
            Request::create('/items', 'GET'),
            DB::table('pagination_test_rows')->orderBy('id'),
        );

        $this->assertSame(50, $paginator->perPage());
        $this->assertCount(50, $paginator->items());
        $this->assertTrue($paginator->hasMorePages());
    }
}

class PaginationControllerHarness extends Controller
{
    public function paginate(Request $request, $query)
    {
        return $this->paginateQuery($request, $query);
    }

    public function usesPagination(Request $request): bool
    {
        return $this->shouldPaginate($request);
    }
}
