import {
    imageMarkdown,
    uploadEditorImage,
    uploadMarker,
    validateEditorImage,
} from '@/lib/editorImageUpload';
import {
    computed,
    onScopeDispose,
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
    /** Uploads the file. `insert` puts the mark at the caret. */
    upload: (
        file: File,
        insert: (marker: string) => void | Promise<void>,
    ) => Promise<void>;
}

/** Provided by whatever outlives the editor, so its uploads do too. */
export const editorImageUploadsKey: InjectionKey<EditorImageUploads> =
    Symbol('editorImageUploads');

export const useEditorImageUploads = (
    text: Ref<string>,
): EditorImageUploads => {
    const status = ref('');
    const pending = ref(0);
    let statusTimer: ReturnType<typeof setTimeout> | undefined;

    const showStatus = (message: string, clearAfter: number) => {
        status.value = message;
        clearTimeout(statusTimer);
        statusTimer = setTimeout(() => (status.value = ''), clearAfter);
    };
    onScopeDispose(() => clearTimeout(statusTimer));

    /** False when the author has deleted the mark, which calls the image off. */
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

        const marker = uploadMarker(file.name, text.value);
        pending.value++;
        status.value = `Uploading ${file.name}...`;
        clearTimeout(statusTimer);
        try {
            await insert(marker);
            const url = await uploadEditorImage(file);
            if (replaceMarker(marker, imageMarkdown(file.name, url))) {
                showStatus('Image uploaded successfully!', 2000);
            } else {
                showStatus('', 0);
            }
        } catch (error) {
            console.error('Image upload error:', error);
            replaceMarker(marker, '');
            showStatus(
                `Error: ${error instanceof Error ? error.message : 'Upload failed'}`,
                3000,
            );
        } finally {
            pending.value--;
        }
    };

    return { status, uploading: computed(() => pending.value > 0), upload };
};
