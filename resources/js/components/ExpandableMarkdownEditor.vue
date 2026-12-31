<script setup lang="ts">
import SplitMarkdownView from '@/components/markdown-editor/SplitMarkdownView.vue';
import { MAX_BLOG_POST_CHARACTERS } from '@/constants/editor';
import {
    editorImageUploadsKey,
    useEditorImageUploads,
} from '@/composables/useEditorImageUploads';
import { computed, onMounted, onUnmounted, provide, ref, watch } from 'vue';
import MarkdownEditor from './MarkdownEditor.vue';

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
    /** Whether the mark of an image still uploading is in the text. */
    (e: 'update:uploading', value: boolean): void;
}>();

// Expanded state
const isExpanded = ref(false);
const viewMode = ref<'tab' | 'split'>('tab');

// Local value for v-model. The prop only follows an emit at the next render, and a
// second upload answered before then would write over the first one's image.
const latest = ref(props.modelValue);
watch(
    () => props.modelValue,
    (value) => (latest.value = value),
    { flush: 'sync' },
);
const localValue = computed({
    get: () => latest.value,
    set: (value) => {
        latest.value = value;
        emit('update:modelValue', value);
    },
});

// An image still uploading when the view changes arrives all the same: the views
// replace the editor it was pasted into, and this component outlives them.
const uploads = useEditorImageUploads(localValue);
provide(editorImageUploadsKey, uploads);
watch(uploads.holdsSave, (holds) => emit('update:uploading', holds));

// Icons for the view-mode button: columns for split view, lines for tab view
const SPLIT_ICON =
    'M9 4H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-5M9 4h10a2 2 0 012 2v5M9 4v16';
const TAB_ICON = 'M4 6h16M4 12h16M4 18h16';

/**
 * Helper function to manage body overflow state
 * Prevents background scrolling when editor is expanded
 */
const setBodyOverflow = (hidden: boolean) => {
    document.body.style.overflow = hidden ? 'hidden' : '';
};

const toggleExpanded = () => {
    isExpanded.value = !isExpanded.value;
    setBodyOverflow(isExpanded.value);
};

const toggleViewMode = () => {
    viewMode.value = viewMode.value === 'tab' ? 'split' : 'tab';
};

const exitExpanded = () => {
    isExpanded.value = false;
    setBodyOverflow(false);
};

// Handle keyboard shortcuts
const handleKeydown = (e: KeyboardEvent) => {
    // Escape key to exit expanded mode
    if (e.key === 'Escape' && isExpanded.value) {
        e.preventDefault();
        exitExpanded();
        return;
    }

    // Ctrl/Cmd + Shift + S: Toggle split view
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        toggleViewMode();
        return;
    }

    // Ctrl/Cmd + Shift + E: Toggle expanded mode
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        toggleExpanded();
        return;
    }
};

// Add keyboard shortcuts listener on mount
onMounted(() => {
    document.addEventListener('keydown', handleKeydown);
});

// Cleanup on unmount
onUnmounted(() => {
    setBodyOverflow(false);
    document.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
    <div class="relative">
        <!-- Normal Mode: Wrapped MarkdownEditor with Controls -->
        <div v-if="!isExpanded">
            <!-- Label and Controls -->
            <div class="mb-2 flex items-center justify-between">
                <label class="block text-sm font-medium text-foreground">
                    {{ label }} *
                </label>
                <div class="flex items-center gap-2">
                    <button
                        type="button"
                        @click="toggleViewMode"
                        :title="
                            viewMode === 'tab'
                                ? 'Switch to split view'
                                : 'Switch to tab view'
                        "
                        class="flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                        <svg
                            :class="
                                viewMode === 'tab' ? 'h-3.5 w-3.5' : 'h-4 w-4'
                            "
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                :d="viewMode === 'tab' ? SPLIT_ICON : TAB_ICON"
                            />
                        </svg>
                        <span class="hidden sm:inline">{{
                            viewMode === 'tab' ? 'Split View' : 'Tab View'
                        }}</span>
                    </button>
                    <button
                        type="button"
                        @click="toggleExpanded"
                        class="flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        title="Expand editor to full screen"
                    >
                        <svg
                            class="h-3.5 w-3.5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
                            />
                        </svg>
                        <span class="hidden sm:inline">Expand</span>
                    </button>
                </div>
            </div>

            <!-- Content Area -->
            <div>
                <!-- Tab Mode: Use regular MarkdownEditor -->
                <div v-if="viewMode === 'tab'">
                    <MarkdownEditor
                        v-model="localValue"
                        :label="''"
                        :placeholder="placeholder"
                        :rows="rows"
                        class="[&_label]:hidden"
                    />
                </div>

                <!-- Split View Mode: Editor + Preview side by side -->
                <SplitMarkdownView
                    v-else
                    v-model="localValue"
                    :placeholder="placeholder"
                    :rows="rows"
                />
            </div>
        </div>

        <!-- Expanded Overlay Mode -->
        <Teleport to="body">
            <div
                v-if="isExpanded"
                class="fixed inset-0 z-50 flex flex-col bg-background"
                style="padding-top: env(safe-area-inset-top)"
            >
                <!-- Header -->
                <div
                    class="flex items-center justify-between border-b border-border bg-card/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-card/60"
                >
                    <div class="flex items-center gap-3">
                        <button
                            type="button"
                            @click="exitExpanded"
                            class="rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            title="Exit full screen (Esc)"
                        >
                            <svg
                                class="h-5 w-5"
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
                        <h2 class="text-lg font-semibold text-foreground">
                            {{ label }}
                        </h2>
                    </div>
                    <div class="flex items-center gap-3">
                        <button
                            type="button"
                            @click="toggleViewMode"
                            class="flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                            <svg
                                class="h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    :d="
                                        viewMode === 'tab'
                                            ? SPLIT_ICON
                                            : TAB_ICON
                                    "
                                />
                            </svg>
                            <span>{{
                                viewMode === 'tab' ? 'Split View' : 'Tab View'
                            }}</span>
                        </button>
                        <div class="text-sm text-muted-foreground">
                            {{ localValue.length.toLocaleString() }} /
                            {{ MAX_BLOG_POST_CHARACTERS.toLocaleString() }}
                        </div>
                    </div>
                </div>

                <!-- Content -->
                <div class="flex flex-1 flex-col overflow-hidden">
                    <!-- Tab View: Use MarkdownEditor -->
                    <div
                        v-if="viewMode === 'tab'"
                        class="flex-1 overflow-auto p-6"
                    >
                        <MarkdownEditor
                            v-model="localValue"
                            :label="''"
                            :placeholder="placeholder"
                            :rows="30"
                            class="[&_label]:hidden"
                        />
                    </div>

                    <!-- Split View: Editor + Preview -->
                    <SplitMarkdownView
                        v-else
                        v-model="localValue"
                        :placeholder="placeholder"
                        :rows="rows"
                        full-screen
                    />
                </div>
            </div>
        </Teleport>
    </div>
</template>
