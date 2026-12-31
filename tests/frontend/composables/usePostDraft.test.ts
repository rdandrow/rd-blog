import { usePostDraft, type PostDraftFields } from '@/composables/usePostDraft';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, reactive, ref, type Ref } from 'vue';

const KEY = 'post-draft-test';

const emptyForm = (): PostDraftFields & { updated_at: string } => ({
    title: '',
    excerpt: '',
    content: '',
    featured_image: '',
    tags: [],
    is_featured: false,
    is_published: false,
    published_at: null,
    updated_at: 'loaded-version',
});

const mountDraft = (restore?: (draft: any) => void, paused?: Ref<boolean>) => {
    const form = reactive(emptyForm());
    let draft!: ReturnType<typeof usePostDraft>;
    const wrapper = mount(
        defineComponent({
            setup() {
                draft = usePostDraft(
                    KEY,
                    computed(() => ({ ...form })),
                    form,
                    restore,
                    paused,
                );
                // As the form header shows it: read while rendering.
                return () => draft.savedText() ?? '';
            },
        }),
    );
    return { form, draft, wrapper, shown: () => wrapper.text() };
};

const saveDraft = (data: Record<string, unknown>) =>
    localStorage.setItem(KEY, JSON.stringify({ timestamp: Date.now(), data }));

describe('usePostDraft', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('restores every field of a found draft', () => {
        saveDraft({
            title: 'T',
            excerpt: 'E',
            content: 'C',
            featured_image: 'https://example.com/i.jpg',
            tags: ['a', 'b'],
            is_featured: true,
            is_published: true,
            published_at: '2026-05-01T09:30',
        });
        const { form, draft } = mountDraft();
        expect(draft.draftFound.value).toBe(true);

        draft.restoreFoundDraft();

        expect({ ...form }).toEqual({
            title: 'T',
            excerpt: 'E',
            content: 'C',
            featured_image: 'https://example.com/i.jpg',
            tags: ['a', 'b'],
            is_featured: true,
            is_published: true,
            published_at: '2026-05-01T09:30',
            updated_at: 'loaded-version',
        });
        expect(draft.draftFound.value).toBe(false);
    });

    it('passes the draft to the page for its own fields', () => {
        saveDraft({ title: 'T', updated_at: 'draft-version' });
        const restore = vi.fn();
        const { draft } = mountDraft(restore);

        draft.restoreFoundDraft();

        expect(restore).toHaveBeenCalledWith(
            expect.objectContaining({ updated_at: 'draft-version' }),
        );
    });

    it('forgets a dismissed draft and starts saving', () => {
        saveDraft({ title: 'Old' });
        const { form, draft } = mountDraft();

        draft.dismissFoundDraft();
        form.title = 'New';
        vi.advanceTimersByTime(30000);

        expect(form.title).toBe('New');
        expect(localStorage.getItem(KEY)).toContain('New');
        expect(localStorage.getItem(KEY)).not.toContain('Old');
    });

    it('offers nothing when there is no draft, and saves from the start', () => {
        const { form, draft } = mountDraft();
        expect(draft.draftFound.value).toBe(false);
        expect(draft.savedText()).toBeNull();

        form.title = 'Typed';
        vi.advanceTimersByTime(30000);

        expect(localStorage.getItem(KEY)).toContain('Typed');
        expect(draft.savedText()).toEqual(expect.any(String));
    });

    it('keeps the "saved" time current between saves', () => {
        vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
        const { form, draft } = mountDraft();
        form.title = 'Typed';
        vi.advanceTimersByTime(30000);
        const justSaved = draft.savedText();

        // Nothing new to save, so lastSaved stays put while the clock moves on
        vi.setSystemTime(new Date('2026-12-14T10:07:30Z'));

        expect(draft.savedText()).not.toBe(justSaved);
    });

    it('saves nothing while it is paused, and catches up afterwards', () => {
        const paused = ref(true);
        const { form } = mountDraft(undefined, paused);
        form.content = 'text ![Uploading shot.png…]()';

        vi.advanceTimersByTime(60000);
        expect(localStorage.getItem(KEY)).toBeNull();

        form.content = 'text ![shot](/storage/shot.png)';
        paused.value = false;
        vi.advanceTimersByTime(30000);
        expect(JSON.parse(localStorage.getItem(KEY)!).data.content).toBe(
            'text ![shot](/storage/shot.png)',
        );
    });

    it('stops every timer it started once the page is left', () => {
        // Not vi.getTimerCount(): Vue's dev build starts a timer of its own at the
        // first mount in a file, which would make this depend on test order.
        const started = vi.spyOn(globalThis, 'setInterval');
        const stopped = vi.spyOn(globalThis, 'clearInterval');
        const { wrapper } = mountDraft();
        const timers = started.mock.results.map((result) => result.value);
        // The auto-save and the "saved" clock.
        expect(timers).toHaveLength(2);

        wrapper.unmount();

        expect(stopped.mock.calls.map(([timer]) => timer)).toEqual(
            expect.arrayContaining(timers),
        );
    });

    it('redraws the "saved" time while the author is idle', async () => {
        vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
        const { form, shown } = mountDraft();
        form.title = 'Typed';
        await vi.advanceTimersByTimeAsync(30000);
        expect(shown()).toBe('just now');

        // Nothing is typed and nothing new is saved: only the clock moves.
        await vi.advanceTimersByTimeAsync(5 * 60000);

        expect(shown()).toBe('5 minutes ago');
    });
});
