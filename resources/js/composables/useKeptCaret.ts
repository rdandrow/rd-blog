import { shiftSelection } from '@/lib/markdownEditing';
import { nextTick, watch, type Ref } from 'vue';

/**
 * Keeps a textarea's caret where the author has it when its text is changed from
 * outside (an uploaded image taking its mark's place), which would otherwise leave
 * the caret at the end. Typing isn't that: the textarea has the text already.
 */
export const useKeptCaret = (
    textarea: Ref<HTMLTextAreaElement | null>,
    text: Ref<string>,
) => {
    watch(
        text,
        (next, previous) => {
            const el = textarea.value;
            if (!el || el.value === next) return;
            const kept = shiftSelection(
                previous,
                next,
                el.selectionStart,
                el.selectionEnd,
            );
            nextTick(() => {
                // Only where the author is: some browsers move focus to a field
                // whose selection is set.
                if (textarea.value === el && document.activeElement === el) {
                    el.setSelectionRange(kept.start, kept.end);
                }
            });
        },
        { flush: 'sync' },
    );
};
