import Create from '@/pages/Admin/BlogPosts/Create.vue';
import Edit from '@/pages/Admin/BlogPosts/Edit.vue';
import { router } from '@inertiajs/vue3';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// `sent` holds what the server would receive: the form's data after its transform.
const { sent, forms } = vi.hoisted(() => ({
    sent: [] as any[],
    forms: [] as any[],
}));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');
    return {
        Head: { template: '<div />' },
        Link: { template: '<a><slot /></a>' },
        router: { post: vi.fn() },
        useForm: (data: any) => {
            let transform = (values: any) => values;
            const send = () => {
                const values = Object.fromEntries(
                    Object.keys(data).map((key) => [key, form[key]]),
                );
                sent.push(transform(values));
            };
            const form: any = reactive({
                ...data,
                errors: {},
                hasErrors: false,
                processing: false,
                clearErrors: () => {},
                transform: (callback: any) => {
                    transform = callback;
                },
                put: send,
                post: send,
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

const post = (published_at: string | null) =>
    ({
        id: 7,
        title: 'Title',
        slug: 'title',
        excerpt: 'Excerpt',
        content: 'Content',
        featured_image: null,
        tags: [],
        is_featured: false,
        is_published: true,
        published_at,
        reading_time: 1,
        created_at: '2026-01-01T10:00:00.000000Z',
        updated_at: '2026-01-02T10:00:00.000000Z',
    }) as any;

const dateBox = (wrapper: any) =>
    wrapper.find('#published_at').element as HTMLInputElement;

describe('publish date, for an author in New York', () => {
    beforeEach(() => {
        // CI runs in UTC, where local and UTC times are the same and nothing can fail.
        vi.stubEnv('TZ', 'America/New_York');
        localStorage.clear();
        sent.length = 0;
        forms.length = 0;
    });

    it('runs in New York time', () => {
        expect(new Date('2026-01-15T12:00:00Z').getHours()).toBe(7);
    });

    it.each([
        ['winter', '2026-01-15T20:00:00.000000Z', '2026-01-15T15:00'],
        ['summer', '2026-07-15T19:00:00.000000Z', '2026-07-15T15:00'],
        ['another UTC day', '2026-01-16T02:30:00.000000Z', '2026-01-15T21:30'],
    ])(
        'edits in local time and saves the same moment (%s)',
        async (_, utc, local) => {
            const wrapper = mount(Edit, { props: { post: post(utc) } });
            expect(dateBox(wrapper).value).toBe(local);

            await wrapper.find('form').trigger('submit');
            await flushPromises();

            expect(new Date(sent[0].published_at).getTime()).toBe(
                new Date(utc).getTime(),
            );
            expect(sent[0].published_at).toMatch(/Z$/);
        },
    );

    it('sends the same moment when the edit uploads an image', async () => {
        const wrapper = mount(Edit, {
            props: { post: post('2026-01-15T20:00:00.000000Z') },
        });
        forms[0].featured_image_file = new File(['x'], 'x.png', {
            type: 'image/png',
        });

        await wrapper.find('form').trigger('submit');
        await flushPromises();

        const data = vi.mocked(router.post).mock.calls[0][1] as FormData;
        expect(data.get('published_at')).toBe('2026-01-15T20:00:00.000Z');
    });

    it('schedules a new post for the local time that was picked', async () => {
        const wrapper = mount(Create);
        Object.assign(forms[0], {
            title: 'Title',
            excerpt: 'Excerpt',
            content: 'Content',
            is_published: true,
        });
        await flushPromises();
        await wrapper.find('#published_at').setValue('2026-07-15T15:00');

        await wrapper.find('form').trigger('submit');
        await flushPromises();

        expect(sent[0].published_at).toBe('2026-07-15T19:00:00.000Z');
    });

    it('sends no date when the box is cleared', async () => {
        const wrapper = mount(Edit, {
            props: { post: post('2026-01-15T20:00:00.000000Z') },
        });
        await wrapper.find('#published_at').setValue('');

        await wrapper.find('form').trigger('submit');
        await flushPromises();

        expect(sent[0].published_at).toBeNull();
    });
});
