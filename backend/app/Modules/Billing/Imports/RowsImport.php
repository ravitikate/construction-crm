<?php

namespace App\Modules\Billing\Imports;

use Maatwebsite\Excel\Concerns\ToArray;

/**
 * Plain row reader: the Excel::toArray() call returns the sheet rows directly;
 * the concern callback is a no-op placeholder required by the library.
 */
class RowsImport implements ToArray
{
    public function array(array $array): void
    {
        // rows are returned by Excel::toArray(); nothing to handle here
    }
}
