import BlogSimple from '@/pages/BlogSimple.vue';
import type { BlogPost, SearchFilters } from '@/types';
import { router, usePage } from '@inertiajs/vue3';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@inertiajs/vue3', () => ({
    Head: { name: 'Head', template: '<div />' },
    Link: {
        name: 'Link',
        template: '<a :href="href"><slot /></a>',
        props: ['href'],
    },
    router: { get: vi.fn(), post: vi.fn() },
    usePage: vi.fn(),
}));

const post = (id: number, overrides: Partial<BlogPost> = {}): BlogPost => ({
    id,
    title: `Post ${id}`,
    excerpt: 'Excerpt',
    slug: `post-${id}`,
    featured_image: null,
    author: { id: 1, name: 'Jane' },
    published_at: '2026-01-01T00:00:00.000000Z',
    reading_time: 1,
    tags: [],
    is_featured: false,
    ...overrides,
});

const mountPage = ({
    posts = [post(1)],
    featured = [] as BlogPost[],
    filters = {} as SearchFilters,
    perPage = 10,
} = {}) => {
    const props = {
        auth: { user: null },
        featured_posts: featured,
        filters,
        perPageOptions: [10, 25, 50],
        posts: {
            data: posts,
            current_page: 1,
            last_page: 3,
            per_page: perPage,
            total: 60,
            from: 1,
            to: 10,
            prev_page_url: null,
            next_page_url: null,
            links: [],
        },
    };
    vi.mocked(usePage).mockReturnValue({ props } as any);

    return mount(BlogSimple, { global: { mocks: { $page: { props } } } });
};

describe('BlogSimple', () => {
    beforeEach(() => vi.clearAllMocks());

    it('lists every post the server sends, including featured ones', () => {
        const wrapper = mountPage({
            posts: [post(1), post(2, { is_featured: true })],
        });

        expect(wrapper.text()).toContain('Post 1');
        expect(wrapper.text()).toContain('Post 2');
    });

    it('says so when there are no posts', () => {
        expect(mountPage({ posts: [] }).text()).toContain('No posts found.');
        expect(mountPage().text()).not.toContain('No posts found.');
    });

    it('leaves out the list when only featured posts match', () => {
        const wrapper = mountPage({
            posts: [],
            featured: [post(1, { is_featured: true })],
        });

        expect(wrapper.text()).toContain('Post 1');
        expect(wrapper.text()).not.toContain('No posts found.');
        expect(wrapper.text()).not.toContain('Recent Posts');
    });

    it('starts again from page 1 with the filters when the per-page choice changes', async () => {
        const wrapper = mountPage({ filters: { tag: 'Vue' } });

        await wrapper.get('#posts-per-page').setValue('25');

        expect(router.get).toHaveBeenCalledWith('/blog', {
            tag: 'Vue',
            per_page: 25,
        });

        await mountPage({ perPage: 25 }).get('#posts-per-page').setValue('10');

        expect(router.get).toHaveBeenLastCalledWith('/blog', {});
    });

    it('keeps the per-page choice when filters are applied or cleared', async () => {
        const wrapper = mountPage({ perPage: 25 });
        await wrapper.get('[aria-label="Open search"]').trigger('click');

        await wrapper.get('#sidebar-search').setValue('testing');
        await wrapper.get('#sidebar-search').trigger('keydown.enter');
        expect(vi.mocked(router.get).mock.calls[0].slice(0, 2)).toEqual([
            '/blog',
            { search: 'testing', per_page: 25 },
        ]);

        const clear = wrapper
            .findAll('button')
            .find((b) => b.text() === 'Clear All');
        await clear!.trigger('click');
        expect(vi.mocked(router.get).mock.calls[1].slice(0, 2)).toEqual([
            '/blog',
            { per_page: 25 },
        ]);
    });

    it('leaves the default per-page choice out of the filter URL', async () => {
        const wrapper = mountPage();
        await wrapper.get('[aria-label="Open search"]').trigger('click');

        await wrapper.get('#sidebar-search').setValue('testing');
        await wrapper.get('#sidebar-search').trigger('keydown.enter');

        expect(vi.mocked(router.get).mock.calls[0][1]).toEqual({
            search: 'testing',
        });
    });
});
