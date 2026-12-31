<script setup lang="ts">
import { formatCommentDate, type Comment } from '@/lib/comments';
import { initial } from '@/lib/text';

// One top-level comment with its replies. The post has a single reply form, which
// PostComments owns and shows under whichever comment is being replied to.
defineProps<{
    comment: Comment;
    replying: boolean;
    processing: boolean;
    /** Why the server turned the reply down, if it did. Shown with the reply form. */
    error?: string;
}>();

/** The reply being typed. */
const content = defineModel<string>('content', { required: true });

const emit = defineEmits<{
    startReply: [];
    submitReply: [];
    cancelReply: [];
    delete: [commentId: number];
}>();
</script>

<template>
    <div class="rounded-lg border border-gray-200 p-4 dark:border-gray-700">
        <!-- Comment Header -->
        <div class="mb-2 flex items-start justify-between">
            <div class="flex items-center gap-2">
                <div
                    class="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-purple-600 text-xs font-semibold text-white"
                >
                    {{ initial(comment.user.name) }}
                </div>
                <div>
                    <p class="font-medium text-gray-900 dark:text-white">
                        {{ comment.user.name }}
                    </p>
                    <p class="text-xs text-gray-500 dark:text-gray-400">
                        {{ formatCommentDate(comment.created_at) }}
                    </p>
                </div>
            </div>
            <button
                v-if="comment.can.delete"
                @click="emit('delete', comment.id)"
                class="text-sm text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
            >
                Delete
            </button>
        </div>

        <!-- Comment Content -->
        <p class="mb-3 whitespace-pre-wrap text-gray-700 dark:text-gray-300">
            {{ comment.content }}
        </p>

        <!-- Reply Button -->
        <button
            v-if="$page.props.auth.user?.email_verified_at && !replying"
            @click="emit('startReply')"
            class="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
        >
            Reply
        </button>

        <!-- Reply Form -->
        <div v-if="replying" class="mt-4 ml-8">
            <form @submit.prevent="emit('submitReply')" class="space-y-3">
                <div>
                    <textarea
                        v-model="content"
                        rows="3"
                        class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                        placeholder="Write your reply..."
                        maxlength="1000"
                        required
                        :aria-invalid="error ? 'true' : undefined"
                    ></textarea>
                    <p
                        v-if="error"
                        role="alert"
                        class="mt-1 text-sm text-red-600 dark:text-red-400"
                    >
                        {{ error }}
                    </p>
                    <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        {{ content.length }}/1000 characters
                    </p>
                </div>
                <div class="flex gap-2">
                    <button
                        type="submit"
                        :disabled="processing || !content.trim()"
                        class="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {{ processing ? 'Posting...' : 'Post Reply' }}
                    </button>
                    <button
                        type="button"
                        @click="emit('cancelReply')"
                        class="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
                    >
                        Cancel
                    </button>
                </div>
            </form>
        </div>

        <!-- Replies -->
        <div
            v-if="comment.replies && comment.replies.length > 0"
            class="mt-4 ml-8 space-y-4"
        >
            <div
                v-for="reply in comment.replies"
                :key="reply.id"
                class="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/50"
            >
                <div class="mb-2 flex items-start justify-between">
                    <div class="flex items-center gap-2">
                        <div
                            class="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-green-500 to-teal-600 text-xs font-semibold text-white"
                        >
                            {{ initial(reply.user.name) }}
                        </div>
                        <div>
                            <p
                                class="text-sm font-medium text-gray-900 dark:text-white"
                            >
                                {{ reply.user.name }}
                            </p>
                            <p class="text-xs text-gray-500 dark:text-gray-400">
                                {{ formatCommentDate(reply.created_at) }}
                            </p>
                        </div>
                    </div>
                    <button
                        v-if="reply.can.delete"
                        @click="emit('delete', reply.id)"
                        class="text-xs text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                    >
                        Delete
                    </button>
                </div>
                <p
                    class="text-sm whitespace-pre-wrap text-gray-700 dark:text-gray-300"
                >
                    {{ reply.content }}
                </p>
            </div>
        </div>
    </div>
</template>
