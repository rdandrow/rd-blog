<script setup lang="ts">
import PostCard from '@/components/blog/PostCard.vue';
import PublicHeader from '@/components/blog/PublicHeader.vue';
import SearchSidebar from '@/components/SearchSidebar.vue';
import { useSearchState } from '@/composables/useSearchState';
import type { Author, BlogPost, SearchFilters } from '@/types';
import { Head, Link } from '@inertiajs/vue3';

withDefaults(
    defineProps<{
        canRegister: boolean;
        posts?: BlogPost[];
        featured_posts?: BlogPost[];
        filters?: SearchFilters;
        availableTags?: string[];
        availableAuthors?: Author[];
    }>(),
    {
        canRegister: true,
        posts: () => [],
        featured_posts: () => [],
        filters: () => ({}),
        availableTags: () => [],
        availableAuthors: () => [],
    },
);

// Use search state composable
const { isSearchOpen, openSearch, closeSearch } = useSearchState();
</script>

<template>
    <Head title="Welcome">
        <link rel="preconnect" href="https://rsms.me/" />
        <link rel="stylesheet" href="https://rsms.me/inter/inter.css" />
    </Head>
    <div
        class="min-h-screen bg-[#FDFDFC] text-[#1b1b18] dark:bg-[#0a0a0a] dark:text-[#EDEDEC]"
    >
        <PublicHeader
            link-href="/blog"
            link-label="All Posts"
            :can-register="canRegister"
            @search="openSearch"
        />

        <!-- Hero Section -->
        <section class="py-12 lg:py-20">
            <div class="mx-auto max-w-7xl px-6">
                <div class="mb-16 text-center">
                    <h2 class="mb-6 text-4xl font-bold lg:text-6xl">
                        Curiously Testing
                    </h2>
                    <p
                        class="mx-auto max-w-2xl text-lg text-gray-600 lg:text-xl dark:text-gray-300"
                    >
                        Discover insights, tutorials, and stories from my
                        journey as a quality engineer.
                    </p>
                </div>

                <!-- Featured Posts -->
                <div
                    v-if="featured_posts && featured_posts.length > 0"
                    class="mb-16"
                >
                    <h3 class="mb-8 text-2xl font-bold">Featured Posts</h3>
                    <div class="grid gap-8 lg:grid-cols-2">
                        <PostCard
                            v-for="post in featured_posts"
                            :key="post.id"
                            v-memo="[post.id, post.title, post.featured_image]"
                            :post="post"
                            featured
                        />
                    </div>
                </div>

                <!-- Recent Posts -->
                <div v-if="posts && posts.length > 0">
                    <h3 class="mb-8 text-2xl font-bold">Recent Posts</h3>
                    <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                        <PostCard
                            v-for="post in posts"
                            :key="post.id"
                            v-memo="[post.id, post.title, post.featured_image]"
                            :post="post"
                        />
                    </div>
                </div>

                <!-- Call to Action -->
                <div
                    class="mt-16 rounded-lg bg-gray-50 py-12 text-center dark:bg-gray-800"
                >
                    <h3 class="mb-4 text-2xl font-bold">Want to see more?</h3>
                    <p class="mb-6 text-gray-600 dark:text-gray-300">
                        Explore all our blog posts and discover more great
                        content.
                    </p>
                    <Link
                        href="/blog"
                        class="inline-flex items-center rounded-md bg-blue-600 px-6 py-3 font-medium text-white transition-colors hover:bg-blue-700"
                    >
                        View All Posts
                        <svg
                            class="ml-2 h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M17 8l4 4m0 0l-4 4m4-4H3"
                            />
                        </svg>
                    </Link>
                </div>

                <!-- Empty State -->
                <div
                    v-if="
                        (!posts || posts.length === 0) &&
                        (!featured_posts || featured_posts.length === 0)
                    "
                    class="py-16 text-center"
                >
                    <div
                        class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800"
                    >
                        <svg
                            class="h-8 w-8 text-gray-400"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                            />
                        </svg>
                    </div>
                    <h3 class="mb-2 text-lg font-semibold">
                        No blog posts yet
                    </h3>
                    <p class="text-gray-600 dark:text-gray-300">
                        Check back soon for new content!
                    </p>
                </div>
            </div>
        </section>

        <!-- Footer -->
        <footer class="border-t border-[#19140035] py-8 dark:border-[#3E3E3A]">
            <div class="mx-auto max-w-7xl px-6 text-center">
                <p class="text-gray-600 dark:text-gray-300">
                    © 2025 Blog. Built with Laravel and Vue.js.
                </p>
            </div>
        </footer>

        <!-- Search Sidebar -->
        <SearchSidebar
            :is-open="isSearchOpen"
            :filters="filters"
            :available-tags="availableTags"
            :available-authors="availableAuthors"
            current-route="/"
            @close="closeSearch"
        />
    </div>
</template>

<!-- Line clamp utilities moved to global app.css for reusability -->
