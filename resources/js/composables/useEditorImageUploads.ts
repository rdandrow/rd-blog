import {
    imageMarkdown,
    uploadEditorImage,
    uploadMarker,
    uploadMarkerLabel,
    validateEditorImage,
    withoutDeadMarkers,
} from '@/lib/editorImageUpload';
import {
    computed,
    onScopeDispose,
    reactive,
    ref,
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
 */
export interface EditorImageUploads {
    /** What to tell the author; a message that starts with "Error" is one. */
    status: Ref<string>;
    uploading: ComputedRef<boolean>;
    /**
     * The mark of an image on its way is in the text, so a save now would keep it. An
     * upload whose mark the author deleted doesn't count: it may never be answered.
     */
    holdsSave: ComputedRef<boolean>;
    /**
     * Uploads the file. `insert` puts the mark at the caret and returns the text it
     * replaced, which a failed upload puts back.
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
    // The mark of each upload not yet answered.
    const pending = reactive(new Set<string>());
    let statusTimer: ReturnType<typeof setTimeout> | undefined;

    const showStatus = (message: string, clearAfter: number) => {
        status.value = message;
        clearTimeout(statusTimer);
        statusTimer = setTimeout(() => (status.value = ''), clearAfter);
    };
    onScopeDispose(() => clearTimeout(statusTimer));

    /**
     * False when the mark is no longer in the text as it was written. The author may
     * have copied it: `copies` takes the place of every mark after the first.
     */
    const replaceMarker = (
        marker: string,
        replacement: string,
        copies: string,
    ) => {
        const [before, ...after] = text.value.split(marker);
        if (after.length === 0) return false;
        text.value = before + replacement + after.join(copies);

        return true;
    };

    const upload: EditorImageUploads['upload'] = async (file, insert) => {
        try {
            validateEditorImage(file);
        } catch (error) {
            showStatus(`Error: ${(error as Error).message}`, 3000);
            return;
        }

        const marker = uploadMarker(file.name, text.value, pending);
        pending.add(marker);
        status.value = `Uploading ${file.name}...`;
        clearTimeout(statusTimer);
        // Not awaited before the upload starts: the mark goes in while the file is sent.
        const inserting = insert(marker);
        try {
            const url = await uploadEditorImage(file);
            await inserting;
            const image = imageMarkdown(file.name, url);
            if (replaceMarker(marker, image, image)) {
                showStatus('Image uploaded successfully!', 2000);
            } else if (text.value.includes(uploadMarkerLabel(marker))) {
                showStatus(
                    `Error: ${file.name} was uploaded, but its mark was changed. Paste it again.`,
                    5000,
                );
            } else if (pending.size === 1) {
                // The author deleted the mark, which calls the image off. Another
                // upload's line stays up.
                showStatus('', 0);
            }
        } catch (error) {
            console.error('Image upload error:', error);
            // The text may hold the mark of an upload that has been answered since.
            const replaced = await inserting.catch(() => '');
            replaceMarker(marker, withoutDeadMarkers(replaced, pending), '');
            showStatus(
                `Error: ${error instanceof Error ? error.message : 'Upload failed'}`,
                3000,
            );
        } finally {
            pending.delete(marker);
        }
    };

    return {
        status,
        uploading: computed(() => pending.size > 0),
        holdsSave: computed(() =>
            [...pending].some((marker) =>
                text.value.includes(uploadMarkerLabel(marker)),
            ),
        ),
        upload,
    };
};
