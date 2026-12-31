<script setup lang="ts">
import CommentThread from '@/components/blog/CommentThread.vue';
import type { Comment } from '@/lib/comments';
import { login, register } from '@/routes';
import { verifyEmail } from '@/routes/blog';
import { Link, router, useForm } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

const props = defineProps<{
    slug: string;
    comments?: Comment[];
}>();

// Comment form for main comments
const form = useForm({
    content: '',
    parent_id: null as number | null,
});

// Separate form for replies
const replyForm = useForm({
    content: '',
    parent_id: null as number | null,
});

const replyingTo = ref<number | null>(null);

// Every comment a reader sees on the page: replies count too, as on the dashboard.
const commentCount = computed(() =>
    (props.comments ?? []).reduce(
        (count, comment) => count + 1 + (comment.replies?.length ?? 0),
        0,
    ),
);

const submitMainComment = () => {
    // Ensure parent_id is null for main comments
    form.parent_id = null;
    // An earlier reply's "wasn't posted" would read as this comment's answer.
    replyForm.clearErrors('parent_id');
    form.post(`/blog/${props.slug}/comments`, {
        preserveScroll: true,
        onSuccess: () => {
            form.reset();
        },
    });
};

const submitReply = () => {
    replyForm.post(`/blog/${props.slug}/comments`, {
        preserveScroll: true,
        onSuccess: () => {
            replyForm.reset();
            replyingTo.value = null;
        },
    });
};

const startReply = (commentId: number) => {
    replyingTo.value = commentId;
    replyForm.parent_id = commentId;
    replyForm.content = '';
    replyForm.clearErrors();
};

const cancelReply = () => {
    replyingTo.value = null;
    replyForm.reset();
    replyForm.clearErrors();
};

const deleteComment = (commentId: number) => {
    if (confirm('Are you sure you want to delete this comment?')) {
        router.delete(`/comments/${commentId}`, {
            preserveScroll: true,
        });
    }
};
</script>

<template>
    <section class="mx-auto max-w-4xl px-4 pb-12 sm:px-6 lg:px-8">
        <div class="border-t border-gray-200 pt-8 dark:border-gray-700">
            <h2 class="mb-6 text-2xl font-bold text-gray-900 dark:text-white">
                Comments ({{ commentCount }})
            </h2>

            <!-- Comment Form (for users who may post) -->
            <div v-if="$page.props.auth.user?.email_verified_at" class="mb-8">
                <form @submit.prevent="submitMainComment" class="space-y-4">
                    <div>
                        <label
                            for="comment"
                            class="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
                        >
                            Add a comment
                        </label>
                        <textarea
                            id="comment"
                            v-model="form.content"
                            rows="4"
                            class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:border-blue-500 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                            placeholder="Share your thoughts..."
                            maxlength="1000"
                            required
                            :aria-invalid="
                                form.errors.content ? 'true' : undefined
                            "
                        ></textarea>
                        <p
                            v-if="form.errors.content"
                            role="alert"
                            class="mt-1 text-sm text-red-600 dark:text-red-400"
                        >
                            {{ form.errors.content }}
                        </p>
                        <p
                            class="mt-1 text-sm text-gray-500 dark:text-gray-400"
                        >
                            {{ form.content.length }}/1000 characters
                        </p>
                    </div>
                    <button
                        type="submit"
                        :disabled="form.processing || !form.content.trim()"
                        class="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {{ form.processing ? 'Posting...' : 'Post Comment' }}
                    </button>
                </form>
            </div>

            <!-- The server would refuse the comment, and the text would be lost -->
            <div
                v-else-if="$page.props.auth.user"
                class="mb-8 rounded-md bg-gray-100 p-4 dark:bg-gray-800"
            >
                <p class="text-sm text-gray-700 dark:text-gray-300">
                    <Link
                        :href="verifyEmail(slug)"
                        class="font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                    >
                        Verify your email
                    </Link>
                    to leave a comment
                </p>
            </div>

            <!-- Login prompt for guests -->
            <div
                v-else
                class="mb-8 rounded-md bg-gray-100 p-4 dark:bg-gray-800"
            >
                <p class="text-sm text-gray-700 dark:text-gray-300">
                    <Link
                        :href="login()"
                        class="font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                    >
                        Log in
                    </Link>
                    or
                    <Link
                        :href="register()"
                        class="font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                    >
                        register
                    </Link>
                    to leave a comment
                </p>
            </div>

            <!-- The comment replied to may be gone, and its reply form with it -->
            <p
                v-if="replyForm.errors.parent_id"
                role="alert"
                class="mb-6 rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-300"
            >
                Your reply wasn't posted: {{ replyForm.errors.parent_id }}
            </p>

            <!-- Comments List -->
            <div v-if="comments && comments.length > 0" class="space-y-6">
                <CommentThread
                    v-for="comment in comments"
                    :key="comment.id"
                    v-model:content="replyForm.content"
                    :comment="comment"
                    :replying="replyingTo === comment.id"
                    :processing="replyForm.processing"
                    :error="replyForm.errors.content"
                    @start-reply="startReply(comment.id)"
                    @submit-reply="submitReply"
                    @cancel-reply="cancelReply"
                    @delete="deleteComment"
                />
            </div>

            <!-- No comments message -->
            <div
                v-else
                class="py-8 text-center text-gray-500 dark:text-gray-400"
            >
                <p>No comments yet. Be the first to comment!</p>
            </div>
        </div>
    </section>
</template>
