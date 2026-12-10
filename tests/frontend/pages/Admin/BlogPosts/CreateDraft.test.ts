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
            options.onError({ featured_image: 'Rejected' });
            expect(localStorage).toHaveLength(1);

            // Auto-save is still running after a rejection
            forms[0].title = 'Changed after the rejection';
            vi.advanceTimersByTime(30000);
            expect(localStorage.getItem(localStorage.key(0)!)).toContain(
                'Changed after the rejection',
            );

            options.onSuccess();
            expect(localStorage).toHaveLength(0);
            vi.advanceTimersByTime(60000);
            expect(localStorage).toHaveLength(0);
        } finally {
            vi.useRealTimers();
        }
    });
});
