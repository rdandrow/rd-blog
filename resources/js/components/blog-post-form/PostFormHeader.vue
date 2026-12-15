<script setup lang="ts">
defineProps<{
    title: string;
    description: string;
    /** "Draft saved ..." text, once the auto-save has run. */
    savedText?: string | null;
}>();
</script>

<template>
    <div class="mb-6">
        <div class="flex items-center justify-between">
            <div>
                <h1 class="text-2xl font-bold text-foreground">{{ title }}</h1>
                <p class="text-muted-foreground">{{ description }}</p>
            </div>
            <div v-if="savedText" class="text-sm text-muted-foreground">
                <div class="flex items-center gap-2">
                    <svg
                        class="h-4 w-4 text-green-500"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M5 13l4 4L19 7"
                        />
                    </svg>
                    Draft saved {{ savedText }}
                </div>
            </div>
        </div>
    </div>
</template>
