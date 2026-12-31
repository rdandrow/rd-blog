import ExpandableMarkdownEditor from '@/components/ExpandableMarkdownEditor.vue';
import Create from '@/pages/Admin/BlogPosts/Create.vue';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { forms } = vi.hoisted(() => ({ forms: [] as any[] }));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');
    return {
        Head: { template: '<div />' },
        Link: { template: '<a><slot /></a>' },
        useForm: (data: any) => {
            const form = reactive({
                ...data,
                errors: {},
                hasErrors: false,
                processing: false,
                clearErrors: vi.fn(),
                transform: vi.fn(),
                post: vi.fn(),
            });
            forms.push(form);
            return form;
        },
    };
});

vi.mock('@/layouts/AppLayout.vue', () => ({
    default: { template: '<div><slot /></div>' },
}));

vi.mock('@/components/ExpandableMarkdownEditor.vue', () => ({
    default: { template: '<div />' },
}));

describe('Create page auto-save', () => {
    beforeEach(() => {
        localStorage.clear();
        forms.length = 0;
    });

    it('does not overwrite a found draft before it is restored or dismissed', async () => {
        const save = () => localStorage.getItem(localStorage.key(0)!);
        vi.useFakeTimers();
        try {
            const first = mount(Create);
            forms[0].title = 'The long earlier draft';
            vi.advanceTimersByTime(30000);
            first.unmount();

            const wrapper = mount(Create);
            await flushPromises();
            forms[1].title = 'Something new';
            vi.advanceTimersByTime(30000);
            expect(save()).toContain('The long earlier draft');

            const restore = wrapper
                .findAll('button')
                .find((button) => button.text().includes('Restore'));
            await restore!.trigger('click');
            expect(forms[1].title).toBe('The long earlier draft');

            forms[1].title = 'Restored, then changed';
            vi.advanceTimersByTime(30000);
            expect(save()).toContain('Restored, then changed');
        } finally {
            vi.useRealTimers();
        }
    });

    it('keeps the auto-saved draft until the server accepts the post', async () => {
        vi.useFakeTimers();
        try {
            const wrapper = mount(Create);
            Object.assign(forms[0], {
                title: 'Title',
                excerpt: 'Excerpt',
                content: 'Content',
            });
            vi.advanceTimersByTime(30000);
            expect(localStorage).toHaveLength(1);

            await wrapper.find('form').trigger('submit');
            await flushPromises();
            const options = forms[0].post.mock.calls[0][1];
            options.onError?.({ featured_image: 'Rejected' });
            expect(localStorage).toHaveLength(1);

            // Auto-save is still running after a rejection
            forms[0].title = 'Changed after the rejection';
            vi.advanceTimersByTime(30000);
            expect(localStorage.getItem(localStorage.key(0)!)).toContain(
                'Changed after the rejection',
            );

            // A lost session redirects to the login page, which has no errors either
            options.onSuccess({ component: 'auth/Login' });
            expect(localStorage).toHaveLength(1);

            options.onSuccess({ component: 'Admin/BlogPosts/Show' });
            expect(localStorage).toHaveLength(0);
            vi.advanceTimersByTime(60000);
            expect(localStorage).toHaveLength(0);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('Create page auto-save while an image uploads', () => {
    beforeEach(() => {
        localStorage.clear();
        forms.length = 0;
    });

    it('waits for the upload, so that no draft keeps its mark', async () => {
        vi.useFakeTimers();
        try {
            const wrapper = mount(Create);
            const editor = wrapper.findComponent(ExpandableMarkdownEditor);
            forms[0].content = 'text ![Uploading shot.png…]()';
            editor.vm.$emit('update:uploading', true);

            vi.advanceTimersByTime(60000);
            expect(localStorage.length).toBe(0);

            forms[0].content = 'text ![shot](/storage/shot.png)';
            editor.vm.$emit('update:uploading', false);
            vi.advanceTimersByTime(30000);
            expect(localStorage.getItem(localStorage.key(0)!)).toContain(
                '/storage/shot.png',
            );
            wrapper.unmount();
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('Create page: a tag error', () => {
    beforeEach(() => {
        localStorage.clear();
        forms.length = 0;
    });

    it('goes away when the form is submitted', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const wrapper = mount(Create);
        Object.assign(forms[0], {
            title: 'Title',
            excerpt: 'Excerpt',
            content: 'Content',
            tags: ['vue'],
        });
        await flushPromises();
        await wrapper.find('#tags').setValue('vue');
        await wrapper.find('#tags').trigger('keydown', { key: 'Enter' });
        expect(wrapper.text()).toContain('Tag already exists');

        await wrapper.find('form').trigger('submit');
        await flushPromises();

        expect(forms[0].post).toHaveBeenCalledTimes(1);
        expect(wrapper.text()).not.toContain('Tag already exists');
    });
});
