<template>
    <Head :title="post.title" />

    <div class="min-h-screen bg-white dark:bg-gray-900">
        <!-- Navigation -->
        <nav class="border-b border-gray-200 dark:border-gray-700">
            <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div class="flex h-16 justify-between">
                    <div class="flex">
                        <div class="flex shrink-0 items-center">
                            <Link
                                href="/"
                                class="text-xl font-bold text-gray-900 dark:text-white"
                            >
                                Blog
                            </Link>
                        </div>
                    </div>
                    <div class="flex items-center space-x-4">
                        <Link
                            href="/"
                            class="text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                        >
                            Home
                        </Link>
                        <Link
                            href="/blog"
                            class="text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                        >
                            All Posts
                        </Link>
                    </div>
                </div>
            </div>
        </nav>

        <!-- Blog Post Content -->
        <article class="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
            <!-- Post Header -->
            <header class="mb-8">
                <div class="mb-4">
                    <h1
                        class="text-4xl font-bold text-gray-900 sm:text-5xl dark:text-white"
                    >
                        {{ post.title }}
                    </h1>
                </div>

                <div
                    class="flex flex-wrap items-center gap-4 text-sm text-gray-600 dark:text-gray-400"
                >
                    <div class="flex items-center">
                        <div
                            class="flex h-8 w-8 items-center justify-center rounded-full bg-gray-300 dark:bg-gray-600"
                        >
                            <span
                                class="text-xs font-medium text-gray-700 dark:text-gray-300"
                            >
                                {{ initial(post.author?.name ?? '') || 'A' }}
                            </span>
                        </div>
                        <span class="ml-2">{{
                            post.author?.name || 'Anonymous'
                        }}</span>
                    </div>

                    <time :datetime="post.published_at">
                        {{ formatDate(post.published_at) }}
                    </time>

                    <span v-if="post.reading_time">
                        {{ post.reading_time }} min read
                    </span>

                    <Link
                        v-if="can.update"
                        :href="`/admin/blog-posts/${post.id}/edit`"
                        class="font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                    >
                        Edit post
                    </Link>
                </div>

                <!-- Tags -->
                <div v-if="post.tags && post.tags.length" class="mt-4">
                    <div class="flex flex-wrap gap-2">
                        <span
                            v-for="tag in post.tags"
                            :key="tag"
                            class="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900 dark:text-blue-300"
                        >
                            {{ tag }}
                        </span>
                    </div>
                </div>

                <!-- Excerpt -->
                <div v-if="post.excerpt" class="mt-6">
                    <p
                        class="text-lg leading-relaxed text-gray-600 dark:text-gray-300"
                    >
                        {{ post.excerpt }}
                    </p>
                </div>
            </header>

            <!-- Featured Image -->
            <div v-if="post.featured_image" class="mb-8">
                <img
                    :src="post.featured_image"
                    :alt="post.title"
                    class="w-full rounded-lg shadow-lg"
                />
            </div>

            <!-- Post Content -->
            <div class="prose prose-lg max-w-none dark:prose-invert">
                <MarkdownRender :content="post.content" />
            </div>

            <PostLikes
                :slug="post.slug"
                :likes-count="post.likes_count"
                :liked="post.user_has_liked"
            />

            <!-- Footer -->
            <footer
                class="mt-12 border-t border-gray-200 pt-8 dark:border-gray-700"
            >
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-4">
                        <div>
                            <Link
                                v-if="post.author"
                                :href="`/author/${post.author.id}`"
                                class="text-lg font-medium text-blue-600 hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                            >
                                {{ post.author.name }}
                            </Link>
                            <h3
                                v-else
                                class="text-lg font-medium text-gray-900 dark:text-white"
                            >
                                Anonymous
                            </h3>
                        </div>

                        <button
                            v-if="$page.props.auth.user && post.author"
                            @click="toggleFollow"
                            class="rounded-full px-4 py-2 text-sm font-medium transition-colors"
                            :class="
                                post.is_following_author
                                    ? 'bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600'
                                    : 'bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600'
                            "
                        >
                            {{
                                post.is_following_author
                                    ? 'Following'
                                    : 'Follow'
                            }}
                        </button>
                    </div>

                    <div class="flex space-x-4">
                        <Link
                            href="/blog"
                            class="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                        >
                            ← Back to all posts
                        </Link>
                    </div>
                </div>
            </footer>
        </article>

        <PostComments :slug="post.slug" :comments="post.comments" />
    </div>
</template>

<script setup lang="ts">
import PostComments from '@/components/blog/PostComments.vue';
import PostLikes from '@/components/blog/PostLikes.vue';
import MarkdownRender from '@/components/MarkdownRender.vue';
import { formatDate } from '@/composables/useBlogUtils';
import type { Comment } from '@/lib/comments';
import { initial } from '@/lib/text';
import { Head, Link, router } from '@inertiajs/vue3';

interface Author {
    id: number;
    name: string;
}

interface BlogPost {
    id: number;
    title: string;
    slug: string;
    excerpt: string;
    content: string;
    featured_image: string | null;
    tags: string[] | null;
    is_featured: boolean;
    is_published: boolean;
    published_at: string;
    reading_time: number | null;
    author: Author | null;
    comments?: Comment[];
    likes_count: number;
    user_has_liked: boolean;
    is_following_author: boolean;
}

interface Props {
    post: BlogPost;
    can: { update: boolean };
}

const props = defineProps<Props>();

const toggleFollow = () => {
    if (!props.post.author) return;
    router.post(
        `/user/${props.post.author.id}/follow`,
        {},
        {
            preserveScroll: true,
        },
    );
};
</script>
