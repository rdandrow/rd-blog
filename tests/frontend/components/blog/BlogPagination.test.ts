import BlogPagination from '@/components/blog/BlogPagination.vue';
import type { Paginated } from '@/types';
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@inertiajs/vue3', () => ({
    Link: {
        name: 'Link',
        template: '<a :href="href"><slot /></a>',
        props: ['href'],
    },
}));

const url = (page: number) => `http://localhost/blog?tag=Vue&page=${page}`;

const page = (
    overrides: Partial<Paginated<unknown>> = {},
): Paginated<unknown> => ({
    data: [],
    current_page: 2,
    last_page: 3,
    per_page: 10,
    total: 25,
    from: 11,
    to: 20,
    prev_page_url: url(1),
    next_page_url: url(3),
    links: [
        { url: url(1), label: '&laquo; Previous', active: false },
        { url: url(1), label: '1', active: false },
        { url: url(2), label: '2', active: true },
        { url: null, label: '...', active: false },
        { url: url(3), label: '3', active: false },
        { url: url(3), label: 'Next &raquo;', active: false },
    ],
    ...overrides,
});

const mountPagination = (overrides: Partial<Paginated<unknown>> = {}) =>
    mount(BlogPagination, {
        props: { page: page(overrides), perPageOptions: [10, 25, 50] },
    });

describe('BlogPagination', () => {
    it('links to the previous, next, and numbered pages', () => {
        const links = mountPagination().findAll('nav a');

        expect(links.map((l) => [l.text(), l.attributes('href')])).toEqual([
            ['Previous', url(1)],
            ['1', url(1)],
            ['2', url(2)],
            ['3', url(3)],
            ['Next', url(3)],
        ]);
    });

    it('marks only the current page', () => {
        const current = mountPagination().findAll('[aria-current="page"]');

        expect(current.map((l) => l.text())).toEqual(['2']);
    });

    it('leaves out Previous on the first page and Next on the last', () => {
        const first = mountPagination({ prev_page_url: null });
        const last = mountPagination({ next_page_url: null });

        expect(first.text()).not.toContain('Previous');
        expect(first.text()).toContain('Next');
        expect(last.text()).toContain('Previous');
        expect(last.text()).not.toContain('Next');
    });

    it('hides the page links when everything fits on one page', () => {
        expect(mountPagination({ last_page: 1 }).find('nav').exists()).toBe(
            false,
        );
    });

    it('shows the current per-page choice and reports a new one', async () => {
        const wrapper = mountPagination({ per_page: 25 });
        const select = wrapper.get('select');

        expect(select.element.value).toBe('25');
        expect(select.findAll('option').map((o) => o.text())).toEqual([
            '10',
            '25',
            '50',
        ]);
        expect(wrapper.get(`label[for="${select.element.id}"]`).text()).toBe(
            'Posts per page',
        );

        await select.setValue('50');

        expect(wrapper.emitted('update:perPage')).toEqual([[50]]);
    });

    it('hides the per-page choice when every option shows the same posts', () => {
        expect(mountPagination({ total: 10 }).find('select').exists()).toBe(
            false,
        );
        expect(mountPagination({ total: 11 }).find('select').exists()).toBe(
            true,
        );
    });
});
