<script setup lang="ts">
import MarkdownHelp from '@/components/markdown-editor/MarkdownHelp.vue';
import MarkdownPreview from '@/components/markdown-editor/MarkdownPreview.vue';
import MarkdownToolbar from '@/components/markdown-editor/MarkdownToolbar.vue';
import UploadStatus from '@/components/markdown-editor/UploadStatus.vue';
import { MAX_BLOG_POST_CHARACTERS } from '@/constants/editor';
import {
    imageMarkdown,
    uploadEditorImage,
    validateEditorImage,
} from '@/lib/editorImageUpload';
import {
    continueList,
    countWords,
    editFor,
    insertText,
    type TextEdit,
} from '@/lib/markdownEditing';
import { lintMarkdown } from '@/lib/markdownLint';
import { shortcutAction, type EditorAction } from '@/lib/markdownShortcuts';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';

interface Props {
    modelValue: string;
    label?: string;
    placeholder?: string;
    rows?: number;
}

const props = withDefaults(defineProps<Props>(), {
    modelValue: '',
    label: 'Content',
    placeholder: 'Write your post content in Markdown…',
    rows: 12,
});

const emit = defineEmits<{
    (e: 'update:modelValue', value: string): void;
}>();

const maxCharacters = MAX_BLOG_POST_CHARACTERS;

const value = ref(props.modelValue);
watch(
    () => props.modelValue,
    (v) => (value.value = v),
);
watch(value, (v) => emit('update:modelValue', v));

const tab = ref<'write' | 'preview'>('write');
const textareaRef = ref<HTMLTextAreaElement | null>(null);
const toolbarRef = ref<InstanceType<typeof MarkdownToolbar> | null>(null);

const characterCount = computed(() => value.value.length);
const wordCount = computed(() => countWords(value.value));
const warnings = computed(() =>
    tab.value === 'preview' ? lintMarkdown(value.value) : [],
);

/** Applies an edit to the text, then focuses the textarea with its selection. */
const apply = async (edit: TextEdit) => {
    const el = textareaRef.value;
    if (!el) return;
    value.value = edit.text;
    await nextTick();
    el.focus();
    el.setSelectionRange(edit.selectionStart, edit.selectionEnd);
};

const selection = () => ({
    start: textareaRef.value?.selectionStart ?? 0,
    end: textareaRef.value?.selectionEnd ?? 0,
});

const runAction = (action: EditorAction) => {
    const { start, end } = selection();
    apply(editFor(action, value.value, start, end));
};

// Shortcuts are on the document, so they work wherever the browser sends the key,
// but only act while this editor's textarea has focus.
const onDocumentKeydown = (event: KeyboardEvent) => {
    if (tab.value !== 'write' || document.activeElement !== textareaRef.value) {
        return;
    }
    const action = shortcutAction(event);
    if (action) {
        event.preventDefault();
        runAction(action);
    }
};

const onTextareaKeydown = (event: KeyboardEvent) => {
    // Alt+F10, as other editors use: the browser or macOS takes Ctrl/Cmd+Tab.
    if (event.key === 'F10' && event.altKey) {
        event.preventDefault();
        toolbarRef.value?.focusFirst();
        return;
    }
    if (event.key === 'Enter') {
        const { start, end } = selection();
        const edit = continueList(value.value, start, end);
        if (edit) {
            event.preventDefault();
            apply(edit);
        }
    }
};

// Image upload, from a paste or a drop
const isUploadingImage = ref(false);
const uploadStatus = ref('');
let statusTimer: ReturnType<typeof setTimeout> | undefined;

const showStatus = (message: string, clearAfter: number) => {
    uploadStatus.value = message;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => (uploadStatus.value = ''), clearAfter);
};

const uploadImage = async (file: File) => {
    try {
        validateEditorImage(file);
    } catch (error) {
        showStatus(`Error: ${(error as Error).message}`, 3000);
        return;
    }

    isUploadingImage.value = true;
    uploadStatus.value = `Uploading ${file.name}...`;
    clearTimeout(statusTimer);
    try {
        const url = await uploadEditorImage(file);
        if (!textareaRef.value) {
            // The preview is showing, so there's no caret to insert at.
            showStatus(
                'Error: The image was uploaded while the preview was showing; paste it again in Write to insert it',
                5000,
            );
            return;
        }
        const { start, end } = selection();
        await apply(
            insertText(value.value, start, end, imageMarkdown(file.name, url)),
        );
        showStatus('Image uploaded successfully!', 2000);
    } catch (error) {
        console.error('Image upload error:', error);
        showStatus(
            `Error: ${error instanceof Error ? error.message : 'Upload failed'}`,
            3000,
        );
    } finally {
        isUploadingImage.value = false;
    }
};

const onPaste = (event: ClipboardEvent) => {
    const item = Array.from(event.clipboardData?.items ?? []).find((i) =>
        i.type.startsWith('image/'),
    );
    if (!item) return;
    event.preventDefault();
    const file = item.getAsFile();
    if (file) uploadImage(file);
};

const isDraggingOver = ref(false);

const onDrop = (event: DragEvent) => {
    event.preventDefault();
    isDraggingOver.value = false;
    const file = Array.from(event.dataTransfer?.files ?? []).find((f) =>
        f.type.startsWith('image/'),
    );
    if (file) uploadImage(file);
};

onMounted(() => document.addEventListener('keydown', onDocumentKeydown));
onUnmounted(() => {
    document.removeEventListener('keydown', onDocumentKeydown);
    clearTimeout(statusTimer);
});
</script>

<template>
    <div>
        <label class="mb-2 block text-sm font-medium text-foreground">
            {{ label }} *
        </label>

        <div class="mb-2 flex items-center gap-2 border-b border-border">
            <button
                v-for="name in ['write', 'preview'] as const"
                :key="name"
                type="button"
                :class="[
                    '-mb-px border-b-2 px-3 py-1.5 text-sm',
                    tab === name
                        ? 'border-primary text-foreground'
                        : 'border-transparent text-muted-foreground hover:text-foreground',
                ]"
                @click="tab = name"
            >
                {{ name === 'write' ? 'Write' : 'Preview' }}
            </button>
        </div>

        <MarkdownToolbar
            v-if="tab === 'write'"
            ref="toolbarRef"
            @action="runAction"
            @exit="textareaRef?.focus()"
        />

        <UploadStatus
            v-if="uploadStatus"
            :message="uploadStatus"
            :uploading="isUploadingImage"
        />

        <div v-if="tab === 'write'" class="relative">
            <textarea
                ref="textareaRef"
                v-model="value"
                :rows="rows"
                :maxlength="maxCharacters"
                :class="[
                    'w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-transparent focus:ring-2 focus:ring-ring focus:outline-none',
                    isDraggingOver && 'ring-2 ring-primary',
                ]"
                :placeholder="placeholder"
                @keydown="onTextareaKeydown"
                @paste="onPaste"
                @dragover.prevent="isDraggingOver = true"
                @dragleave.prevent="isDraggingOver = false"
                @drop="onDrop"
            />

            <div
                v-if="isDraggingOver"
                class="pointer-events-none absolute inset-0 flex items-center justify-center rounded-md border-2 border-dashed border-primary bg-primary/10"
            >
                <div class="text-center">
                    <svg
                        class="mx-auto mb-2 h-12 w-12 text-primary"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                        ></path>
                    </svg>
                    <p class="text-sm font-medium text-primary">
                        Drop image to upload
                    </p>
                </div>
            </div>
        </div>

        <MarkdownPreview v-else :content="value" />

        <div class="mt-2 flex items-center justify-between text-xs">
            <div class="text-muted-foreground">
                {{ wordCount.toLocaleString() }}
                {{ wordCount === 1 ? 'word' : 'words' }}
            </div>
            <div
                :class="[
                    'font-medium',
                    characterCount > maxCharacters * 0.95
                        ? 'text-destructive'
                        : characterCount > maxCharacters * 0.9
                          ? 'text-amber-600'
                          : 'text-muted-foreground',
                ]"
            >
                {{ characterCount.toLocaleString() }} /
                {{ maxCharacters.toLocaleString() }} characters
            </div>
        </div>

        <div
            v-if="warnings.length > 0"
            class="mt-2 rounded-md border border-amber-200 bg-amber-50 p-3"
        >
            <div class="flex items-start gap-2">
                <svg
                    class="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600"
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
                <div class="flex-1">
                    <p class="text-sm font-medium text-amber-800">
                        Markdown Syntax Issues
                    </p>
                    <ul class="mt-1 space-y-1 text-xs text-amber-700">
                        <li v-for="warning in warnings" :key="warning">
                            • {{ warning }}
                        </li>
                    </ul>
                </div>
            </div>
        </div>

        <MarkdownHelp />
    </div>
</template>
