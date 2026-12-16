<script setup lang="ts">
import { formatDate } from '@/composables/useBlogUtils';
import type { BlogPost } from '@/types';
import { Link } from '@inertiajs/vue3';

// The card the home page and /blog list posts with. The two pages differ in two
// small ways that predate this component, kept as props so that sharing it changes
// nothing: see `plainLink` and `darkBadge`.
defineProps<{
    post: BlogPost;
    /** The large card with a "Featured" badge. Recent cards are smaller and show tags. */
    featured?: boolean;
    /** /blog links with a plain <a> (a full page load); the home page with Inertia. */
    plainLink?: boolean;
    /** /blog gives the badge dark-mode colors; the home page doesn't. */
    darkBadge?: boolean;
}>();

const hideImage = ($event: Event) =>
    (($event.target as HTMLElement).style.display = 'none');
</script>

<template>
    <article class="group cursor-pointer">
        <component
            :is="plainLink ? 'a' : Link"
            :href="`/blog/${post.slug}`"
            class="block"
        >
            <div
                class="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md dark:border-gray-700 dark:bg-gray-800"
            >
                <div class="relative aspect-video overflow-hidden">
                    <img
                        v-if="post.featured_image"
                        :src="post.featured_image"
                        :alt="post.title"
                        class="h-full w-full object-cover transition-transform group-hover:scale-105"
                        loading="lazy"
                        @error="hideImage"
                    />
                    <div
                        v-if="!post.featured_image"
                        class="flex h-full w-full items-center justify-center bg-gradient-to-br"
                        :class="
                            featured
                                ? 'from-blue-100 to-purple-100 dark:from-gray-700 dark:to-gray-600'
                                : 'from-gray-100 to-gray-200 dark:from-gray-600 dark:to-gray-700'
                        "
                    >
                        <svg
                            class="text-gray-400"
                            :class="featured ? 'h-12 w-12' : 'h-8 w-8'"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                            ></path>
                        </svg>
                    </div>
                </div>

                <div v-if="featured" class="p-6">
                    <div class="mb-3 flex items-center gap-2">
                        <span
                            class="rounded-full bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800"
                            :class="
                                darkBadge
                                    ? 'dark:bg-blue-900 dark:text-blue-200'
                                    : ''
                            "
                        >
                            Featured
                        </span>
                    </div>
                    <h4
                        class="mb-2 text-xl font-semibold transition-colors group-hover:text-blue-600 dark:group-hover:text-blue-400"
                    >
                        {{ post.title }}
                    </h4>
                    <p
                        class="mb-4 line-clamp-2 min-h-[3rem] text-gray-600 dark:text-gray-300"
                    >
                        {{ post.excerpt }}
                    </p>
                    <div
                        class="flex items-center justify-between text-sm text-gray-500 dark:text-gray-400"
                    >
                        <span>By {{ post.author.name }}</span>
                        <div class="flex items-center gap-4">
                            <span>{{ post.reading_time }} min read</span>
                            <span>{{ formatDate(post.published_at) }}</span>
                        </div>
                    </div>
                </div>

                <div v-else class="p-4">
                    <h4
                        class="mb-2 line-clamp-2 font-semibold transition-colors group-hover:text-blue-600 dark:group-hover:text-blue-400"
                    >
                        {{ post.title }}
                    </h4>
                    <p
                        class="mb-3 line-clamp-2 min-h-[2.5rem] text-sm text-gray-600 dark:text-gray-300"
                    >
                        {{ post.excerpt }}
                    </p>
                    <div
                        class="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400"
                    >
                        <span>{{ post.author.name }}</span>
                        <div class="flex items-center gap-2">
                            <span>{{ post.reading_time }} min</span>
                            <span>{{ formatDate(post.published_at) }}</span>
                        </div>
                    </div>
                    <!-- Tags -->
                    <div
                        v-if="post.tags && post.tags.length > 0"
                        class="mt-3 flex flex-wrap gap-1"
                    >
                        <span
                            v-for="tag in post.tags.slice(0, 3)"
                            :key="tag"
                            class="rounded bg-gray-100 px-2 py-1 text-xs text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                        >
                            {{ tag }}
                        </span>
                    </div>
                </div>
            </div>
        </component>
    </article>
</template>
