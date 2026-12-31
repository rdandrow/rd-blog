import ExpandableMarkdownEditor from '@/components/ExpandableMarkdownEditor.vue';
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
                setError: (errors: any) => Object.assign(form.errors, errors),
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

const mountEdit = (overrides: Record<string, unknown> = {}) => {
    const wrapper = mount(Edit, { props: { post: { ...post, ...overrides } } });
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

    it('sends every tag when the form uploads an image', async () => {
        const { wrapper, form } = mountEdit({ tags: ['vue', 'testing'] });
        form.featured_image_file = new File(['x'], 'x.png', {
            type: 'image/png',
        });

        await wrapper.find('form').trigger('submit');
        await flushPromises();

        const [, data] = vi.mocked(router.post).mock.calls[0] as any;
        expect(data.get('tags[0]')).toBe('vue');
        expect(data.get('tags[1]')).toBe('testing');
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

        // A lost session redirects to the login page, which has no errors either
        options.onSuccess({ component: 'auth/Login' });
        expect(localStorage.getItem(key)).not.toBeNull();

        options.onSuccess({ component: 'Admin/BlogPosts/Show' });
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

    it('shows field errors when the form uploads an image', async () => {
        const { wrapper, form } = mountEdit();
        form.featured_image_file = new File(['x'], 'x.png', {
            type: 'image/png',
        });
        await wrapper.find('form').trigger('submit');
        await flushPromises();

        const options = vi.mocked(router.post).mock.calls[0][2] as any;
        options.onError({ title: 'The title is too long.' });
        await flushPromises();
        expect(wrapper.text()).toContain('The title is too long.');
    });

    it('drops a chosen file when switching back to an image address', async () => {
        const { wrapper, form } = mountEdit();
        const [url, file] = wrapper.findAll('input[type="radio"]');
        await file.trigger('change');
        form.featured_image_file = new File(['x'], 'x.png');
        // A browser renders before the next click; the field reads the form from props.
        await flushPromises();

        await url.trigger('change');

        expect(form.featured_image_file).toBeNull();
    });

    it('shows an image address as it is typed, but not an upload path', async () => {
        const { wrapper, form } = mountEdit();
        const box = wrapper.find('#featured_image_url');

        await box.setValue('h');
        expect((box.element as HTMLInputElement).value).toBe('h');
        expect(form.featured_image).toBe('h');

        form.featured_image = '/storage/blog-images/x.png';
        await flushPromises();
        expect((box.element as HTMLInputElement).value).toBe('');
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

describe('Edit page auto-save while an image uploads', () => {
    beforeEach(() => {
        localStorage.clear();
        forms.length = 0;
    });

    it('waits for the upload, so that no draft keeps its mark', async () => {
        vi.useFakeTimers();
        try {
            const { wrapper, form } = mountEdit();
            const editor = wrapper.findComponent(ExpandableMarkdownEditor);
            form.content = 'text ![Uploading shot.png…]()';
            editor.vm.$emit('update:uploading', true);

            vi.advanceTimersByTime(60000);
            expect(localStorage.length).toBe(0);

            form.content = 'text ![shot](/storage/shot.png)';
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
