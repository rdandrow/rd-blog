import {
    imageMarkdown,
    UPLOAD_MARKER_START,
    uploadEditorImage,
    uploadMarker,
    uploadMarkerLabel,
    validateEditorImage,
} from '@/lib/editorImageUpload';
import {
    computed,
    onScopeDispose,
    reactive,
    ref,
    watch,
    type ComputedRef,
    type InjectionKey,
    type Ref,
} from 'vue';

/**
 * Images pasted or dropped into the markdown editor. A mark goes into the text where
 * the image will be, and the image replaces it when the upload is done. The mark is
 * found in the text itself, so the image arrives even when the textarea it was pasted
 * into is gone by then (the Preview tab, or the split and full-screen views, which
 * replace the editor).
 *
 * The author can cut, copy, undo, or damage a mark like any other text. So answers are
 * remembered, and a mark that turns up after its upload was answered still gets its own.
 */
export interface EditorImageUploads {
    /** What to tell the author; a message that starts with "Error" is one. */
    status: Ref<string>;
    uploading: ComputedRef<boolean>;
    /**
     * The mark of an image on its way, whole or damaged, is in the text, so a save now
     * would keep it. An upload whose mark the author deleted doesn't count.
     */
    holdsSave: ComputedRef<boolean>;
    /**
     * Uploads the file. `insert` puts the mark after the selected text and returns that
     * text, which the image replaces. Until then it stays: the upload may fail.
     */
    upload: (
        file: File,
        insert: (marker: string) => Promise<string>,
    ) => Promise<void>;
}

/** Provided by whatever outlives the editor, so its uploads do too. */
export const editorImageUploadsKey: InjectionKey<EditorImageUploads> =
    Symbol('editorImageUploads');

export const useEditorImageUploads = (
    text: Ref<string>,
): EditorImageUploads => {
    const status = ref('');
    // Every mark this editor has made. `answer` is what takes its place: the image, or
    // nothing after a refusal; null while the upload is on its way. `replaces` is the
    // selected text before it, which the image replaces too.
    const marks = reactive(
        new Map<string, { answer: string | null; replaces: string }>(),
    );
    const pending = computed(() =>
        [...marks.keys()].filter(
            (marker) => marks.get(marker)!.answer === null,
        ),
    );
    let statusTimer: ReturnType<typeof setTimeout> | undefined;

    const showStatus = (message: string, clearAfter: number) => {
        status.value = message;
        clearTimeout(statusTimer);
        statusTimer = setTimeout(() => (status.value = ''), clearAfter);
    };
    onScopeDispose(() => clearTimeout(statusTimer));

    /** The text with each answered mark, and every copy of it, replaced. */
    const withAnswers = (value: string) => {
        for (const [marker, { answer }] of marks) {
            if (answer !== null) value = value.split(marker).join(answer);
        }

        return value;
    };

    // A mark can come back after its answer: pasted elsewhere, by an undo, or when Vue
    // writes a textarea's old text back at the end of an IME composition. After the
    // render, so that the textarea holding it is told of the change.
    watch(
        text,
        (value) => {
            const answered = withAnswers(value);
            if (answered !== value) text.value = answered;
        },
        { flush: 'post' },
    );

    /** How many damaged marks, or texts that look like one, are in the text. */
    const strayMarks = () => {
        let rest = text.value;
        for (const [marker, { answer }] of marks) {
            rest = rest.split(marker).join('');
            if (answer) rest = rest.split(answer).join('');
        }

        return rest.split(UPLOAD_MARKER_START).length - 1;
    };
    // Those that no upload on its way left there, such as one saved in the post before.
    const knownStrays = ref(0);

    /** Whether part of an unanswered mark is left, when the mark itself is not. */
    const isDamaged = (marker: string) =>
        !text.value.includes(marker) &&
        (text.value.includes(uploadMarkerLabel(marker)) ||
            strayMarks() > knownStrays.value);

    /** Puts the answer in the mark's place. False when the mark isn't in the text. */
    const answerMark = (marker: string, answer: string) => {
        const mark = marks.get(marker)!;
        // The selected text goes only from where it was selected. With a copy of the
        // mark in the text that can't be told, so then it stays.
        const settle = (value: string) => {
            if (answer && value.split(marker).length === 2) {
                value = value.replace(mark.replaces + marker, () => answer);
            }

            return withAnswers(value);
        };
        const found = text.value.includes(marker);
        mark.answer = answer;
        if (found) text.value = settle(text.value);
        // A later image may have been pasted over this one's mark.
        for (const other of pending.value) {
            const later = marks.get(other)!;
            later.replaces = settle(later.replaces);
        }

        return found;
    };

    const upload: EditorImageUploads['upload'] = async (file, insert) => {
        try {
            validateEditorImage(file);
        } catch (error) {
            showStatus(`Error: ${(error as Error).message}`, 3000);
            return;
        }

        const marker = uploadMarker(file.name, text.value, marks);
        if (pending.value.length === 0) knownStrays.value = strayMarks();
        marks.set(marker, { answer: null, replaces: '' });
        status.value = `Uploading ${file.name}...`;
        clearTimeout(statusTimer);
        // Not awaited before the upload starts: the mark goes in while the file is sent.
        const inserting = insert(marker).then((replaces) => {
            marks.get(marker)!.replaces = replaces;
        });
        try {
            const url = await uploadEditorImage(file);
            await inserting;
            const damaged = isDamaged(marker);
            if (answerMark(marker, imageMarkdown(file.name, url))) {
                showStatus('Image uploaded successfully!', 2000);
            } else if (damaged) {
                knownStrays.value++;
                showStatus(
                    `Error: ${file.name} was uploaded, but its mark was changed. Paste it again.`,
                    5000,
                );
            } else if (pending.value.length === 0) {
                // The author deleted the mark, which calls the image off. Another
                // upload's line stays up.
                showStatus('', 0);
            }
        } catch (error) {
            console.error('Image upload error:', error);
            await inserting.catch(() => {});
            const left = isDamaged(marker);
            answerMark(marker, '');
            if (left) knownStrays.value++;
            const reason =
                error instanceof Error ? error.message : 'Upload failed';
            showStatus(
                left
                    ? `Error: ${reason} Part of its mark is still in the text: delete it.`
                    : `Error: ${reason}`,
                left ? 5000 : 3000,
            );
        }
    };

    return {
        status,
        uploading: computed(() => pending.value.length > 0),
        holdsSave: computed(() =>
            pending.value.some(
                (marker) => text.value.includes(marker) || isDamaged(marker),
            ),
        ),
        upload,
    };
};
