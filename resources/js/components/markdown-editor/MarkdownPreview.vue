<script setup lang="ts">
import { useMarkdown } from '@/composables/useMarkdown';
import { ref, watch } from 'vue';

const props = defineProps<{ content: string }>();

const { render } = useMarkdown();
const rendered = ref('');
const isRendering = ref(false);
const renderError = ref<string | null>(null);
let lastGoodRender = '';

const escapeHtml = (text: string) =>
    text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

const renderContent = () => {
    isRendering.value = true;
    renderError.value = null;

    try {
        const result = render(props.content);

        // useMarkdown returns an error block instead of throwing.
        if (
            result.includes('class="text-destructive"') ||
            result.includes('Preview Error')
        ) {
            renderError.value = 'Markdown preview encountered an error';
            // Keep the last good render on screen, if there is one.
            rendered.value = lastGoodRender || result;
        } else {
            rendered.value = result;
            lastGoodRender = result;
        }
    } catch (error) {
        console.error('Critical render error:', error);
        renderError.value =
            error instanceof Error ? error.message : 'Critical rendering error';
        if (!lastGoodRender) {
            rendered.value = `<pre class="whitespace-pre-wrap text-sm p-4 bg-muted rounded border">${escapeHtml(props.content)}</pre>`;
        }
    } finally {
        isRendering.value = false;
    }
};

// The text can't be typed into while the preview shows, so any change comes from
// outside (a restored draft, for one) and is rendered at once.
watch(() => props.content, renderContent, { immediate: true });
</script>

<template>
    <div
        class="relative prose prose-sm max-w-none rounded-md border border-border bg-muted/30 p-4 dark:prose-invert"
    >
        <div
            v-if="isRendering"
            class="absolute top-2 right-2 flex items-center gap-1 text-xs text-muted-foreground"
        >
            <div
                class="h-3 w-3 animate-spin rounded-full border border-current border-t-transparent"
            ></div>
            Rendering...
        </div>

        <div
            v-if="renderError"
            class="absolute top-2 left-2 flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-600"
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
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"
                />
            </svg>
            Preview Error
        </div>

        <div v-html="rendered" />

        <div
            v-if="!content.trim() && !isRendering"
            class="flex flex-col items-center justify-center py-12 text-muted-foreground"
        >
            <svg
                class="mb-3 h-12 w-12 opacity-50"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
            >
                <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
            </svg>
            <p class="text-sm">Start typing to see your markdown preview</p>
        </div>
    </div>
</template>
