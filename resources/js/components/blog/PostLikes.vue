<script setup lang="ts">
import { router } from '@inertiajs/vue3';
import { ref } from 'vue';

const props = defineProps<{
    slug: string;
    likesCount: number;
    liked: boolean;
}>();

// A like is a toggle, so a second click before the first is answered would undo it.
// The button stays focusable meanwhile (aria-disabled, not disabled), or a keyboard
// user's focus would leave it.
const sending = ref(false);

const toggleLike = () => {
    if (sending.value) return;

    sending.value = true;
    router.post(
        `/blog/${props.slug}/like`,
        {},
        {
            preserveScroll: true,
            onFinish: () => (sending.value = false),
        },
    );
};

// Enter held down clicks again and again, and each click after an answer would toggle.
const ignoreHeldKey = (event: KeyboardEvent) => {
    if (event.repeat) event.preventDefault();
};

const HEART =
    'M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z';
</script>

<template>
    <!-- Like Section -->
    <div v-if="$page.props.auth.user" class="mt-8 flex items-center gap-4">
        <button
            :aria-disabled="sending ? 'true' : undefined"
            @click="toggleLike"
            @keydown.enter="ignoreHeldKey"
            class="flex items-center gap-2 rounded-lg px-4 py-2 transition-colors aria-disabled:cursor-progress"
            :class="
                liked
                    ? 'bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/30'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
            "
        >
            <svg
                class="h-6 w-6"
                :fill="liked ? 'currentColor' : 'none'"
                stroke="currentColor"
                viewBox="0 0 24 24"
            >
                <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    :d="HEART"
                />
            </svg>
            <span class="font-medium"
                >{{ likesCount }}
                {{ likesCount === 1 ? 'Like' : 'Likes' }}</span
            >
        </button>
    </div>

    <!-- Like count for guests -->
    <div v-else-if="likesCount > 0" class="mt-8">
        <div class="flex items-center gap-2 text-gray-600 dark:text-gray-400">
            <svg
                class="h-6 w-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
            >
                <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    :d="HEART"
                />
            </svg>
            <span
                >{{ likesCount }}
                {{ likesCount === 1 ? 'Like' : 'Likes' }}</span
            >
        </div>
    </div>
</template>
