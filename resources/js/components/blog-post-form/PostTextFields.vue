<script setup lang="ts">
import ErrorDisplay from '@/components/ErrorDisplay.vue';
import ExpandableMarkdownEditor from '@/components/ExpandableMarkdownEditor.vue';

defineProps<{
    errors: { title?: string; excerpt?: string; content?: string };
}>();

const title = defineModel<string>('title', { required: true });
const excerpt = defineModel<string>('excerpt', { required: true });
const content = defineModel<string>('content', { required: true });
/** An image is uploading in the editor: a save now would keep its mark. */
const uploading = defineModel<boolean>('uploading', { default: false });

const inputClass =
    'w-full rounded-md border border-border bg-background px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-transparent focus:ring-2 focus:ring-ring focus:outline-none';
</script>

<template>
    <div>
        <label
            for="title"
            class="mb-2 block text-sm font-medium text-foreground"
        >
            Title *
        </label>
        <input
            id="title"
            v-model="title"
            type="text"
            required
            :class="inputClass"
            placeholder="Enter post title..."
        />
        <ErrorDisplay
            v-if="errors.title"
            :error="errors.title"
            type="error"
            class="mt-1"
        />
    </div>

    <div>
        <label
            for="excerpt"
            class="mb-2 block text-sm font-medium text-foreground"
        >
            Excerpt *
        </label>
        <textarea
            id="excerpt"
            v-model="excerpt"
            required
            rows="3"
            :class="[inputClass, 'resize-y']"
            placeholder="Brief description of your post..."
        />
        <p class="mt-1 text-sm text-muted-foreground">
            A short summary that appears in post listings and social media
            previews.
        </p>
        <ErrorDisplay
            v-if="errors.excerpt"
            :error="errors.excerpt"
            type="error"
            class="mt-1"
        />
    </div>

    <div>
        <ExpandableMarkdownEditor
            v-model="content"
            v-model:uploading="uploading"
            label="Content"
            placeholder="Write your post content in Markdown..."
            :rows="12"
        />
        <ErrorDisplay
            v-if="errors.content"
            :error="errors.content"
            type="error"
            class="mt-1"
        />
    </div>
</template>
