<script setup lang="ts">
import ErrorDisplay from '@/components/ErrorDisplay.vue';
import { useTagManagement } from '@/composables/useBlogPostForm';
import { ref } from 'vue';

defineProps<{ serverError?: string }>();

const tags = defineModel<string[]>({ required: true });

const { tagError, addTag, removeTag, clearTagError } = useTagManagement();
const tagInput = ref('');

// Each change sends a new array, so the form's own array is never changed in place.
const add = () => {
    const next = [...tags.value];
    tagInput.value = addTag(tagInput.value, next);
    if (next.length !== tags.value.length) tags.value = next;
};

const remove = (index: number) => {
    const next = [...tags.value];
    removeTag(index, next);
    tags.value = next;
};

const onKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
        event.preventDefault();
        add();
    } else {
        clearTagError();
    }
};

defineExpose({ clearError: clearTagError });
</script>

<template>
    <div>
        <label
            for="tags"
            class="mb-2 block text-sm font-medium text-foreground"
        >
            Tags
        </label>
        <div class="space-y-3">
            <div class="flex gap-2">
                <input
                    id="tags"
                    v-model="tagInput"
                    type="text"
                    @keydown="onKeydown"
                    class="flex-1 rounded-md border border-border bg-background px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-transparent focus:ring-2 focus:ring-ring focus:outline-none"
                    placeholder="Add a tag and press Enter..."
                />
                <button
                    type="button"
                    @click="add"
                    class="rounded-md bg-secondary px-4 py-2 text-secondary-foreground transition-colors hover:bg-secondary/80"
                >
                    Add
                </button>
            </div>

            <div v-if="tags.length > 0" class="flex flex-wrap gap-2">
                <span
                    v-for="(tag, index) in tags"
                    :key="index"
                    class="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground"
                >
                    {{ tag }}
                    <button
                        type="button"
                        @click="remove(index)"
                        class="text-muted-foreground transition-colors hover:text-foreground"
                    >
                        <svg
                            class="h-3 w-3"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M6 18L18 6M6 6l12 12"
                            />
                        </svg>
                    </button>
                </span>
            </div>
        </div>
        <ErrorDisplay
            v-if="tagError"
            :error="tagError"
            type="error"
            class="mt-1"
        />
        <ErrorDisplay
            v-if="serverError"
            :error="serverError"
            type="error"
            class="mt-1"
        />
    </div>
</template>
