import { ComputedRef, onMounted, onUnmounted, ref, Ref } from 'vue';

interface AutoSaveData<T = Record<string, unknown>> {
    timestamp: number;
    data: T;
}

type FormDataSource<T> = T | Ref<T> | ComputedRef<T>;

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const useAutoSave = <T extends Record<string, unknown>>(
    storageKey: string,
    formData: FormDataSource<T>,
    intervalMs: number = 30000,
    expirationMs: number = SEVEN_DAYS_MS,
    paused?: Ref<boolean>,
) => {
    const lastSaved = ref<Date | null>(null);
    const hasDraft = ref(false);
    const error = ref<string | null>(null);
    let autoSaveInterval: ReturnType<typeof setInterval> | null = null;
    let lastSavedData: string | null = null;

    // Helper to get the current form data value
    const getFormData = (): T => {
        // Handle computed refs and regular refs
        if (
            'value' in formData &&
            (formData as Ref<T> | ComputedRef<T>).value !== undefined
        ) {
            return (formData as Ref<T> | ComputedRef<T>).value;
        }
        // Handle plain objects
        return formData as T;
    };

    // Check for existing draft on mount
    const checkForDraft = (): AutoSaveData<T> | null => {
        try {
            const savedData = localStorage.getItem(storageKey);
            if (savedData) {
                const parsed: AutoSaveData<T> = JSON.parse(savedData);
                // Check if draft is within expiration time
                const expirationThreshold = Date.now() - expirationMs;
                if (parsed.timestamp > expirationThreshold) {
                    error.value = null; // Clear any previous errors
                    return parsed;
                } else {
                    // Remove stale draft
                    localStorage.removeItem(storageKey);
                }
            }
        } catch (err) {
            const errorMessage =
                'Auto-save unavailable. Your changes may not be saved.';
            error.value = errorMessage;
            console.error('Error checking for draft:', err);
            try {
                localStorage.removeItem(storageKey);
            } catch {
                // Silently fail cleanup if localStorage is completely unavailable
            }
        }
        return null;
    };

    // Save draft to localStorage
    const saveDraft = () => {
        try {
            const currentData = getFormData();
            const dataToSave: AutoSaveData<T> = {
                timestamp: Date.now(),
                data: { ...currentData } as T,
            };
            const serialized = JSON.stringify(dataToSave);
            localStorage.setItem(storageKey, serialized);
            lastSavedData = JSON.stringify(currentData);
            lastSaved.value = new Date();
            hasDraft.value = true;
            error.value = null; // Clear error on successful save
        } catch (err) {
            const errorMessage =
                'Failed to auto-save. Please save your work manually.';
            error.value = errorMessage;
            console.error('Error saving draft:', err);
        }
    };

    // Restore draft from localStorage
    const restoreDraft = (): T | null => {
        const draft = checkForDraft();
        if (draft) {
            hasDraft.value = true;
            // Update lastSavedData to prevent immediate re-save
            lastSavedData = JSON.stringify(draft.data);
            return draft.data;
        }
        return null;
    };

    // Clear draft from localStorage
    const clearDraft = () => {
        try {
            localStorage.removeItem(storageKey);
            hasDraft.value = false;
            lastSaved.value = null;
            lastSavedData = null;
            error.value = null; // Clear error when draft is cleared
        } catch (err) {
            // Clearing draft is not critical - don't set error state
            console.error('Error clearing draft:', err);
        }
    };

    // Start auto-save interval
    const startAutoSave = () => {
        if (autoSaveInterval) return;

        // Initialize lastSavedData with current form state to prevent immediate save
        if (lastSavedData === null) {
            const currentData = getFormData();
            lastSavedData = JSON.stringify(currentData);
        }

        autoSaveInterval = setInterval(() => {
            if (paused?.value) return;

            const currentData = getFormData();
            // Only save if there's content
            const hasContent = Object.values(currentData).some((value) => {
                if (typeof value === 'string') return value.trim().length > 0;
                if (Array.isArray(value)) return value.length > 0;
                return value != null;
            });

            if (hasContent) {
                // Check if data has changed since last save
                const currentSerialized = JSON.stringify(currentData);

                // Only save if data is different from last saved state
                if (currentSerialized !== lastSavedData) {
                    saveDraft();
                }
            }
        }, intervalMs);
    };

    // Stop auto-save interval
    const stopAutoSave = () => {
        if (autoSaveInterval) {
            clearInterval(autoSaveInterval);
            autoSaveInterval = null;
        }
    };

    // The relative time goes stale while nothing else redraws the page, so a clock
    // that whoever renders the text depends on ticks while the page is open.
    // It starts once mounted: a server-side render never unmounts to stop it.
    const clock = ref(0);
    let clockInterval: ReturnType<typeof setInterval> | undefined;
    onMounted(() => {
        clockInterval = setInterval(() => clock.value++, 15000);
    });

    // Format last saved time
    const getLastSavedText = (): string => {
        void clock.value;
        if (!lastSaved.value) return '';

        const now = new Date();
        const diff = now.getTime() - lastSaved.value.getTime();
        const seconds = Math.floor(diff / 1000);
        const minutes = Math.floor(seconds / 60);

        if (seconds < 60) return 'just now';
        if (minutes === 1) return '1 minute ago';
        if (minutes < 60) return `${minutes} minutes ago`;

        return lastSaved.value.toLocaleTimeString(undefined, {
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    // Cleanup on unmount
    onUnmounted(() => {
        stopAutoSave();
        clearInterval(clockInterval);
    });

    return {
        error,
        lastSaved,
        hasDraft,
        checkForDraft,
        saveDraft,
        restoreDraft,
        clearDraft,
        startAutoSave,
        stopAutoSave,
        getLastSavedText,
    };
};
