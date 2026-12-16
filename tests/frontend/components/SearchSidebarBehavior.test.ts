// What the search panel does, pinned before it was split: these passed against the
// single 424-line component.
import SearchSidebar from '@/components/SearchSidebar.vue';
import { router } from '@inertiajs/vue3';
import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@inertiajs/vue3', () => ({
    router: { get: vi.fn() },
}));

type Wrapper = VueWrapper<any>;

const authors = [
    { id: 5, name: 'Jane' },
    { id: 6, name: 'Omar' },
];

const mountSidebar = (props: Record<string, unknown> = {}) =>
    mount(SearchSidebar, {
        props: {
            isOpen: true,
            filters: {},
            availableTags: ['Vue', 'Laravel'],
            availableAuthors: authors,
            ...props,
        } as any,
        attachTo: document.body,
    });

const button = (w: Wrapper, name: string) =>
    w.findAll('button').find((b) => b.text() === name);
const lastGet = () => vi.mocked(router.get).mock.calls.at(-1)!;
const value = (w: Wrapper, selector: string) =>
    (w.get(selector).element as HTMLInputElement | HTMLSelectElement).value;

let wrapper: Wrapper | undefined;

beforeEach(() => vi.clearAllMocks());

afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
});

describe('SearchSidebar: opening and closing', () => {
    it('renders nothing while closed', () => {
        wrapper = mountSidebar({ isOpen: false });

        expect(wrapper.find('#sidebar-search').exists()).toBe(false);
        expect(wrapper.find('.fixed').exists()).toBe(false);
    });

    it('asks to close from the X button and from the backdrop', async () => {
        wrapper = mountSidebar();

        await wrapper.get('[aria-label="Close search"]').trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(1);

        await wrapper.get('.fixed.inset-0').trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(2);
    });

    it('stays open when the panel itself is clicked', async () => {
        const outer = vi.fn();
        document.body.addEventListener('click', outer);
        wrapper = mountSidebar();

        await wrapper.get('.fixed.right-0').trigger('click');
        await wrapper.get('h2').trigger('click');

        expect(wrapper.emitted('close')).toBeUndefined();
        // Clicks inside don't reach listeners outside the panel either.
        expect(outer).not.toHaveBeenCalled();
        document.body.removeEventListener('click', outer);
    });
});

describe('SearchSidebar: the fields', () => {
    it('lists every tag and author after an "all" choice', () => {
        wrapper = mountSidebar();
        const options = (id: string) =>
            wrapper!
                .get(id)
                .findAll('option')
                .map((o) => [o.text(), o.attributes('value')]);

        expect(options('#sidebar-tag')).toEqual([
            ['All Tags', ''],
            ['Vue', 'Vue'],
            ['Laravel', 'Laravel'],
        ]);
        expect(options('#sidebar-author')).toEqual([
            ['All Authors', ''],
            ['Jane', '5'],
            ['Omar', '6'],
        ]);
        expect(wrapper.text()).not.toContain('No tags available');
        expect(wrapper.text()).not.toContain('No authors available');
    });

    it('says so when there are no tags or no authors', () => {
        wrapper = mountSidebar({ availableTags: [] });
        expect(wrapper.text()).toContain('No tags available');
        expect(wrapper.text()).not.toContain('No authors available');
        wrapper.unmount();

        wrapper = mountSidebar({ availableAuthors: [] });
        expect(wrapper.text()).toContain('No authors available');
        expect(wrapper.text()).not.toContain('No tags available');
    });

    it('labels each field', () => {
        wrapper = mountSidebar();

        expect(wrapper.get('label[for="sidebar-search"]').text()).toBe(
            'Search Posts',
        );
        expect(wrapper.get('label[for="sidebar-tag"]').text()).toBe(
            'Filter by Tag',
        );
        expect(wrapper.get('label[for="sidebar-author"]').text()).toBe(
            'Filter by Author',
        );
    });

    it('starts from the filters in the URL', () => {
        wrapper = mountSidebar({
            filters: { search: 'pinia', tag: 'Vue', author: '6' },
        });

        expect(value(wrapper, '#sidebar-search')).toBe('pinia');
        expect(value(wrapper, '#sidebar-tag')).toBe('Vue');
        expect(value(wrapper, '#sidebar-author')).toBe('6');
    });

    it('follows the filters when they change, and empties when they go', async () => {
        wrapper = mountSidebar({ filters: { search: 'pinia' } });

        await wrapper.setProps({
            filters: { search: 'vitest', tag: 'Laravel', author: '5' },
        });
        expect(value(wrapper, '#sidebar-search')).toBe('vitest');
        expect(value(wrapper, '#sidebar-tag')).toBe('Laravel');
        expect(value(wrapper, '#sidebar-author')).toBe('5');

        await wrapper.setProps({ filters: {} });
        expect(value(wrapper, '#sidebar-search')).toBe('');
        expect(value(wrapper, '#sidebar-tag')).toBe('');
        expect(value(wrapper, '#sidebar-author')).toBe('');
    });
});

describe('SearchSidebar: applying filters', () => {
    it('sends only the filters that are set, to the home page by default', async () => {
        wrapper = mountSidebar();
        await wrapper.get('#sidebar-tag').setValue('Vue');

        await button(wrapper, 'Apply Filters')!.trigger('click');

        expect(router.get).toHaveBeenCalledTimes(1);
        expect(lastGet().slice(0, 2)).toEqual(['/', { tag: 'Vue' }]);
        expect(lastGet()[2]).toMatchObject({
            preserveState: false,
            preserveScroll: false,
        });
    });

    it('sends all three, to the route it was given, with the extra parameters', async () => {
        wrapper = mountSidebar({
            currentRoute: '/blog',
            persistParams: { per_page: 25 },
        });
        await wrapper.get('#sidebar-search').setValue('pinia');
        await wrapper.get('#sidebar-tag').setValue('Laravel');
        await wrapper.get('#sidebar-author').setValue('6');

        await button(wrapper, 'Apply Filters')!.trigger('click');

        expect(lastGet().slice(0, 2)).toEqual([
            '/blog',
            { search: 'pinia', tag: 'Laravel', author: 6, per_page: 25 },
        ]);
    });

    it('applies on Enter in the search box, and not on other keys', async () => {
        wrapper = mountSidebar();
        await wrapper.get('#sidebar-search').setValue('pinia');

        await wrapper.get('#sidebar-search').trigger('keydown', { key: 'a' });
        expect(router.get).not.toHaveBeenCalled();

        await wrapper.get('#sidebar-search').trigger('keydown.enter');
        expect(lastGet().slice(0, 2)).toEqual(['/', { search: 'pinia' }]);
    });

    it('closes once the results have loaded, not before', async () => {
        wrapper = mountSidebar();
        await button(wrapper, 'Apply Filters')!.trigger('click');

        expect(wrapper.emitted('close')).toBeUndefined();

        (lastGet()[2] as any).onSuccess();
        expect(wrapper.emitted('close')).toHaveLength(1);
    });
});

describe('SearchSidebar: active filters', () => {
    it('offers Clear All only while a filter is set', async () => {
        wrapper = mountSidebar();

        expect(button(wrapper, 'Clear All')).toBeUndefined();
        expect(wrapper.text()).not.toContain('Filters Active');
        expect(wrapper.text()).toContain(
            'Select filters to narrow down results',
        );

        await wrapper.get('#sidebar-author').setValue('5');

        expect(button(wrapper, 'Clear All')).toBeDefined();
        expect(wrapper.text()).toContain('Filters Active');
        expect(wrapper.text()).toContain(
            'Filtering results based on your selection',
        );
        expect(wrapper.text()).not.toContain('Select filters to narrow');
    });

    it.each([
        ['#sidebar-search', 'pinia'],
        ['#sidebar-tag', 'Vue'],
        ['#sidebar-author', '5'],
    ])('counts %s alone as an active filter', async (selector, input) => {
        wrapper = mountSidebar();

        await wrapper.get(selector).setValue(input);

        expect(button(wrapper, 'Clear All')).toBeDefined();
    });

    it('clears every field and reloads with only the extra parameters', async () => {
        wrapper = mountSidebar({
            currentRoute: '/blog',
            filters: { search: 'pinia', tag: 'Vue', author: '6' },
            persistParams: { per_page: 25 },
        });

        await button(wrapper, 'Clear All')!.trigger('click');

        expect(value(wrapper, '#sidebar-search')).toBe('');
        expect(value(wrapper, '#sidebar-tag')).toBe('');
        expect(value(wrapper, '#sidebar-author')).toBe('');
        expect(lastGet().slice(0, 2)).toEqual(['/blog', { per_page: 25 }]);
        expect(lastGet()[2]).toMatchObject({
            preserveState: false,
            preserveScroll: false,
        });

        expect(wrapper.emitted('close')).toBeUndefined();
        (lastGet()[2] as any).onSuccess();
        expect(wrapper.emitted('close')).toHaveLength(1);
    });
});
