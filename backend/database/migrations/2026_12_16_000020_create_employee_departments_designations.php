<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up():void {
  Schema::create('departments',function(Blueprint $t){$t->id();$t->string('name')->unique();$t->boolean('is_active')->default(true);$t->timestamps();});
  Schema::create('designations',function(Blueprint $t){$t->id();$t->string('name')->unique();$t->boolean('is_active')->default(true);$t->timestamps();});
  Schema::table('users',function(Blueprint $t){$t->string('email')->nullable()->change();$t->foreignId('department_id')->nullable()->after('can_instance_debit')->constrained('departments')->nullOnDelete();$t->foreignId('designation_id')->nullable()->after('department_id')->constrained('designations')->nullOnDelete();});
 }
 public function down():void {Schema::table('users',function(Blueprint $t){$t->dropConstrainedForeignId('designation_id');$t->dropConstrainedForeignId('department_id');});Schema::dropIfExists('designations');Schema::dropIfExists('departments');}
};
