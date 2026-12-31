import { shiftSelection } from '@/lib/markdownEditing';
import { nextTick, watch, type Ref } from 'vue';

/**
 * Keeps a textarea's caret where the author has it when its text is changed from
 * outside (an uploaded image taking its mark's place), which would otherwise leave
 * the caret at the end. Typing isn't that: the textarea has the text already.
 *
 * `selection` is the author's selection, which the textarea itself doesn't have while the
 * focus is elsewhere (on the toolbar): some browsers move focus to a field whose
 * selection is set, so it is set when the focus comes back.
 */
export const useKeptCaret = (
    textarea: Ref<HTMLTextAreaElement | null>,
    text: Ref<string>,
) => {
    let kept: { start: number; end: number } | null = null;

    const selection = () =>
        kept ?? {
            start: textarea.value?.selectionStart ?? 0,
            end: textarea.value?.selectionEnd ?? 0,
        };

    const putBack = () => {
        const el = textarea.value;
        if (!kept || !el || document.activeElement !== el) return;
        // During an IME composition the textarea still has the old text: leave it be.
        if (el.value === text.value) {
            el.setSelectionRange(kept.start, kept.end);
        }
        kept = null;
    };

    watch(
        textarea,
        (el, _previous, onCleanup) => {
            kept = null;
            el?.addEventListener('focus', putBack);
            onCleanup(() => el?.removeEventListener('focus', putBack));
        },
        { immediate: true, flush: 'post' },
    );

    watch(
        text,
        (next, previous) => {
            const el = textarea.value;
            if (!el || el.value === next) return;
            const { start, end } = selection();
            kept = shiftSelection(previous, next, start, end);
            nextTick(putBack);
        },
        { flush: 'sync' },
    );

    /** Puts the caret where an edit wants it, instead of where the author had it. */
    const select = (start: number, end: number) => {
        kept = null;
        textarea.value?.focus();
        textarea.value?.setSelectionRange(start, end);
    };

    return { selection, select };
};
