<script setup lang="ts">
import ErrorDisplay from '@/components/ErrorDisplay.vue';

defineProps<{
    editing?: boolean;
    dateError?: string;
}>();

const isFeatured = defineModel<boolean>('featured', { required: true });
const isPublished = defineModel<boolean>('published', { required: true });
/** The datetime-local box's value. */
const publishedAt = defineModel<string | null>('publishedAt', {
    required: true,
});

const checkboxClass =
    'h-4 w-4 rounded border border-border focus:ring-2 focus:ring-ring';
</script>

<template>
    <div class="space-y-4 rounded-lg border border-border bg-card p-6">
        <h3 class="text-lg font-semibold text-foreground">
            Publishing Options
        </h3>

        <div class="flex items-center gap-3">
            <input
                id="is_featured"
                v-model="isFeatured"
                type="checkbox"
                :class="checkboxClass"
            />
            <label
                for="is_featured"
                class="text-sm font-medium text-foreground"
            >
                Featured Post
            </label>
            <span class="text-sm text-muted-foreground">
                Display this post prominently on the blog homepage
            </span>
        </div>

        <div class="flex items-center gap-3">
            <input
                id="is_published"
                v-model="isPublished"
                type="checkbox"
                :class="checkboxClass"
            />
            <label
                for="is_published"
                class="text-sm font-medium text-foreground"
            >
                {{ editing ? 'Published' : 'Publish Immediately' }}
            </label>
            <span class="text-sm text-muted-foreground">
                Make this post visible to readers
            </span>
        </div>

        <div v-if="isPublished" class="ml-7">
            <label
                for="published_at"
                class="mb-2 block text-sm font-medium text-foreground"
            >
                Publish Date (Optional)
            </label>
            <input
                id="published_at"
                v-model="publishedAt"
                type="datetime-local"
                class="rounded-md border border-border bg-background px-3 py-2 text-foreground focus:border-transparent focus:ring-2 focus:ring-ring focus:outline-none"
            />
            <ErrorDisplay v-if="dateError" :error="dateError" class="mt-2" />
            <p class="mt-1 text-sm text-muted-foreground">
                {{
                    editing
                        ? 'Leave blank to use current publish date, or set a future date to schedule.'
                        : 'Leave blank to publish now, or set a future date to schedule.'
                }}
            </p>
        </div>
    </div>
</template>
