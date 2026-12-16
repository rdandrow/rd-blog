<script setup lang="ts">
import BlogPagination from '@/components/blog/BlogPagination.vue';
import PostCard from '@/components/blog/PostCard.vue';
import PublicHeader from '@/components/blog/PublicHeader.vue';
import SearchSidebar from '@/components/SearchSidebar.vue';
import { useSearchState } from '@/composables/useSearchState';
import type {
    AppPageProps,
    Author,
    BlogPost,
    Paginated,
    SearchFilters,
} from '@/types';
import { Head, router, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';

interface BlogPageProps extends AppPageProps {
    posts: Paginated<BlogPost>;
    perPageOptions: number[];
    featured_posts: BlogPost[];
    filters?: SearchFilters;
    availableTags?: string[];
    availableAuthors?: Author[];
    canRegister?: boolean;
}

const page = usePage<BlogPageProps>();
const posts = computed(() => page.props.posts);
const featured_posts = computed(() => page.props.featured_posts);

// Computed properties with defaults for optional values
const filters = computed(() => page.props.filters ?? {});
const availableTags = computed(() => page.props.availableTags ?? []);
const availableAuthors = computed(() => page.props.availableAuthors ?? []);
const canRegister = computed(() => page.props.canRegister ?? true);

// The default per-page choice stays out of the URL
const perPageParams = (perPage: number): Record<string, number> =>
    perPage === page.props.perPageOptions[0] ? {} : { per_page: perPage };

const changePerPage = (perPage: number) => {
    router.get('/blog', { ...filters.value, ...perPageParams(perPage) });
};

const pageTitle = computed(() => 'Blog - Latest Articles & Insights');

// Use search state composable
const { isSearchOpen, openSearch, closeSearch } = useSearchState();
</script>

<template>
    <Head :title="pageTitle" />

    <div class="min-h-screen bg-background">
        <PublicHeader
            link-href="/"
            link-label="Home"
            :can-register="canRegister"
            @search="openSearch"
        />

        <!-- Hero Section -->
        <section class="bg-muted/50 py-16">
            <div class="container mx-auto px-4 text-center">
                <h2 class="mb-4 text-4xl font-bold text-foreground">
                    Curiously Testing
                </h2>
                <p class="mx-auto mb-8 max-w-2xl text-lg text-muted-foreground">
                    Discover insights, tutorials, and stories from my journey as
                    a quality engineer.
                </p>
            </div>
        </section>

        <!-- Featured Posts -->
        <section v-if="featured_posts.length > 0" class="py-16">
            <div class="container mx-auto px-4">
                <h3 class="mb-8 text-2xl font-bold">Featured Posts</h3>

                <div class="grid gap-8 lg:grid-cols-2">
                    <PostCard
                        v-for="post in featured_posts"
                        :key="post.id"
                        v-memo="[post.id, post.title, post.featured_image]"
                        :post="post"
                        featured
                        plain-link
                        dark-badge
                    />
                </div>
            </div>
        </section>

        <!-- Latest Posts -->
        <section
            v-if="posts.data.length > 0 || featured_posts.length === 0"
            class="py-16"
        >
            <div class="container mx-auto px-4">
                <h3 class="mb-8 text-2xl font-bold">Recent Posts</h3>

                <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                    <PostCard
                        v-for="post in posts.data"
                        :key="post.id"
                        v-memo="[post.id, post.title, post.featured_image]"
                        :post="post"
                        plain-link
                    />
                </div>

                <p v-if="posts.data.length === 0" class="text-muted-foreground">
                    No posts found.
                </p>

                <BlogPagination
                    class="mt-12"
                    :page="posts"
                    :per-page-options="page.props.perPageOptions"
                    @update:per-page="changePerPage"
                />
            </div>
        </section>

        <!-- Newsletter -->
        <section class="bg-muted/50 py-16">
            <div class="container mx-auto px-4 text-center">
                <h3 class="mb-4 text-2xl font-bold text-foreground">
                    Stay Updated
                </h3>
                <p class="mx-auto mb-8 max-w-md text-muted-foreground">
                    Subscribe to our newsletter for the latest articles and
                    insights.
                </p>

                <form class="mx-auto flex max-w-md flex-col gap-4 sm:flex-row">
                    <input
                        type="email"
                        placeholder="Enter your email"
                        class="flex-1 rounded border border-border bg-background px-4 py-2 text-foreground"
                    />
                    <button
                        type="submit"
                        class="rounded bg-primary px-6 py-2 text-primary-foreground transition-colors hover:bg-primary/90"
                    >
                        Subscribe
                    </button>
                </form>
            </div>
        </section>

        <!-- Search Sidebar -->
        <SearchSidebar
            :is-open="isSearchOpen"
            :filters="filters"
            :available-tags="availableTags"
            :available-authors="availableAuthors"
            current-route="/blog"
            :persist-params="perPageParams(posts.per_page)"
            @close="closeSearch"
        />
    </div>
</template>
