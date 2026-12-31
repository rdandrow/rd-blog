<script setup lang="ts">
import UploadStatus from '@/components/markdown-editor/UploadStatus.vue';
import { editorImageUploadsKey } from '@/composables/useEditorImageUploads';
import { useKeptCaret } from '@/composables/useKeptCaret';
import { useMarkdown } from '@/composables/useMarkdown';
import { MAX_BLOG_POST_CHARACTERS } from '@/constants/editor';
import { countWords } from '@/lib/markdownEditing';
import { computed, inject, ref } from 'vue';

// The text beside its live preview. Inline, it sits in the form with a fixed height;
// full screen, both panes fill the window.
const props = defineProps<{
    placeholder?: string;
    rows: number;
    fullScreen?: boolean;
}>();

const text = defineModel<string>({ required: true });

// An image pasted in the tabbed editor may still be uploading, or have just failed.
const uploads = inject(editorImageUploadsKey, null);
const textareaRef = ref<HTMLTextAreaElement | null>(null);
useKeptCaret(textareaRef, text);

const { render } = useMarkdown();
const previewHtml = computed(() => render(text.value));
const words = computed(() => countWords(text.value));
</script>

<template>
    <div
        :class="
            fullScreen
                ? 'grid min-h-0 flex-1 grid-cols-2 gap-6 p-6'
                : 'grid grid-cols-1 gap-4 lg:grid-cols-2'
        "
    >
        <div :class="fullScreen ? 'flex min-h-0 flex-col' : 'space-y-2'">
            <UploadStatus
                v-if="uploads?.status.value"
                :message="uploads.status.value"
                :uploading="uploads.uploading.value"
                class="flex-shrink-0"
            />
            <div
                :class="
                    fullScreen
                        ? 'mb-3 flex-shrink-0 text-sm font-medium text-foreground'
                        : 'text-xs font-medium text-muted-foreground'
                "
            >
                Editor
            </div>
            <textarea
                ref="textareaRef"
                v-model="text"
                :rows="fullScreen ? undefined : props.rows"
                :maxlength="MAX_BLOG_POST_CHARACTERS"
                :class="[
                    'w-full rounded-md border border-border bg-background font-mono text-sm text-foreground placeholder:text-muted-foreground focus:border-transparent focus:ring-2 focus:ring-ring focus:outline-none',
                    fullScreen
                        ? 'min-h-0 flex-1 resize-none px-4 py-3'
                        : 'resize-y px-3 py-2',
                ]"
                :placeholder="placeholder"
            ></textarea>
            <div
                :class="[
                    'flex justify-between text-xs text-muted-foreground',
                    fullScreen && 'mt-2 flex-shrink-0',
                ]"
            >
                <span>{{ words }} words</span>
                <span>
                    {{ text.length.toLocaleString() }} /
                    {{ MAX_BLOG_POST_CHARACTERS.toLocaleString() }} characters
                </span>
            </div>
        </div>

        <div :class="fullScreen ? 'flex min-h-0 flex-col' : 'space-y-2'">
            <div
                :class="
                    fullScreen
                        ? 'mb-3 flex-shrink-0 text-sm font-medium text-foreground'
                        : 'text-xs font-medium text-muted-foreground'
                "
            >
                Preview
            </div>
            <div
                :class="
                    fullScreen
                        ? 'min-h-0 flex-1 overflow-y-auto rounded-md border border-border bg-muted/30 p-6'
                        : 'overflow-auto rounded-md border border-border bg-muted/30 p-4'
                "
                :style="
                    fullScreen ? undefined : { maxHeight: rows * 1.5 + 'rem' }
                "
            >
                <div
                    v-if="text.trim()"
                    class="prose prose-sm max-w-none dark:prose-invert"
                    v-html="previewHtml"
                ></div>
                <div v-else class="text-sm text-muted-foreground italic">
                    Preview will appear here...
                </div>
            </div>
        </div>
    </div>
</template>
