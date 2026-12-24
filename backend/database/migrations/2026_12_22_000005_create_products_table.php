<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('code', 50)->nullable()->unique();
            $table->string('category', 100)->nullable();
            $table->string('unit', 50)->nullable();
            $table->decimal('default_rate', 14, 2)->default(0);
            $table->string('hsn_code', 50)->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
            $table->index(['is_active', 'name'], 'idx_products_active_name');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};
