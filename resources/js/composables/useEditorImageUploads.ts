import {
    findStrayMarkers,
    imageMarkdown,
    markerLikeness,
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
        for (const [marker, { answer, replaces }] of marks) {
            if (answer === null) continue;
            // With a copy of the mark in the text, which one follows the selected text
            // can't be told, so then that stays.
            if (answer && value.split(marker).length === 2) {
                value = value.replace(replaces + marker, () => answer);
            }
            value = value.split(marker).join(answer);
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

    /** Damaged marks in the text, and other text that looks like one. */
    const strayMarks = () => {
        let rest = text.value;
        for (const [marker, { answer }] of marks) {
            rest = rest.split(marker).join('\n');
            if (answer) rest = rest.split(answer).join('\n');
        }

        return findStrayMarkers(rest);
    };
    // Those in the text before the uploads now on their way, such as one saved in the
    // post earlier.
    let knownStrays: string[] = [];

    /**
     * Whether part of a mark is left in the text, when the mark itself is not. Changed
     * wording is taken for the mark it is most like, as another may have been deleted.
     */
    const isDamaged = (marker: string) => {
        if (text.value.includes(marker)) return false;
        if (text.value.includes(uploadMarkerLabel(marker))) return true;

        return strayMarks().some(
            (stray) =>
                !knownStrays.includes(stray) &&
                [...marks.keys()].every(
                    (other) =>
                        markerLikeness(stray, other) <=
                        markerLikeness(stray, marker),
                ),
        );
    };

    /** Puts the answer in the mark's place. False when the mark isn't in the text. */
    const answerMark = (marker: string, answer: string) => {
        const mark = marks.get(marker)!;
        const found = text.value.includes(marker);
        mark.answer = answer;
        // A mark that was cut may be pasted after the same words somewhere else.
        if (!found) mark.replaces = '';
        if (found) text.value = withAnswers(text.value);
        // A later image may have been pasted over this one's mark.
        for (const other of pending.value) {
            const later = marks.get(other)!;
            later.replaces = withAnswers(later.replaces);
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
        if (pending.value.length === 0) knownStrays = strayMarks();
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
                showStatus(
                    `Error: ${file.name} was uploaded, but its mark was changed. Paste it again.`,
                    5000,
                );
            } else if (
                pending.value.length === 0 &&
                !status.value.startsWith('Error')
            ) {
                // The author deleted the mark, which calls the image off. Another
                // upload's line, or its error, stays up.
                showStatus('', 0);
            }
        } catch (error) {
            console.error('Image upload error:', error);
            await inserting.catch(() => {});
            const left = isDamaged(marker);
            answerMark(marker, '');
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
