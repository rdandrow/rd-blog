<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Admin pages now need a verified email. Admins from before that (a promoted
     * member, for example) may never have verified, and must not be locked out.
     */
    public function up(): void
    {
        DB::table('users')
            ->whereIn('role', ['admin', 'master_admin'])
            ->whereNull('email_verified_at')
            ->update(['email_verified_at' => now()]);
    }

    /**
     * Nothing to undo: which rows were null isn't recorded.
     */
    public function down(): void {}
};
