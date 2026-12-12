<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Drop pg_stat_statements, which 2026_02_17_155710 enabled for the query-analysis
     * commands. Those commands are gone and nothing else reads it.
     */
    public function up(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return;
        }

        DB::statement('DROP EXTENSION IF EXISTS pg_stat_statements');
    }

    /**
     * Nothing to restore: the extension was optional, and the earlier migration only
     * installed it where the database user was allowed to.
     */
    public function down(): void
    {
        //
    }
};
