<?php
namespace App\Http\Controllers;
use App\Models\Department;
use App\Models\Designation;
use Illuminate\Http\Request;
class EmployeeDirectoryController extends Controller
{
 public function departments(){return Department::where('is_active',true)->orderBy('name')->get();}
 public function designations(){return Designation::where('is_active',true)->orderBy('name')->get();}
 public function addDepartment(Request $r){$d=$r->validate(['name'=>'required|string|max:120|unique:departments,name']);return response()->json(Department::create($d),201);}
 public function addDesignation(Request $r){$d=$r->validate(['name'=>'required|string|max:120|unique:designations,name']);return response()->json(Designation::create($d),201);}
}
