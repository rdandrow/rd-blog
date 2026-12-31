import { useAutoSave } from '@/composables/useAutoSave';
import { computed, onMounted, ref, type ComputedRef, type Ref } from 'vue';

/** The fields of the post form that an auto-saved draft holds. */
export type PostDraftFields = {
    title: string;
    excerpt: string;
    content: string;
    featured_image: string | null;
    tags: string[];
    is_featured: boolean;
    is_published: boolean;
    published_at: string | null;
};

const AUTO_SAVE_INTERVAL = 30000;

/**
 * Auto-saves the post form to local storage, and offers a draft left from an earlier
 * session. While that offer waits for an answer nothing is saved, or the draft would
 * be overwritten. The draft is kept until the server has accepted the post.
 *
 * `restore` copies a draft into the form; the edit page also restores the version the
 * draft was based on. Nothing is saved while `paused` either: the text then holds the
 * mark of an image still uploading, which a draft would keep for good.
 */
export const usePostDraft = <
    T extends PostDraftFields & Record<string, unknown>,
>(
    key: string,
    data: ComputedRef<T>,
    form: PostDraftFields,
    restore?: (draft: Partial<T>) => void,
    paused?: Ref<boolean>,
) => {
    const {
        error,
        lastSaved,
        restoreDraft,
        clearDraft,
        startAutoSave,
        stopAutoSave,
        getLastSavedText,
    } = useAutoSave(key, data, AUTO_SAVE_INTERVAL, undefined, paused);

    const draft = ref<Partial<T> | null>(null);
    const draftFound = computed(() => draft.value !== null);

    const restoreFoundDraft = () => {
        const found = draft.value;
        if (found) {
            form.title = found.title || '';
            form.excerpt = found.excerpt || '';
            form.content = found.content || '';
            form.featured_image = found.featured_image || '';
            form.tags = found.tags || [];
            form.is_featured = found.is_featured || false;
            form.is_published = found.is_published || false;
            form.published_at = found.published_at || null;
            restore?.(found);
        }
        draft.value = null;
        startAutoSave();
    };

    const dismissFoundDraft = () => {
        clearDraft();
        draft.value = null;
        startAutoSave();
    };

    /** For a save's onSuccess: drop the draft once the post was actually saved. */
    const onSaved = (page: { component?: string }) => {
        // A lost session redirects to the login page, which is also a "success".
        if (page.component !== 'Admin/BlogPosts/Show') return;
        clearDraft();
        stopAutoSave();
    };

    onMounted(() => {
        draft.value = (restoreDraft() as Partial<T> | null) ?? null;
        if (!draft.value) startAutoSave();
    });

    return {
        autoSaveError: error,
        /**
         * "Draft saved ..." text, or null before the first save. A function, not a
         * computed: the relative time changes while lastSaved doesn't, so it's read
         * at each render.
         */
        savedText: () => (lastSaved.value ? getLastSavedText() : null),
        draftFound,
        restoreFoundDraft,
        dismissFoundDraft,
        onSaved,
    };
};
