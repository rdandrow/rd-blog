import {
    imageMarkdown,
    uploadEditorImage,
    uploadMarker,
    validateEditorImage,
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

    /** False when the mark is no longer in the text as it was written. */
    const replaceMarker = (marker: string, replacement: string) => {
        if (!text.value.includes(marker)) return false;
        text.value = text.value.replace(marker, () => replacement);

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
            if (replaceMarker(marker, imageMarkdown(file.name, url))) {
                showStatus('Image uploaded successfully!', 2000);
            } else {
                showStatus(
                    `Error: ${file.name} was uploaded, but its mark is gone from the text. Paste it again.`,
                    5000,
                );
            }
        } catch (error) {
            console.error('Image upload error:', error);
            replaceMarker(marker, await inserting.catch(() => ''));
            showStatus(
                `Error: ${error instanceof Error ? error.message : 'Upload failed'}`,
                3000,
            );
        } finally {
            pending.delete(marker);
        }
    };

    return { status, uploading: computed(() => pending.size > 0), upload };
};
