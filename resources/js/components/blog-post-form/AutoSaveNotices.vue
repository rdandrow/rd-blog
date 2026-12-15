<script setup lang="ts">
defineProps<{
    /** Why the last auto-save failed, if it did. */
    error?: string | null;
    /** A draft from an earlier session is waiting for an answer. */
    draftFound: boolean;
    draftMessage: string;
}>();

const emit = defineEmits<{
    (e: 'restore'): void;
    (e: 'dismiss'): void;
}>();
</script>

<template>
    <div
        v-if="error"
        class="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
    >
        <div class="flex items-center gap-3">
            <svg
                class="h-5 w-5 flex-shrink-0"
                fill="currentColor"
                viewBox="0 0 20 20"
            >
                <path
                    fill-rule="evenodd"
                    d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                    clip-rule="evenodd"
                />
            </svg>
            <span class="text-sm font-medium">{{ error }}</span>
        </div>
    </div>

    <div
        v-if="draftFound"
        class="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-900/20"
    >
        <div class="flex items-start gap-3">
            <svg
                class="mt-0.5 h-5 w-5 text-blue-600 dark:text-blue-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
            >
                <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
            </svg>
            <div class="flex-1">
                <h3
                    class="text-sm font-medium text-blue-900 dark:text-blue-100"
                >
                    Draft Found
                </h3>
                <p class="mt-1 text-sm text-blue-700 dark:text-blue-300">
                    {{ draftMessage }}
                </p>
                <div class="mt-3 flex gap-3">
                    <button
                        type="button"
                        @click="emit('restore')"
                        class="rounded-md bg-blue-600 px-4 py-2 text-sm text-white transition-colors hover:bg-blue-700"
                    >
                        Restore Draft
                    </button>
                    <button
                        type="button"
                        @click="emit('dismiss')"
                        class="rounded-md border border-blue-200 bg-white px-4 py-2 text-sm text-blue-600 transition-colors hover:bg-blue-50 dark:border-blue-700 dark:bg-gray-800 dark:text-blue-400 dark:hover:bg-gray-700"
                    >
                        Dismiss
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>
