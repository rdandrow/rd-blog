<script setup lang="ts">
import {
    TOOLBAR_BUTTONS,
    type EditorAction,
    type ToolbarButton,
} from '@/lib/markdownShortcuts';
import { ref } from 'vue';

const emit = defineEmits<{
    (e: 'action', action: EditorAction): void;
    /** Focus should go back to the textarea. */
    (e: 'exit'): void;
}>();

const GROUPS: ToolbarButton['group'][] = [
    'headers',
    'format',
    'lists',
    'structure',
];
const groups = GROUPS.map((group) =>
    TOOLBAR_BUTTONS.filter((button) => button.group === group),
);

const toolbarRef = ref<HTMLElement | null>(null);
const focusedIndex = ref(-1);

const buttons = () =>
    Array.from(
        toolbarRef.value?.querySelectorAll<HTMLButtonElement>(
            'button[data-toolbar-button]',
        ) ?? [],
    );

const focusButton = (index: number) => {
    focusedIndex.value = index;
    buttons()[index]?.focus();
};

const exit = () => {
    focusedIndex.value = -1;
    emit('exit');
};

/** Arrow keys, Home, and End move along the toolbar; Escape goes back to the text. */
const onKeydown = (event: KeyboardEvent) => {
    const count = buttons().length;
    if (count === 0) return;
    const current = focusedIndex.value;

    switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
            event.preventDefault();
            focusButton(current < count - 1 ? current + 1 : 0);
            return;
        case 'ArrowLeft':
        case 'ArrowUp':
            event.preventDefault();
            focusButton(current > 0 ? current - 1 : count - 1);
            return;
        case 'Home':
            event.preventDefault();
            focusButton(0);
            return;
        case 'End':
            event.preventDefault();
            focusButton(count - 1);
            return;
        case 'Escape':
            event.preventDefault();
            exit();
            return;
        case 'Enter':
        case ' ':
            event.preventDefault();
            if (current >= 0 && current < count) {
                buttons()[current].click();
                setTimeout(exit, 0);
            }
    }
};

const onBlur = () => {
    // Focus may be moving to another button of the toolbar.
    setTimeout(() => {
        if (!buttons().includes(document.activeElement as HTMLButtonElement)) {
            focusedIndex.value = -1;
        }
    }, 0);
};

defineExpose({ focusFirst: () => focusButton(0) });
</script>

<template>
    <div
        ref="toolbarRef"
        class="mb-2 flex flex-wrap items-center gap-2"
        role="toolbar"
        aria-label="Markdown formatting toolbar"
        @keydown="onKeydown"
    >
        <div
            v-for="(group, groupIndex) in groups"
            :key="group[0].group"
            :class="[
                'flex items-center gap-1',
                groupIndex < groups.length - 1 && 'border-r border-border pr-2',
            ]"
        >
            <button
                v-for="button in group"
                :key="button.action"
                type="button"
                :data-toolbar-button="TOOLBAR_BUTTONS.indexOf(button)"
                :tabindex="TOOLBAR_BUTTONS.indexOf(button) === 0 ? 0 : -1"
                class="rounded border border-border px-2 py-1 text-sm transition-colors hover:bg-muted focus:ring-2 focus:ring-ring focus:ring-offset-1 focus:outline-none"
                :class="{
                    'ring-2 ring-ring ring-offset-1':
                        focusedIndex === TOOLBAR_BUTTONS.indexOf(button),
                }"
                :aria-label="`${button.label} (${button.shortcut})`"
                :title="`${button.label} - ${button.shortcut}`"
                @click="emit('action', button.action)"
                @focus="focusedIndex = TOOLBAR_BUTTONS.indexOf(button)"
                @blur="onBlur"
            >
                <span :class="button.textClass">{{ button.text }}</span>
            </button>
        </div>

        <div class="ml-2 hidden text-xs text-muted-foreground sm:block">
            Press Tab to navigate toolbar, or use shortcuts
        </div>
    </div>
</template>
