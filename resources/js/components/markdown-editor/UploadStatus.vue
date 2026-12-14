<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ message: string; uploading: boolean }>();

const isError = computed(() => props.message.startsWith('Error'));
</script>

<template>
    <div
        class="mb-2 flex items-center gap-2 rounded p-2 text-sm"
        :class="
            isError
                ? 'bg-destructive/10 text-destructive'
                : 'bg-primary/10 text-primary'
        "
    >
        <svg
            v-if="uploading"
            class="h-4 w-4 animate-spin"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
        >
            <circle
                class="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                stroke-width="4"
            ></circle>
            <path
                class="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
        </svg>
        <svg
            v-else
            class="h-4 w-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
        >
            <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                :d="isError ? 'M6 18L18 6M6 6l12 12' : 'M5 13l4 4L19 7'"
            ></path>
        </svg>
        <span>{{ message }}</span>
    </div>
</template>
