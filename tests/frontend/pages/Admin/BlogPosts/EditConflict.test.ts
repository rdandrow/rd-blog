import Edit from '@/pages/Admin/BlogPosts/Edit.vue';
import { router } from '@inertiajs/vue3';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Real composables (form errors, auto-save); only Inertia and heavy children are mocked.
const { forms } = vi.hoisted(() => ({ forms: [] as any[] }));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');
    return {
        Head: { template: '<div />' },
        router: { post: vi.fn() },
        useForm: (data: any) => {
            const form = reactive({
                ...data,
                errors: {},
                hasErrors: false,
                processing: false,
                clearErrors: vi.fn(),
                transform: vi.fn(),
                put: vi.fn(),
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

const post = {
    id: 7,
    title: 'Title',
    slug: 'title',
    excerpt: 'Excerpt',
    content: 'Content',
    featured_image: null,
    tags: [],
    is_featured: false,
    is_published: true,
    published_at: '2026-01-01T10:00:00.000000Z',
    reading_time: 1,
    created_at: '2026-01-01T10:00:00.000000Z',
    updated_at: '2026-01-02T10:00:00.000000Z',
} as any;

const conflict = 'This post was changed since you opened it.';

const mountEdit = () => {
    const wrapper = mount(Edit, { props: { post } });
    return { wrapper, form: forms[forms.length - 1] };
};

describe('Edit page: the post changed since the form was loaded', () => {
    beforeEach(() => {
        localStorage.clear();
        forms.length = 0;
        vi.clearAllMocks();
    });

    it('sends the version it loaded, and shows the conflict error', async () => {
        const { wrapper, form } = mountEdit();

        await wrapper.find('form').trigger('submit');
        await flushPromises();

        expect(form.updated_at).toBe(post.updated_at);
        form.put.mock.calls[0][1].onError({ updated_at: conflict });
        await flushPromises();
        expect(wrapper.text()).toContain(conflict);
    });

    it('does the same when the form uploads an image', async () => {
        const { wrapper, form } = mountEdit();
        form.featured_image_file = new File(['x'], 'x.png', {
            type: 'image/png',
        });

        await wrapper.find('form').trigger('submit');
        await flushPromises();

        const [, data, options] = vi.mocked(router.post).mock.calls[0] as any;
        expect(data.get('updated_at')).toBe(post.updated_at);
        options.onError({ updated_at: conflict });
        await flushPromises();
        expect(wrapper.text()).toContain(conflict);
    });

    it('keeps the version a restored auto-save was based on', async () => {
        const older = '2026-01-01T12:00:00.000000Z';
        localStorage.setItem(
            'blog-post-edit-draft-7',
            JSON.stringify({
                timestamp: Date.now(),
                data: { title: 'Auto-saved', updated_at: older },
            }),
        );
        const { wrapper, form } = mountEdit();
        await flushPromises();

        const restore = wrapper
            .findAll('button')
            .find((button) => button.text().includes('Restore'));
        await restore!.trigger('click');

        expect(form.title).toBe('Auto-saved');
        expect(form.updated_at).toBe(older);
    });

    it('keeps the auto-save until the server accepts the save', async () => {
        const key = 'blog-post-edit-draft-7';
        const { wrapper, form } = mountEdit();
        localStorage.setItem(key, '{"timestamp":0,"data":{}}');

        await wrapper.find('form').trigger('submit');
        await flushPromises();
        const options = form.put.mock.calls[0][1];
        options.onError({ updated_at: conflict });
        expect(localStorage.getItem(key)).not.toBeNull();

        options.onSuccess();
        expect(localStorage.getItem(key)).toBeNull();
    });

    it('ignores a second submit while an image upload is running', async () => {
        const { wrapper, form } = mountEdit();
        form.featured_image_file = new File(['x'], 'x.png', {
            type: 'image/png',
        });

        await wrapper.find('form').trigger('submit');
        await wrapper.find('form').trigger('submit');
        await flushPromises();
        expect(router.post).toHaveBeenCalledTimes(1);
        expect(
            wrapper.find('button[type="submit"]').attributes('disabled'),
        ).toBeDefined();

        const options = vi.mocked(router.post).mock.calls[0][2] as any;
        options.onFinish();
        await wrapper.find('form').trigger('submit');
        await flushPromises();
        expect(router.post).toHaveBeenCalledTimes(2);
    });

    it('saves the version along with an auto-save', async () => {
        vi.useFakeTimers();
        try {
            const { form } = mountEdit();
            form.title = 'Changed';
            vi.advanceTimersByTime(30000);

            const saved = JSON.parse(
                localStorage.getItem('blog-post-edit-draft-7')!,
            );
            expect(saved.data.updated_at).toBe(post.updated_at);
        } finally {
            vi.useRealTimers();
        }
    });
});
