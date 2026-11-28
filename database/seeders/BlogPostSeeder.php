<?php

namespace Database\Seeders;

use App\Models\BlogPost;
use Illuminate\Database\Seeder;

class BlogPostSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Create some sample published blog posts
        BlogPost::factory(15)->published()->create();

        // Create some featured posts
        BlogPost::factory(3)->featured()->published()->create();

        // Create some draft posts
        BlogPost::factory(5)->draft()->create();
    }
}
